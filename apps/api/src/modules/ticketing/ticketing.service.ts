import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { renderToBuffer } from '@react-pdf/renderer';
import type {
  AppLocale,
  ClaimPublicTicketInput,
  CreateTicketTierInput,
  IssueTicketInput,
  SyncCheckinsInput,
  UpdateTicketTierInput,
} from '@street-fut/shared';
import QRCode from 'qrcode';
import type {
  CheckinManifestDto,
  CheckinSyncResponseDto,
  TicketDto,
  TicketTierDto,
} from './dto/ticketing.dto.js';
import {
  PAYMENT_PROVIDER,
  type PaymentProvider,
} from './payment-provider.interface.js';
import { TicketCryptoService } from './ticket-crypto.service.js';
import { TicketPassDocument } from './ticket-pass.template.js';
import {
  TicketingRepository,
  type TicketRow,
  type TicketTierRow,
} from './ticketing.repository.js';

function generateTicketCode(): string {
  const raw = randomBytes(4).toString('hex').toUpperCase();
  return `SF-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

function toTierDto(row: TicketTierRow): TicketTierDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    tournamentId: row.tournamentId,
    name: row.name,
    description: row.description,
    priceCents: row.priceCents,
    currency: row.currency,
    capacity: row.capacity,
    soldCount: row.soldCount,
    isPublic: row.isPublic,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toTicketDto(row: TicketRow, tierName: string): TicketDto {
  return {
    id: row.id,
    tournamentId: row.tournamentId,
    tierId: row.tierId,
    tierName,
    ticketCode: row.ticketCode,
    holderName: row.holderName,
    holderEmail: row.holderEmail,
    paymentStatus: row.paymentStatus,
    paymentProvider: row.paymentProvider,
    paymentReference: row.paymentReference,
    status: row.status,
    qrToken: row.qrToken,
    qrTokenHash: row.qrTokenHash,
    checkedInAt: row.checkedInAt ? row.checkedInAt.toISOString() : null,
    passPdfUrl: `/api/tickets/${row.id}/pass.pdf?token=${encodeURIComponent(row.qrToken)}`,
    createdAt: row.createdAt.toISOString(),
  };
}

function hasAnyRole(memberRole: string | null, roles: string[]): boolean {
  if (!memberRole) return false;
  const userRoles = memberRole.split(',').map((r) => r.trim());
  return roles.some((role) => userRoles.includes(role));
}

function safeTokenEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.byteLength !== bufB.byteLength) return false;
  return timingSafeEqual(bufA, bufB);
}

@Injectable()
export class TicketingService {
  constructor(
    private readonly repository: TicketingRepository,
    private readonly cryptoService: TicketCryptoService,
    @Inject(PAYMENT_PROVIDER) private readonly paymentProvider: PaymentProvider,
  ) {}

  async listTiers(
    tournamentId: string,
    publicOnly: boolean,
  ): Promise<TicketTierDto[]> {
    const tour = await this.repository.findTournament(tournamentId);
    if (!tour) {
      throw new NotFoundException('Tournament not found');
    }
    const rows = await this.repository.listTiers(tournamentId, publicOnly);
    return rows.map(toTierDto);
  }

  async createTier(
    tournamentId: string,
    organizationId: string,
    input: CreateTicketTierInput,
  ): Promise<TicketTierDto> {
    const tour = await this.repository.findTournament(tournamentId);
    if (!tour || tour.organizationId !== organizationId) {
      throw new NotFoundException('Tournament not found');
    }
    const created = await this.repository.createTier(
      organizationId,
      tournamentId,
      input,
    );
    return toTierDto(created);
  }

  async updateTier(
    tierId: string,
    organizationId: string,
    input: UpdateTicketTierInput,
  ): Promise<TicketTierDto> {
    const existing = await this.repository.findTierById(tierId);
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Ticket tier not found');
    }
    if (
      input.capacity !== undefined &&
      input.capacity !== null &&
      input.capacity < existing.soldCount
    ) {
      throw new ConflictException(
        `Capacity cannot be lower than already issued tickets (${existing.soldCount})`,
      );
    }
    const updated = await this.repository.updateTier(tierId, input);
    if (!updated) {
      throw new NotFoundException('Ticket tier not found');
    }
    return toTierDto(updated);
  }

  async claimPublicTicket(
    tournamentId: string,
    input: ClaimPublicTicketInput,
  ): Promise<TicketDto> {
    const tier = await this.repository.findTierById(input.tierId);
    if (!tier || tier.tournamentId !== tournamentId) {
      throw new NotFoundException('Ticket tier not found');
    }
    if (!tier.isActive || !tier.isPublic) {
      throw new ForbiddenException('This ticket tier is not open to the public');
    }
    if (tier.priceCents > 0) {
      throw new BadRequestException(
        'Only free public ticket tiers can be claimed anonymously',
      );
    }
    return this.mintTicket({
      organizationId: tier.organizationId,
      tournamentId: tier.tournamentId,
      tier,
      holderName: input.holderName,
      holderEmail: input.holderEmail,
      requestedStatus: 'FREE',
      paymentReference: null,
      issuedByUserId: null,
    });
  }

  async issueTicket(
    tournamentId: string,
    organizationId: string,
    userId: string,
    input: IssueTicketInput,
  ): Promise<TicketDto> {
    const tier = await this.repository.findTierById(input.tierId);
    if (
      !tier ||
      tier.tournamentId !== tournamentId ||
      tier.organizationId !== organizationId
    ) {
      throw new NotFoundException('Ticket tier not found');
    }
    return this.mintTicket({
      organizationId,
      tournamentId,
      tier,
      holderName: input.holderName,
      holderEmail: input.holderEmail ?? null,
      requestedStatus: input.paymentStatus,
      paymentReference: input.paymentReference ?? null,
      issuedByUserId: userId,
    });
  }

  async listTickets(
    tournamentId: string,
    organizationId: string,
  ): Promise<TicketDto[]> {
    const tour = await this.repository.findTournament(tournamentId);
    if (!tour || tour.organizationId !== organizationId) {
      throw new NotFoundException('Tournament not found');
    }
    const rows = await this.repository.listTicketsForTournament(tournamentId);
    return rows.map((r) => toTicketDto(r.ticket, r.tierName));
  }

  async revokeTicket(
    ticketId: string,
    organizationId: string,
  ): Promise<TicketDto> {
    const updated = await this.repository.revokeTicket(ticketId, organizationId);
    if (!updated) {
      throw new NotFoundException('Ticket not found');
    }
    const tier = await this.repository.findTierById(updated.tierId);
    return toTicketDto(updated, tier?.name ?? '');
  }

  async buildTicketPassPdf(
    ticketId: string,
    locale: AppLocale,
    providedToken: string | undefined,
    actorUserId: string | undefined,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const details = await this.repository.findTicketWithDetails(ticketId);
    if (!details) {
      throw new NotFoundException('Ticket not found');
    }

    const tokenAuthorized =
      typeof providedToken === 'string' &&
      safeTokenEquals(providedToken.trim(), details.ticket.qrToken);

    let roleAuthorized = false;
    if (!tokenAuthorized && actorUserId) {
      const role = await this.repository.getMemberRole(
        details.ticket.organizationId,
        actorUserId,
      );
      roleAuthorized = hasAnyRole(role, ['organizer', 'referee']);
    }

    if (!tokenAuthorized && !roleAuthorized) {
      throw new ForbiddenException(
        'Valid ticket token or organizer/referee access required',
      );
    }

    const [qrPngBuffer, pdfSponsors] = await Promise.all([
      QRCode.toBuffer(details.ticket.qrToken, {
        type: 'png',
        margin: 1,
        width: 260,
        errorCorrectionLevel: 'M',
      }),
      this.repository.loadSponsorsForTicketPdf(
        details.ticket.organizationId,
        details.ticket.tournamentId,
      ),
    ]);

    const buffer = await renderToBuffer(
      TicketPassDocument({
        data: {
          locale,
          tournamentName: details.tournamentName,
          organizationName: details.organizationName,
          tierName: details.tierName,
          holderName: details.ticket.holderName,
          ticketCode: details.ticket.ticketCode,
          priceCents: details.priceCents,
          currency: details.currency,
          paymentStatus: details.ticket.paymentStatus,
          issuedAt: details.ticket.createdAt,
          qrPngBuffer,
          sponsors: pdfSponsors,
        },
      }),
    );

    return {
      buffer,
      fileName: `ticket-${details.ticket.ticketCode.toLowerCase()}.pdf`,
    };
  }

  async getCheckinManifest(
    tournamentId: string,
    organizationId: string,
  ): Promise<CheckinManifestDto> {
    const tour = await this.repository.findTournament(tournamentId);
    if (!tour || tour.organizationId !== organizationId) {
      throw new NotFoundException('Tournament not found');
    }
    const rows = await this.repository.listTicketsForTournament(tournamentId);
    return {
      tournamentId: tour.id,
      tournamentName: tour.name,
      publicKeyPem: this.cryptoService.getPublicKeyPem(),
      issuedAt: new Date().toISOString(),
      tickets: rows.map(({ ticket, tierName }) => ({
        id: ticket.id,
        ticketCode: ticket.ticketCode,
        tierName,
        holderName: ticket.holderName,
        status: ticket.status,
        tokenHash: ticket.qrTokenHash,
        checkedInAt: ticket.checkedInAt
          ? ticket.checkedInAt.toISOString()
          : null,
      })),
    };
  }

  async syncCheckins(
    organizationId: string,
    actorUserId: string,
    input: SyncCheckinsInput,
  ): Promise<CheckinSyncResponseDto> {
    const tour = await this.repository.findTournament(input.tournamentId);
    if (!tour || tour.organizationId !== organizationId) {
      throw new NotFoundException('Tournament not found');
    }

    const results: CheckinSyncResponseDto['results'] = [];
    for (const scan of input.scans) {
      const verified = this.cryptoService.verifyToken(scan.token);
      const tokenMatchesTournament =
        verified.valid && verified.payload?.tid === input.tournamentId;

      const outcome = await this.repository.processCheckinScan({
        tournamentId: input.tournamentId,
        clientScanId: scan.clientScanId,
        tokenHash: verified.tokenHash,
        signatureValid: verified.valid,
        tokenMatchesTournament,
        scannedByUserId: actorUserId,
        gateLabel: scan.gateLabel ?? null,
        scannedAt: new Date(scan.scannedAt),
      });

      results.push({
        clientScanId: scan.clientScanId,
        result: outcome.result,
        ticketId: outcome.ticketId,
        ticketCode: outcome.ticketCode,
        holderName: outcome.holderName,
        deduplicated: outcome.deduplicated,
      });
    }

    return { results };
  }

  private async mintTicket(input: {
    organizationId: string;
    tournamentId: string;
    tier: TicketTierRow;
    holderName: string;
    holderEmail: string | null;
    requestedStatus: 'FREE' | 'PAY_AT_GATE' | 'PAID';
    paymentReference: string | null;
    issuedByUserId: string | null;
  }): Promise<TicketDto> {
    const payment = await this.paymentProvider.resolvePayment({
      tournamentId: input.tournamentId,
      tierId: input.tier.id,
      priceCents: input.tier.priceCents,
      currency: input.tier.currency,
      holderEmail: input.holderEmail,
      requestedStatus: input.requestedStatus,
      paymentReference: input.paymentReference,
    });

    const ticketId = randomUUID();
    const ticketCode = generateTicketCode();
    const { token, tokenHash } = this.cryptoService.signTicket({
      tid: input.tournamentId,
      tkt: ticketId,
      code: ticketCode,
      iat: Math.floor(Date.now() / 1000),
    });

    const created = await this.repository.issueTicketTransactional({
      id: ticketId,
      organizationId: input.organizationId,
      tournamentId: input.tournamentId,
      tierId: input.tier.id,
      ticketCode,
      holderName: input.holderName,
      holderEmail: input.holderEmail,
      paymentStatus: payment.paymentStatus,
      paymentProvider: payment.provider,
      paymentReference: payment.paymentReference,
      qrToken: token,
      qrTokenHash: tokenHash,
      issuedByUserId: input.issuedByUserId,
    });

    if (!created) {
      throw new ConflictException('This ticket tier is sold out');
    }

    return toTicketDto(created, input.tier.name);
  }
}
