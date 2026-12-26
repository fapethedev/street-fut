import {
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AppLocale,
  AskAnalyticsInput,
} from '@street-fut/shared';
import { AiRepository, type MatchRecapRow } from './ai.repository.js';
import type {
  AnalyticsAskResponseDto,
  AnalyticsCitationDto,
  MatchBroadcastBriefDto,
  MatchRecapDto,
  SuspensionRiskPlayerDto,
} from './dto/ai.dto.js';
import { parseNaturalLanguageQuestion } from './nl-query-parser.js';
import { AI_PROVIDER, type AiProvider } from './providers/ai-provider.interface.js';

function toRecapDto(row: MatchRecapRow): MatchRecapDto {
  return {
    id: row.id,
    matchId: row.matchId,
    tournamentId: row.tournamentId,
    locale: row.locale,
    headline: row.headline,
    summary: row.summary,
    highlights: row.highlights ?? [],
    provider: row.provider,
    modelName: row.modelName,
    generatedAt: row.generatedAt.toISOString(),
  };
}

@Injectable()
export class AiService {
  constructor(
    private readonly repository: AiRepository,
    @Inject(AI_PROVIDER) private readonly aiProvider: AiProvider,
  ) {}

  async getMatchRecap(
    matchId: string,
    locale: AppLocale,
  ): Promise<MatchRecapDto | null> {
    const row = await this.repository.getRecap(matchId, locale);
    return row ? toRecapDto(row) : null;
  }

  async generateAndStoreBilingualRecap(matchId: string): Promise<MatchRecapDto[]> {
    const loaded = await this.repository.loadRecapSource(matchId);
    if (!loaded) {
      throw new NotFoundException('Match not found');
    }

    const results: MatchRecapDto[] = [];
    for (const locale of ['fr', 'en'] as const) {
      const generated = await this.aiProvider.generateMatchRecap(
        loaded.source,
        locale,
      );
      const saved = await this.repository.upsertRecap({
        tournamentId: loaded.tournamentId,
        matchId,
        locale,
        headline: generated.headline,
        summary: generated.summary,
        highlights: generated.highlights,
        provider: generated.provider,
        modelName: generated.modelName,
      });
      const textToEmbed = `${generated.headline}. ${generated.summary} ${generated.highlights.join('. ')}`;
      const embedding = await this.aiProvider.embedText(textToEmbed);
      await this.repository.upsertEmbedding({
        organizationId: loaded.organizationId,
        tournamentId: loaded.tournamentId,
        matchId,
        sourceType: 'MATCH_RECAP',
        sourceId: saved.id,
        locale,
        contentText: textToEmbed,
        metadata: {
          headline: generated.headline,
          tournamentSlug: loaded.tournamentSlug,
        },
        embedding,
      });
      results.push(toRecapDto(saved));
    }

    return results;
  }

  async getSuspensionRisks(
    tournamentId: string,
  ): Promise<SuspensionRiskPlayerDto[]> {
    const risks = await this.repository.querySuspensionRisks(tournamentId);
    if (!risks) {
      throw new NotFoundException('Tournament not found');
    }
    return risks;
  }

  async getBroadcastBrief(
    matchId: string,
    locale: AppLocale,
  ): Promise<MatchBroadcastBriefDto> {
    const loaded = await this.repository.loadRecapSource(matchId);
    if (!loaded) {
      throw new NotFoundException('Match not found');
    }
    const header = await this.repository.findMatchHeader(matchId);
    const [recentForm, suspensionRisks, topScorers, recap] = await Promise.all([
      this.repository.queryTeamRecentForm(
        loaded.organizationId,
        loaded.tournamentId,
        5,
        10,
      ),
      this.repository.querySuspensionRisks(loaded.tournamentId),
      this.repository.queryTopScorers(
        loaded.organizationId,
        loaded.tournamentId,
        5,
      ),
      this.getMatchRecap(matchId, locale),
    ]);

    return {
      matchId,
      tournamentId: loaded.tournamentId,
      tournamentName: loaded.source.tournamentName,
      tournamentSlug: loaded.tournamentSlug,
      status: header?.status ?? 'SCHEDULED',
      homeTeamName: loaded.source.homeTeamName,
      awayTeamName: loaded.source.awayTeamName,
      homeScore: loaded.source.homeScore,
      awayScore: loaded.source.awayScore,
      recentForm,
      suspensionRisks: suspensionRisks ?? [],
      topScorers,
      recap,
    };
  }

