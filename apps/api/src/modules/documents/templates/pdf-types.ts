import type {
  AppLocale,
  LineupRole,
  MatchEventType,
  MatchStatus,
  PlayerAvailabilityStatus,
  SignatureRole,
} from '@street-fut/shared';

export interface PdfPlayerItem {
  id: string;
  displayName: string;
  jerseyNumber: number | null;
  lineupRole?: LineupRole | null;
}

export interface PdfAbsenceItem {
  displayName: string;
  jerseyNumber: number | null;
  teamName: string;
  status: PlayerAvailabilityStatus;
  reason: string | null;
}

export interface PdfSignatureItem {
  signerRole: SignatureRole;
  signerName: string;
  signaturePng: Buffer;
  scoreSha256: string;
  signedAt: Date;
}

export interface MatchSheetPdfData {
  documentId: string;
  locale: AppLocale;
  generatedAt: Date;
  organizationName: string;
  tournamentName: string;
  sportOrGame: string;
  matchId: string;
  round: number;
  leg: number;
  status: MatchStatus;
  homeTeamName: string | null;
  awayTeamName: string | null;
  homeScore: number;
  awayScore: number;
  winnerTeamName: string | null;
  refereeName: string | null;
  refereeUserId: string | null;
  scheduledAt: Date | null;
  finishedAt: Date | null;
  homePlayers: PdfPlayerItem[];
  awayPlayers: PdfPlayerItem[];
  events: Array<{
    id: string;
    type: MatchEventType;
    minute: number | null;
    teamName: string | null;
    playerName: string | null;
    assistPlayerName: string | null;
    occurredAt: Date;
  }>;
  auditEntries: Array<{
    action: string;
    reason: string | null;
    createdAt: Date;
  }>;
  absences?: PdfAbsenceItem[];
  signatures?: PdfSignatureItem[];
}

export interface PlayerLicensePdfData {
  documentId: string;
  locale: AppLocale;
  generatedAt: Date;
  organizationName: string;
  tournamentName: string;
  sportOrGame: string;
  teamName: string;
  playerId: string;
  displayName: string;
  jerseyNumber: number | null;
  licenseCode: string | null;
}

export interface BracketRoundMatchPdfItem {
  id: string;
  bracketSlot: number | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  homeScore: number;
  awayScore: number;
  winnerTeamName: string | null;
  status: MatchStatus;
}

export interface TournamentBracketPdfData {
  documentId: string;
  locale: AppLocale;
  generatedAt: Date;
  organizationName: string;
  tournamentName: string;
  sportOrGame: string;
  rounds: Array<{
    round: number;
    matches: BracketRoundMatchPdfItem[];
  }>;
}
