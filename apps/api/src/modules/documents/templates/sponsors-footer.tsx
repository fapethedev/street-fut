import { Image, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { PdfSponsorItem } from './pdf-types.js';

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 10,
    borderTopWidth: 0.75,
    borderTopColor: '#cbd5e1',
    paddingTop: 6,
  },
  title: {
    fontSize: 6.5,
    textTransform: 'uppercase',
    letterSpacing: 0.9,
    color: '#64748b',
    marginBottom: 4,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 5,
    borderWidth: 0.5,
    borderColor: '#e2e8f0',
    borderRadius: 3,
    backgroundColor: '#f8fafc',
  },
  logo: {
    height: 14,
    maxWidth: 46,
    objectFit: 'contain',
  },
  name: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: '#1e293b',
  },
});

export function PdfSponsorsStrip({
  sponsors,
  title,
}: {
  sponsors?: PdfSponsorItem[];
  title: string;
}) {
  if (!sponsors || sponsors.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrapper}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.row}>
        {sponsors.slice(0, 8).map((sponsor, idx) => (
          <View key={`${sponsor.name}-${idx}`} style={styles.item}>
            {sponsor.logoBuffer && sponsor.logoFormat ? (
              <Image
                src={{ data: sponsor.logoBuffer, format: sponsor.logoFormat }}
                style={styles.logo}
              />
            ) : null}
            <Text style={styles.name}>{sponsor.name}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
