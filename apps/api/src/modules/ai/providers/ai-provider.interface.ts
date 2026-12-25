import type {
  AiProviderName,
  AppLocale,
  MatchEventType,
} from '@street-fut/shared';

export const AI_PROVIDER = Symbol('AI_PROVIDER');
export const EMBEDDING_DIMENSIONS = 384;

export interface MatchRecapSourceEvent {
  type: MatchEventType;
  minute: number | null;
  teamId: string | null;
  teamName: string | null;
  playerName: string | null;
  assistPlayerName: string | null;
}

export interface MatchRecapSourceData {
  matchId: string;
  tournamentName: string;
  sportVariant: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  periodDurationMinutes: number;
  periodsCount: number;
  events: MatchRecapSourceEvent[];
  commentaryHighlights: string[];
  mvpName: string | null;
}

export interface GeneratedRecapResult {
  locale: AppLocale;
  headline: string;
  summary: string;
  highlights: string[];
  provider: AiProviderName;
  modelName: string;
}

export interface AiProvider {
  readonly name: AiProviderName;
  generateMatchRecap(
    source: MatchRecapSourceData,
    locale: AppLocale,
  ): Promise<GeneratedRecapResult>;
  embedText(text: string): Promise<number[]>;
}
