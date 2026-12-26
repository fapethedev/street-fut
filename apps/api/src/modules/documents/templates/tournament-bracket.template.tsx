import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { formatPdfDateTime, getPdfMessages } from '../i18n/pdf-messages.js';
import type { TournamentBracketPdfData } from './pdf-types.js';
import { PdfSponsorsStrip } from './sponsors-footer.js';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    paddingTop: 24,
    paddingBottom: 32,
    paddingHorizontal: 28,
    color: '#0f172a',
    fontSize: 8.5,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    borderBottomWidth: 2,
    borderBottomColor: '#0f172a',
    paddingBottom: 8,
    marginBottom: 14,
  },
  brand: {
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
    letterSpacing: 1.4,
    color: '#047857',
    marginBottom: 2,
  },
  title: {
    fontSize: 16,
    fontFamily: 'Helvetica-Bold',
  },
  meta: {
    fontSize: 8.5,
    color: '#475569',
    textAlign: 'right',
  },
  columns: {
    flexDirection: 'row',
    gap: 12,
    flexGrow: 1,
  },
  column: {
    flex: 1,
  },
  roundHeader: {
    backgroundColor: '#0f172a',
    color: '#ffffff',
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 4,
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    textAlign: 'center',
    marginBottom: 10,
  },
  matchesStack: {
    flexGrow: 1,
    justifyContent: 'space-around',
    gap: 8,
  },
  matchCard: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    backgroundColor: '#f8fafc',
    overflow: 'hidden',
  },
  teamRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: '#e2e8f0',
  },
  teamRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  winnerText: {
    fontFamily: 'Helvetica-Bold',
    color: '#065f46',
  },
  score: {
    fontFamily: 'Helvetica-Bold',
    minWidth: 16,
    textAlign: 'right',
  },
  matchFooter: {
    backgroundColor: '#e2e8f0',
    paddingVertical: 2,
    paddingHorizontal: 6,
    fontSize: 7,
    color: '#475569',
  },
  empty: {
    fontSize: 10,
    color: '#64748b',
    fontStyle: 'italic',
    marginTop: 20,
  },
  footer: {
    position: 'absolute',
    bottom: 14,
    left: 28,
    right: 28,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: '#64748b',
    borderTopWidth: 0.5,
    borderTopColor: '#cbd5e1',
    paddingTop: 4,
  },
});

function resolveRoundTitle(
  roundNumber: number,
  totalRounds: number,
  locale: TournamentBracketPdfData['locale'],
): string {
  const m = getPdfMessages(locale).bracket;
  const fromEnd = totalRounds - roundNumber;
  if (fromEnd === 0) return m.finalLabel;
  if (fromEnd === 1) return m.semiFinalLabel;
  if (fromEnd === 2) return m.quarterFinalLabel;
  return `${m.roundLabel} ${roundNumber}`;
}

export function TournamentBracketDocument({
  data,
}: {
  data: TournamentBracketPdfData;
}) {
  const m = getPdfMessages(data.locale);
  const totalRounds = data.rounds.length;

  return (
    <Document title={`${m.bracket.title} - ${data.tournamentName}`}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>{m.brand}</Text>
            <Text style={styles.title}>{data.tournamentName}</Text>
            <Text style={{ fontSize: 9, color: '#475569' }}>
              {m.bracket.title} · {m.bracket.subtitle}
            </Text>
          </View>
          <View>
            <Text style={styles.meta}>
              {m.bracket.organization}: {data.organizationName}
            </Text>
            <Text style={styles.meta}>
              {m.bracket.sport}: {data.sportOrGame}
            </Text>
          </View>
        </View>

        {data.rounds.length === 0 ? (
          <Text style={styles.empty}>{m.bracket.noMatches}</Text>
        ) : (
          <View style={styles.columns}>
            {data.rounds.map((roundGroup) => (
              <View key={roundGroup.round} style={styles.column}>
                <Text style={styles.roundHeader}>
                  {resolveRoundTitle(
                    roundGroup.round,
                    totalRounds,
                    data.locale,
                  )}
                </Text>
                <View style={styles.matchesStack}>
                  {roundGroup.matches.map((match) => {
                    const homeName = match.homeTeamName ?? m.tbd;
                    const awayName = match.awayTeamName ?? m.tbd;
                    const homeWon =
                      Boolean(match.winnerTeamName) &&
                      match.winnerTeamName === match.homeTeamName;
                    const awayWon =
                      Boolean(match.winnerTeamName) &&
                      match.winnerTeamName === match.awayTeamName;

                    return (
                      <View key={match.id} style={styles.matchCard}>
                        <View style={styles.teamRow}>
                          <Text style={homeWon ? styles.winnerText : undefined}>
                            {homeName}
                          </Text>
                          <Text style={styles.score}>{match.homeScore}</Text>
                        </View>
                        <View style={styles.teamRowLast}>
                          <Text style={awayWon ? styles.winnerText : undefined}>
                            {awayName}
                          </Text>
                          <Text style={styles.score}>{match.awayScore}</Text>
                        </View>
                        <Text style={styles.matchFooter}>
                          {m.statuses[match.status]}
                          {match.winnerTeamName
                            ? ` · ${m.bracket.winnerTag}: ${match.winnerTeamName}`
                            : ''}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}

        <PdfSponsorsStrip sponsors={data.sponsors} title={m.partnersTitle} />

        <View style={styles.footer} fixed>
          <Text>
            {m.documentRef}: {data.documentId}
          </Text>
          <Text>
            {m.generatedAt} {formatPdfDateTime(data.generatedAt, data.locale)}
          </Text>
        </View>
      </Page>
    </Document>
  );
}