  async askAnalytics(
    organizationId: string,
    input: AskAnalyticsInput,
  ): Promise<AnalyticsAskResponseDto> {
    const intent = parseNaturalLanguageQuestion(input.question);
    const isFr = input.locale === 'fr';
    let rows: Array<Record<string, unknown>> = [];
    let citations: AnalyticsCitationDto[] = [];
    let answer = '';

    if (intent.intent === 'GOALS_CONCEDED_AFTER_MINUTE') {
      const threshold = intent.minuteThreshold ?? 75;
      rows = await this.repository.queryGoalsConcededAfterMinute(
        organizationId,
        input.tournamentId,
        threshold,
        intent.limit,
      );
      const top = rows[0] as
        | { team_name?: string; goals_conceded?: number }
        | undefined;
      answer = top
        ? isFr
          ? `${top.team_name} encaisse le plus de buts dès la ${threshold}e minute (${top.goals_conceded}).`
          : `${top.team_name} concedes the most goals from minute ${threshold} onwards (${top.goals_conceded}).`
        : isFr
          ? `Aucun but encaissé enregistré à partir de la ${threshold}e minute.`
          : `No goals conceded recorded from minute ${threshold} onwards.`;
    } else if (intent.intent === 'PLAYERS_AT_SUSPENSION_RISK') {
      if (input.tournamentId) {
        const risks = await this.getSuspensionRisks(input.tournamentId);
        rows = risks.map((r) => ({
          playerId: r.playerId,
          displayName: r.displayName,
          jerseyNumber: r.jerseyNumber,
          teamId: r.teamId,
          teamName: r.teamName,
          yellowCards: r.yellowCards,
          redCards: r.redCards,
          yellowThreshold: r.yellowThreshold,
          isCurrentlySuspended: r.isCurrentlySuspended,
          matchesRemaining: r.matchesRemaining,
          atRiskNextCard: r.atRiskNextCard,
        }));
        answer = isFr
          ? `${risks.length} joueur(s) suspendu(s) ou sous menace directe de suspension.`
          : `${risks.length} player(s) suspended or one card away from suspension.`;
      } else {
        answer = isFr
          ? 'Précisez un tournoi pour lister les joueurs sous menace de suspension.'
          : 'Specify a tournament to list players at suspension risk.';
      }
    } else if (intent.intent === 'DISCIPLINE_BY_TEAM') {
      rows = await this.repository.queryDisciplineByTeam(
        organizationId,
        input.tournamentId,
        intent.limit,
      );
      answer = isFr
        ? `Bilan disciplinaire calculé sur ${rows.length} équipe(s).`
        : `Disciplinary breakdown computed across ${rows.length} team(s).`;
    } else if (intent.intent === 'GOALS_SCORED_BY_PERIOD') {
      rows = await this.repository.queryGoalsByPeriod(
        organizationId,
        input.tournamentId,
        intent.limit,
      );
      answer = isFr
        ? `Efficacité offensive par période pour ${rows.length} équipe(s).`
        : `Scoring breakdown by period across ${rows.length} team(s).`;
    } else if (intent.intent === 'HOME_AWAY_EFFICIENCY') {
      rows = await this.repository.queryHomeAwayEfficiency(
        organizationId,
        input.tournamentId,
        intent.limit,
      );
      answer = isFr
        ? `Comparatif domicile / extérieur pour ${rows.length} équipe(s).`
        : `Home vs away efficiency across ${rows.length} team(s).`;
    } else if (intent.intent === 'TEAM_RECENT_FORM') {
      rows = await this.repository.queryTeamRecentForm(
        organizationId,
        input.tournamentId,
        intent.recentMatchesCount,
        intent.limit,
      );
      answer = isFr
        ? `Forme sur les ${intent.recentMatchesCount} derniers matchs (${rows.length} équipe(s)).`
        : `Recent form over last ${intent.recentMatchesCount} matches (${rows.length} team(s)).`;
    } else if (intent.intent === 'TOP_SCORERS_AND_ASSISTS') {
      rows = await this.repository.queryTopScorers(
        organizationId,
        input.tournamentId,
        intent.limit,
      );
      answer = isFr
        ? `Classement des meilleurs réalisateurs (${rows.length} joueur(s)).`
        : `Top scorers and playmakers (${rows.length} player(s)).`;
    } else {
      const queryVec = await this.aiProvider.embedText(input.question);
      const matches = await this.repository.searchEmbeddingsCosine({
        organizationId,
        tournamentId: input.tournamentId,
        locale: input.locale,
        queryVector: queryVec,
        limit: intent.limit,
      });
      citations = matches.map((m) => ({
        sourceType: m.source_type,
        sourceId: m.source_id,
        matchId: m.match_id,
        similarity: Math.round(m.similarity * 1000) / 1000,
        snippet: m.content_text.slice(0, 260),
      }));
      rows = citations.map((c) => ({
        source: c.sourceType,
        similarity: c.similarity,
        excerpt: c.snippet,
      }));
      answer =
        citations.length > 0
          ? isFr
            ? `${citations.length} résumé(s) pertinent(s) trouvé(s) par recherche vectorielle.`
            : `${citations.length} relevant recap(s) matched by vector search.`
          : isFr
            ? 'Aucun résumé indexé pour cette question pour le moment.'
            : 'No indexed recaps match this question yet.';
    }

    return {
      question: input.question,
      intent: intent.intent,
      answer,
      rows,
      citations,
    };
  }
}
