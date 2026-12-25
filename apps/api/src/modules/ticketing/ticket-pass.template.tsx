import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
} from '@react-pdf/renderer';
import type { AppLocale, TicketPaymentStatus } from '@street-fut/shared';
import { formatPdfDateTime, getPdfMessages } from '../documents/i18n/pdf-messages.js';
import { getDefaultBrandLogoBuffer } from '../documents/templates/brand-logo.util.js';
import type { PdfSponsorItem } from '../documents/templates/pdf-types.js';
import { PdfSponsorsStrip } from '../documents/templates/sponsors-footer.js';

export interface TicketPassPdfData {
  locale: AppLocale;
  tournamentName: string;
  organizationName: string;
  tierName: string;
  holderName: string;
  ticketCode: string;
  priceCents: number;
  currency: string;
  paymentStatus: TicketPaymentStatus;
  issuedAt: Date;
  qrPngBuffer: Buffer;
  sponsors: PdfSponsorItem[];
}

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    padding: 36,
    color: '#16201c',
    backgroundColor: '#f6f2e8',
  },
  card: {
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#16201c',
    borderRadius: 12,
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: '#e2e8f0',
    paddingBottom: 12,
    marginBottom: 16,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logo: {
    width: 34,
    height: 34,
    objectFit: 'contain',
  },
  brand: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    letterSpacing: 1.5,
    color: '#047857',
  },
  title: {
    fontSize: 18,
    fontFamily: 'Helvetica-Bold',
  },
  badge: {
    backgroundColor: '#d1fae5',
    color: '#065f46',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 4,
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
  },
  body: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 18,
    marginBottom: 14,
  },
  infoCol: {
    flex: 1,
    gap: 8,
  },
  label: {
    fontSize: 7.5,
    textTransform: 'uppercase',
    color: '#64748b',
  },
  value: {
    fontSize: 12,
    fontFamily: 'Helvetica-Bold',
  },
  qrBox: {
    width: 152,
    alignItems: 'center',
    padding: 10,
    borderWidth: 1.5,
    borderColor: '#16201c',
    borderRadius: 8,
    backgroundColor: '#ffffff',
  },
  qrImage: {
    width: 128,
    height: 128,
  },
  codeText: {
    marginTop: 6,
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    letterSpacing: 1,
  },
  note: {
    marginTop: 10,
    backgroundColor: '#f1f5f9',
    borderRadius: 6,
    padding: 9,
    fontSize: 8.5,
    color: '#334155',
  },
});

export function TicketPassDocument({ data }: { data: TicketPassPdfData }) {
  const m = getPdfMessages(data.locale);
  const logoBuffer = getDefaultBrandLogoBuffer();
  const isFr = data.locale === 'fr';
  const priceLabel =
    data.priceCents === 0
      ? isFr
        ? 'Gratuit'
        : 'Free'
      : `${(data.priceCents / 100).toFixed(2)} ${data.currency}`;

  return (
    <Document title={`${data.tournamentName} — ${data.ticketCode}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.brandRow}>
              {logoBuffer ? (
                <Image
                  src={{ data: logoBuffer, format: 'png' }}
                  style={styles.logo}
                />
              ) : null}
              <View>
                <Text style={styles.brand}>{m.brand}</Text>
                <Text style={styles.title}>
                  {isFr ? 'Billet d’accès officiel' : 'Official Event Pass'}
                </Text>
              </View>
            </View>
            <Text style={styles.badge}>{data.paymentStatus}</Text>
          </View>

          <View style={styles.body}>
            <View style={styles.infoCol}>
              <View>
                <Text style={styles.label}>{isFr ? 'Compétition' : 'Competition'}</Text>
                <Text style={styles.value}>{data.tournamentName}</Text>
              </View>
              <View>
                <Text style={styles.label}>{isFr ? 'Organisation' : 'Organization'}</Text>
                <Text style={styles.value}>{data.organizationName}</Text>
              </View>
              <View>
                <Text style={styles.label}>{isFr ? 'Catégorie' : 'Tier'}</Text>
                <Text style={styles.value}>
                  {data.tierName} ({priceLabel})
                </Text>
              </View>
              <View>
                <Text style={styles.label}>{isFr ? 'Titulaire' : 'Ticket Holder'}</Text>
                <Text style={styles.value}>{data.holderName}</Text>
              </View>
              <View>
                <Text style={styles.label}>{isFr ? 'Émis le' : 'Issued on'}</Text>
                <Text style={{ fontSize: 9.5 }}>
                  {formatPdfDateTime(data.issuedAt, data.locale)}
                </Text>
              </View>
            </View>

            <View style={styles.qrBox}>
              <Image
                src={{ data: data.qrPngBuffer, format: 'png' }}
                style={styles.qrImage}
              />
              <Text style={styles.codeText}>{data.ticketCode}</Text>
            </View>
          </View>

          <Text style={styles.note}>
            {isFr
              ? 'Présentez ce QR code signé cryptographiquement (Ed25519) à l’entrée du stade. Vérifiable hors-ligne et valable pour une seule admission.'
              : 'Present this cryptographically signed QR code (Ed25519) at the stadium gate. Verifiable offline and valid for a single admission.'}
          </Text>

          <PdfSponsorsStrip sponsors={data.sponsors} title={m.partnersTitle} />
        </View>
      </Page>
    </Document>
  );
}
