import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { formatPdfDateTime, getPdfMessages } from '../i18n/pdf-messages.js';
import type { PlayerLicensePdfData } from './pdf-types.js';
import { PdfSponsorsStrip } from './sponsors-footer.js';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    padding: 40,
    color: '#0f172a',
  },
  card: {
    borderWidth: 2,
    borderColor: '#0f172a',
    borderRadius: 10,
    padding: 24,
    backgroundColor: '#ffffff',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: '#e2e8f0',
    paddingBottom: 14,
    marginBottom: 18,
  },
  brand: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    letterSpacing: 1.5,
    color: '#047857',
    marginBottom: 4,
  },
  title: {
    fontSize: 18,
    fontFamily: 'Helvetica-Bold',
  },
  subtitle: {
    fontSize: 9.5,
    color: '#475569',
    marginTop: 2,
  },
  badge: {
    backgroundColor: '#d1fae5',
    color: '#065f46',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 4,
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
  },
  heroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 16,
    marginBottom: 18,
  },
  playerName: {
    fontSize: 20,
    fontFamily: 'Helvetica-Bold',
    marginBottom: 4,
  },
  teamLine: {
    fontSize: 12,
    color: '#334155',
  },
  jerseyBox: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  jerseyValue: {
    color: '#ffffff',
    fontSize: 24,
    fontFamily: 'Helvetica-Bold',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 18,
  },
  field: {
    width: '50%',
    paddingVertical: 7,
    paddingRight: 12,
  },
  label: {
    fontSize: 8,
    textTransform: 'uppercase',
    color: '#64748b',
    marginBottom: 2,
  },
  value: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
  },
  noteBox: {
    backgroundColor: '#f1f5f9',
    borderRadius: 6,
    padding: 12,
    marginBottom: 20,
    fontSize: 9,
    color: '#334155',
    lineHeight: 1.4,
  },
  stampBox: {
    borderWidth: 1,
    borderColor: '#94a3b8',
    borderStyle: 'dashed',
    borderRadius: 6,
    padding: 12,
    minHeight: 74,
    justifyContent: 'space-between',
  },
  stampLabel: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: '#334155',
  },
  footer: {
    marginTop: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: '#64748b',
  },
});

export function PlayerLicenseDocument({ data }: { data: PlayerLicensePdfData }) {
  const m = getPdfMessages(data.locale);
  const licenseCode =
    data.licenseCode ?? `SF-${data.playerId.replaceAll('-', '').slice(0, 10).toUpperCase()}`;

  return (
    <Document title={`${m.playerLicense.title} - ${data.displayName}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.brand}>{m.brand}</Text>
              <Text style={styles.title}>{m.playerLicense.title}</Text>
              <Text style={styles.subtitle}>{m.playerLicense.subtitle}</Text>
            </View>
            <Text style={styles.badge}>{m.playerLicense.officialBadge}</Text>
          </View>

          <View style={styles.heroRow}>
            <View>
              <Text style={styles.label}>{m.playerLicense.playerName}</Text>
              <Text style={styles.playerName}>{data.displayName}</Text>
              <Text style={styles.teamLine}>{data.teamName}</Text>
            </View>
            <View style={styles.jerseyBox}>
              <Text style={styles.jerseyValue}>
                {data.jerseyNumber !== null ? `#${data.jerseyNumber}` : '--'}
              </Text>
            </View>
          </View>

          <View style={styles.grid}>
            <View style={styles.field}>
              <Text style={styles.label}>{m.playerLicense.licenseCode}</Text>
              <Text style={styles.value}>{licenseCode}</Text>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>{m.playerLicense.tournament}</Text>
              <Text style={styles.value}>{data.tournamentName}</Text>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>{m.playerLicense.organization}</Text>
              <Text style={styles.value}>{data.organizationName}</Text>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>{m.playerLicense.sport}</Text>
              <Text style={styles.value}>{data.sportOrGame}</Text>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>{m.playerLicense.issuedAt}</Text>
              <Text style={styles.value}>
                {formatPdfDateTime(data.generatedAt, data.locale)}
              </Text>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>{m.playerLicense.team}</Text>
              <Text style={styles.value}>{data.teamName}</Text>
            </View>
          </View>

          <Text style={styles.noteBox}>{m.playerLicense.validationNote}</Text>

          <View style={styles.stampBox}>
            <Text style={styles.stampLabel}>
              {m.playerLicense.organizerStamp}
            </Text>
            <Text style={{ fontSize: 8, color: '#64748b' }}>
              {data.organizationName}
            </Text>
          </View>

          <PdfSponsorsStrip sponsors={data.sponsors} title={m.partnersTitle} />

          <View style={styles.footer}>
            <Text>
              {m.documentRef}: {data.documentId}
            </Text>
            <Text>
              {m.generatedAt} {formatPdfDateTime(data.generatedAt, data.locale)}
            </Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
