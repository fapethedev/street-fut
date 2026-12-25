import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AI_PROVIDERS,
  ANALYTICS_INTENTS,
  LOCALES,
  type AiProviderName,
  type AnalyticsIntent,
  type AppLocale,
} from '@street-fut/shared';

export class MatchRecapDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  matchId!: string;

  @ApiProperty()
  tournamentId!: string;

  @ApiProperty({ enum: LOCALES })
  locale!: AppLocale;

  @ApiProperty()
  headline!: string;

  @ApiProperty()
  summary!: string;

  @ApiProperty({ type: String, isArray: true })
  highlights!: string[];

  @ApiProperty({ enum: AI_PROVIDERS })
  provider!: AiProviderName;

  @ApiProperty()
  modelName!: string;

  @ApiProperty()
  generatedAt!: string;
}

export class AnalyticsCitationDto {
  @ApiProperty()
  sourceType!: string;

  @ApiProperty()
  sourceId!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  matchId!: string | null;

  @ApiProperty()
  similarity!: number;

  @ApiProperty()
  snippet!: string;
}

export class AnalyticsAskResponseDto {
  @ApiProperty()
  question!: string;

  @ApiProperty({ enum: ANALYTICS_INTENTS })
  intent!: AnalyticsIntent;

  @ApiProperty()
  answer!: string;

  @ApiProperty({ type: Object, isArray: true })
  rows!: Array<Record<string, unknown>>;

  @ApiProperty({ type: AnalyticsCitationDto, isArray: true })
  citations!: AnalyticsCitationDto[];
}

export class SuspensionRiskPlayerDto {
  @ApiProperty()
  playerId!: string;

  @ApiProperty()
  displayName!: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  jerseyNumber!: number | null;

  @ApiProperty()
  teamId!: string;

  @ApiProperty()
  teamName!: string;

  @ApiProperty()
  yellowCards!: number;

  @ApiProperty()
  redCards!: number;

  @ApiProperty()
  yellowThreshold!: number;

  @ApiProperty()
  isCurrentlySuspended!: boolean;

  @ApiProperty()
  matchesRemaining!: number;

  @ApiProperty()
  atRiskNextCard!: boolean;
}

export class MatchBroadcastBriefDto {
  @ApiProperty()
  matchId!: string;

  @ApiProperty()
  tournamentId!: string;

  @ApiProperty()
  tournamentName!: string;

  @ApiProperty()
  tournamentSlug!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  homeTeamName!: string;

  @ApiProperty()
  awayTeamName!: string;

  @ApiProperty()
  homeScore!: number;

  @ApiProperty()
  awayScore!: number;

  @ApiProperty({ type: Object, isArray: true })
  recentForm!: Array<Record<string, unknown>>;

  @ApiProperty({ type: SuspensionRiskPlayerDto, isArray: true })
  suspensionRisks!: SuspensionRiskPlayerDto[];

  @ApiProperty({ type: Object, isArray: true })
  topScorers!: Array<Record<string, unknown>>;

  @ApiPropertyOptional({ type: MatchRecapDto, nullable: true })
  recap!: MatchRecapDto | null;
}
