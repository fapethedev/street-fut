import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import {
  formatPdfDateTime,
  formatPdfTimeOnly,
  getPdfMessages,
} from '../i18n/pdf-messages.js';
import { getDefaultBrandLogoBuffer } from './brand-logo.util.js';
import type { MatchSheetPdfData } from './pdf-types.js';
import { PdfSponsorsStrip } from './sponsors-footer.js';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    fontSize: 9,
    color: '#0f172a',
    paddingTop: 28,
    paddingBottom: 36,
    paddingHorizontal: 32,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: '#4ab18b',
    paddingBottom: 10,
    marginBottom: 14,
  },
  headerIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoImage: {
    width: 42,
    height: 42,
  },
  brand: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    letterSpacing: 1.4,
    color: '#4ab18b',
    marginBottom: 2,
  },
  title: {
    fontSize: 16,
    fontFamily: 'Helvetica-Bold',
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 9,
    color: '#475569',
  },
  statusBadge: {
    backgroundColor: '#e2e8f0',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
    fontFamily: 'Helvetica-Bold',
    fontSize: 9,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 14,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 4,
    padding: 8,
  },
  metaItem: {
    width: '33.33%',
    paddingVertical: 3,
    paddingRight: 8,
  },
  metaLabel: {
    fontSize: 7.5,
    color: '#64748b',
    textTransform: 'uppercase',
    marginBottom: 1,
  },
  metaValue: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
  },
  scoreboard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderColor: '#16201c',
    borderRadius: 6,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 14,
    backgroundColor: '#f6f2e8',
  },
  teamBlock: {
    width: '38%',
  },
  teamBlockRight: {
    width: '38%',
    alignItems: 'flex-end',
  },
  teamName: {
    fontSize: 13,
    fontFamily: 'Helvetica-Bold',
  },
  scoreCenter: {
    width: '24%',
    alignItems: 'center',
  },
  scoreText: {
    fontSize: 22,
    fontFamily: 'Helvetica-Bold',
    letterSpacing: 2,
  },
  winnerLine: {
    fontSize: 8,
    color: '#047857',
    fontFamily: 'Helvetica-Bold',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontFamily: 'Helvetica-Bold',
    marginBottom: 6,
    marginTop: 8,
    color: '#0f172a',
    borderBottomWidth: 1,
    borderBottomColor: '#cbd5e1',
    paddingBottom: 3,
  },
  rostersRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 10,
  },
  rosterCol: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 4,
    padding: 6,
  },
  rosterHeading: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    marginBottom: 4,
    color: '#1e293b',
  },
  rosterLine: {
    flexDirection: 'row',
    paddingVertical: 2,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f1f5f9',
  },
  jerseyCell: {
    width: 24,
    fontFamily: 'Helvetica-Bold',
    color: '#475569',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    paddingVertical: 4,
    paddingHorizontal: 6,
    fontFamily: 'Helvetica-Bold',
    fontSize: 8,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: '#e2e8f0',
  },
  colMin: { width: '9%' },
  colEvent: { width: '23%' },
  colTeam: { width: '20%' },
  colPlayer: { width: '18%' },
  colAssist: { width: '16%' },
  colTime: { width: '14%', textAlign: 'right' },
  emptyNotice: {
    fontSize: 8.5,
    color: '#64748b',
    fontStyle: 'italic',
    paddingVertical: 6,
  },
  signaturesRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  signatureBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#94a3b8',
    borderRadius: 4,
    padding: 8,
    minHeight: 82,
    justifyContent: 'space-between',
  },
  signatureImg: {
    height: 36,
    objectFit: 'contain',
    marginVertical: 4,
  },
  signatureHash: {
    fontSize: 6.5,
    color: '#64748b',
    fontFamily: 'Helvetica',
    marginTop: 2,
  },
  absencesBox: {
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
    borderRadius: 4,
    padding: 7,
    marginBottom: 8,
  },
  absenceLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
    fontSize: 8,
  },
  absenceStatus: {
    fontFamily: 'Helvetica-Bold',
    color: '#b91c1c',
  },
  signatureLabel: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: '#1e293b',
  },
  signatureSub: {
    fontSize: 7.5,
    color: '#64748b',
  },
  footer: {
    position: 'absolute',
    bottom: 16,
    left: 32,
    right: 32,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 0.5,
    borderTopColor: '#cbd5e1',
    paddingTop: 5,
    fontSize: 7.5,
    color: '#64748b',
  },
});

