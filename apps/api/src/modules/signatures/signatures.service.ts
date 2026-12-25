import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateMatchSignatureInput } from '@street-fut/shared';
import { RealtimeService } from '../realtime/realtime.service.js';
import { verifyImageMagicBytes } from '../storage/media.service.js';
import type { MatchSignatureDto } from './dto/signature.dto.js';
import { SignaturesRepository } from './signatures.repository.js';

const MAX_SIGNATURE_BYTES = 262_144; // 256 KiB

function hasRole(memberRole: string | null, expected: string): boolean {
  if (!memberRole) return false;
  return memberRole
    .split(',')
    .map((r) => r.trim())
    .includes(expected);
}

@Injectable()
export class SignaturesService {
  constructor(
    private readonly repository: SignaturesRepository,
    private readonly realtimeService: RealtimeService,
  ) {}

  async listByMatch(matchId: string): Promise<MatchSignatureDto[]> {
    const match = await this.repository.findMatchContext(matchId);
    if (!match) {
      throw new NotFoundException('Match not found');
    }

    const rows = await this.repository.listByMatch(matchId);
    return rows.map((row) => ({
      id: row.id,
      matchId: row.matchId,
      signerRole: row.signerRole,
      signerName: row.signerName,
      signatureDataUrl: `data:image/png;base64,${row.signaturePng.toString('base64')}`,
      scoreSha256: row.scoreSha256,
      signedAt: row.signedAt.toISOString(),
    }));
  }

  async recordSignature(
    matchId: string,
    organizationId: string,
    userId: string,
    input: CreateMatchSignatureInput,
  ): Promise<MatchSignatureDto> {
    const match = await this.repository.findMatchContext(matchId);
    if (!match || match.organizationId !== organizationId) {
      throw new NotFoundException('Match not found');
    }

    if (match.status === 'SCHEDULED') {
      throw new ConflictException(
        'Signatures can only be recorded while the match is LIVE or FINISHED',
      );
    }

    const memberRole = await this.repository.getOrganizationMemberRole(
      organizationId,
      userId,
    );
    const isOrganizerOrReferee =
      hasRole(memberRole, 'organizer') || hasRole(memberRole, 'referee');

    if (!isOrganizerOrReferee) {
      if (!hasRole(memberRole, 'captain')) {
        throw new ForbiddenException(
          'Only organizers, referees or participating captains can record match signatures',
        );
      }
      if (input.signerRole === 'REFEREE') {
        throw new ForbiddenException('Captains cannot sign as REFEREE');
      }
      const targetTeamId =
        input.signerRole === 'HOME_CAPTAIN'
          ? match.homeTeamId
          : match.awayTeamId;
      const teamCaptain = await this.repository.getTeamCaptain(targetTeamId);
      if (teamCaptain !== userId) {
        throw new ForbiddenException(
          'You can only sign for your own captained team',
        );
      }
    }

    const cleanedBase64 = input.signatureDataUrl.replace(
      /^data:image\/png;base64,/,
      '',
    );
    const signaturePng = Buffer.from(cleanedBase64, 'base64');

    if (
      signaturePng.byteLength === 0 ||
      signaturePng.byteLength > MAX_SIGNATURE_BYTES
    ) {
      throw new BadRequestException(
        `Signature PNG must be between 1 byte and ${MAX_SIGNATURE_BYTES} bytes`,
      );
    }

    if (!verifyImageMagicBytes(signaturePng, 'image/png')) {
      throw new BadRequestException(
        'Invalid signature image: payload must be a valid PNG',
      );
    }

    const snapshot = `${match.matchId}|${match.homeScore}|${match.awayScore}|${match.status}|${match.activeEventsCount}`;
    const scoreSha256 = createHash('sha256').update(snapshot).digest('hex');

    const saved = await this.repository.upsertSignature({
      matchId,
      signerRole: input.signerRole,
      signerUserId: userId,
      signerName: input.signerName,
      signaturePng,
      scoreSha256,
    });

    await this.realtimeService.publish({
      type: 'match.signature_recorded',
      tournamentId: match.tournamentId,
      matchId: match.matchId,
      updatedAt: saved.signedAt.toISOString(),
    });

    return {
      id: saved.id,
      matchId: saved.matchId,
      signerRole: saved.signerRole,
      signerName: saved.signerName,
      signatureDataUrl: `data:image/png;base64,${saved.signaturePng.toString('base64')}`,
      scoreSha256: saved.scoreSha256,
      signedAt: saved.signedAt.toISOString(),
    };
  }
}
