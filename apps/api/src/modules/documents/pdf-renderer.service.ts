import { Injectable } from '@nestjs/common';
import { renderToBuffer } from '@react-pdf/renderer';
import { MatchSheetDocument } from './templates/match-sheet.template.js';
import type {
  MatchSheetPdfData,
  PlayerLicensePdfData,
  TournamentBracketPdfData,
} from './templates/pdf-types.js';
import { PlayerLicenseDocument } from './templates/player-license.template.js';
import { TournamentBracketDocument } from './templates/tournament-bracket.template.js';

@Injectable()
export class PdfRendererService {
  async renderMatchSheet(data: MatchSheetPdfData): Promise<Buffer> {
    const buffer = await renderToBuffer(MatchSheetDocument({ data }));
    return Buffer.from(buffer);
  }

  async renderPlayerLicense(data: PlayerLicensePdfData): Promise<Buffer> {
    const buffer = await renderToBuffer(PlayerLicenseDocument({ data }));
    return Buffer.from(buffer);
  }

  async renderTournamentBracket(
    data: TournamentBracketPdfData,
  ): Promise<Buffer> {
    const buffer = await renderToBuffer(TournamentBracketDocument({ data }));
    return Buffer.from(buffer);
  }
}