export function MatchSheetDocument({ data }: { data: MatchSheetPdfData }) {
  const m = getPdfMessages(data.locale);
  const logoBuffer = getDefaultBrandLogoBuffer();
  const homeLabel = data.homeTeamName ?? m.tbd;
  const awayLabel = data.awayTeamName ?? m.tbd;
  const refereeDisplay = data.refereeName
    ? `${data.refereeName}${data.refereeUserId ? ` (${data.refereeUserId.slice(0, 8)})` : ''}`
    : data.refereeUserId ?? m.notSpecified;

  return (
    <Document title={`${m.matchSheet.title} - ${homeLabel} vs ${awayLabel}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerIdentity}>
            {logoBuffer && (
              <Image
                src={{ data: logoBuffer, format: 'png' }}
                style={styles.logoImage}
              />
            )}
            <View>
              <Text style={styles.brand}>{m.brand}</Text>
              <Text style={styles.title}>{m.matchSheet.title}</Text>
              <Text style={styles.subtitle}>{m.matchSheet.subtitle}</Text>
            </View>
          </View>
          <Text style={styles.statusBadge}>{m.statuses[data.status]}</Text>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>{m.matchSheet.tournament}</Text>
            <Text style={styles.metaValue}>{data.tournamentName}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>{m.matchSheet.organization}</Text>
            <Text style={styles.metaValue}>{data.organizationName}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>{m.matchSheet.sport}</Text>
            <Text style={styles.metaValue}>{data.sportOrGame}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>{m.matchSheet.roundLeg}</Text>
            <Text style={styles.metaValue}>
              R{data.round} · L{data.leg}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>{m.matchSheet.referee}</Text>
            <Text style={styles.metaValue}>{refereeDisplay}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>{m.matchSheet.finishedAt}</Text>
            <Text style={styles.metaValue}>
              {formatPdfDateTime(data.finishedAt ?? data.scheduledAt, data.locale)}
            </Text>
          </View>
        </View>

        <View style={styles.scoreboard}>
          <View style={styles.teamBlock}>
            <Text style={styles.teamName}>{homeLabel}</Text>
          </View>
          <View style={styles.scoreCenter}>
            <Text style={styles.scoreText}>
              {data.homeScore} - {data.awayScore}
            </Text>
            <Text style={styles.winnerLine}>
              {data.winnerTeamName
                ? `${m.matchSheet.winner}: ${data.winnerTeamName}`
                : data.status === 'FINISHED'
                  ? m.matchSheet.draw
                  : m.statuses[data.status]}
            </Text>
          </View>
          <View style={styles.teamBlockRight}>
            <Text style={styles.teamName}>{awayLabel}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>{m.matchSheet.rostersTitle}</Text>
        <View style={styles.rostersRow}>
          <View style={styles.rosterCol}>
            <Text style={styles.rosterHeading}>{homeLabel}</Text>
            {data.homePlayers.length === 0 ? (
              <Text style={styles.emptyNotice}>{m.matchSheet.noPlayers}</Text>
            ) : (
              data.homePlayers.map((player) => (
                <View key={player.id} style={styles.rosterLine}>
                  <Text style={styles.jerseyCell}>
                    {player.jerseyNumber !== null ? `#${player.jerseyNumber}` : '-'}
                  </Text>
                  <Text>{player.displayName}</Text>
                </View>
              ))
            )}
          </View>
          <View style={styles.rosterCol}>
            <Text style={styles.rosterHeading}>{awayLabel}</Text>
            {data.awayPlayers.length === 0 ? (
              <Text style={styles.emptyNotice}>{m.matchSheet.noPlayers}</Text>
            ) : (
              data.awayPlayers.map((player) => (
                <View key={player.id} style={styles.rosterLine}>
                  <Text style={styles.jerseyCell}>
                    {player.jerseyNumber !== null ? `#${player.jerseyNumber}` : '-'}
                  </Text>
                  <Text>{player.displayName}</Text>
                </View>
              ))
            )}
          </View>
        </View>

        <Text style={styles.sectionTitle}>{m.matchSheet.eventsTitle}</Text>
        {data.events.length === 0 ? (
          <Text style={styles.emptyNotice}>{m.matchSheet.noEvents}</Text>
        ) : (
          <View>
            <View style={styles.tableHeader}>
              <Text style={styles.colMin}>{m.matchSheet.minute}</Text>
              <Text style={styles.colEvent}>{m.matchSheet.event}</Text>
              <Text style={styles.colTeam}>{m.matchSheet.team}</Text>
              <Text style={styles.colPlayer}>{m.matchSheet.actor}</Text>
              <Text style={styles.colAssist}>{m.matchSheet.assist}</Text>
              <Text style={styles.colTime}>{m.matchSheet.timeUtc}</Text>
            </View>
            {data.events.map((event) => (
              <View key={event.id} style={styles.tableRow}>
                <Text style={styles.colMin}>
                  {event.minute !== null ? `${event.minute}'` : '-'}
                </Text>
                <Text style={styles.colEvent}>{m.eventTypes[event.type]}</Text>
                <Text style={styles.colTeam}>{event.teamName ?? '-'}</Text>
                <Text style={styles.colPlayer}>{event.playerName ?? '-'}</Text>
                <Text style={styles.colAssist}>
                  {event.assistPlayerName ?? '-'}
                </Text>
                <Text style={styles.colTime}>
                  {formatPdfTimeOnly(event.occurredAt, data.locale)}
                </Text>
              </View>
            ))}
          </View>
        )}

        {data.auditEntries.length > 0 && (
          <View>
            <Text style={styles.sectionTitle}>{m.matchSheet.auditTitle}</Text>
            {data.auditEntries.map((entry, idx) => (
              <View key={`${entry.action}-${idx}`} style={styles.tableRow}>
                <Text style={{ width: '32%', fontFamily: 'Helvetica-Bold' }}>
                  {entry.action}
                </Text>
                <Text style={{ width: '46%' }}>{entry.reason ?? '-'}</Text>
                <Text style={{ width: '22%', textAlign: 'right' }}>
                  {formatPdfDateTime(entry.createdAt, data.locale)}
                </Text>
              </View>
            ))}
          </View>
        )}

        <Text style={styles.sectionTitle}>{m.matchSheet.absencesTitle}</Text>
        {(data.absences?.length ?? 0) === 0 ? (
          <Text style={styles.emptyNotice}>{m.matchSheet.noAbsences}</Text>
        ) : (
          <View style={styles.absencesBox}>
            {data.absences!.map((abs, idx) => (
              <View key={`${abs.displayName}-${idx}`} style={styles.absenceLine}>
                <Text>
                  {abs.jerseyNumber !== null ? `#${abs.jerseyNumber} ` : ''}
                  {abs.displayName} ({abs.teamName})
                  {abs.reason ? ` — ${abs.reason}` : ''}
                </Text>
                <Text style={styles.absenceStatus}>
                  {abs.status === 'INJURED' ||
                  abs.status === 'UNAVAILABLE' ||
                  abs.status === 'SUSPENDED'
                    ? m.matchSheet.availabilityLabels[abs.status]
                    : abs.status}
                </Text>
              </View>
            ))}
          </View>
        )}

        <Text style={styles.sectionTitle}>{m.matchSheet.signaturesTitle}</Text>
        <View style={styles.signaturesRow}>
          {(
            [
              {
                role: 'REFEREE' as const,
                label: m.matchSheet.refereeSignature,
                fallbackSub: refereeDisplay,
              },
              {
                role: 'HOME_CAPTAIN' as const,
                label: m.matchSheet.homeCaptainSignature,
                fallbackSub: `${homeLabel} — ${m.matchSheet.unsignedHint}`,
              },
              {
                role: 'AWAY_CAPTAIN' as const,
                label: m.matchSheet.awayCaptainSignature,
                fallbackSub: `${awayLabel} — ${m.matchSheet.unsignedHint}`,
              },
            ] as const
          ).map((slot) => {
            const sig = data.signatures?.find(
              (item) => item.signerRole === slot.role,
            );
            return (
              <View key={slot.role} style={styles.signatureBox}>
                <Text style={styles.signatureLabel}>{slot.label}</Text>
                {sig ? (
                  <View>
                    <Image
                      src={{ data: sig.signaturePng, format: 'png' }}
                      style={styles.signatureImg}
                    />
                    <Text style={styles.signatureSub}>
                      {sig.signerName} ·{' '}
                      {formatPdfDateTime(sig.signedAt, data.locale)}
                    </Text>
                    <Text style={styles.signatureHash}>
                      {m.matchSheet.integrityHash}:{' '}
                      {sig.scoreSha256.slice(0, 16)}…
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.signatureSub}>{slot.fallbackSub}</Text>
                )}
              </View>
            );
          })}
        </View>

        <PdfSponsorsStrip sponsors={data.sponsors} title={m.partnersTitle} />

        <View style={styles.footer} fixed>
          <Text>
            {m.matchSheet.matchId}: {data.matchId} · {m.documentRef}:{' '}
            {data.documentId}
          </Text>
          <Text>
            {m.generatedAt} {formatPdfDateTime(data.generatedAt, data.locale)}
          </Text>
        </View>
      </Page>
    </Document>
  );
}
