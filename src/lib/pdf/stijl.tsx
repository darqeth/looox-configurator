import React from 'react'
import { Font, View, Text } from '@react-pdf/renderer'
import { PdfLogo } from './pdf-logo'
import { FIGTREE_400, FIGTREE_500, FIGTREE_600, FIGTREE_700 } from './font-data'

// Gedeelde huisstijl van alle offerte- en order-PDF's. Zelfde opzet als de
// documenten uit het orderplatform (RM Portal): wit vel, logo linksboven,
// afzender rechtsboven, kleine kapitalen als labels, dunne lijnen in plaats
// van gekleurde vlakken, bedragen rechts.
// Kleuren zijn de waarden van de LoooX-tokens (tekst, secundaire tekst, lijn);
// react-pdf kent geen CSS-variabelen, vandaar hier als constante.

export const FONT = 'Figtree'
export const INK = '#24281e'
export const MUTED = '#625f52'
export const LINE = '#ddd3c1'
export const WIT = '#FFFFFF'

Font.register({
  family: FONT,
  fonts: [
    { src: FIGTREE_400, fontWeight: 400 },
    { src: FIGTREE_500, fontWeight: 500 },
    { src: FIGTREE_600, fontWeight: 600 },
    { src: FIGTREE_700, fontWeight: 700 },
  ],
})
// Geen automatische woordafbreking: artikelnummers en namen blijven heel
Font.registerHyphenationCallback((woord) => [woord])

// Afzender en voettekst van documenten die LoooX zelf verstuurt (orders)
export const LOOOX_AFZENDER = ['LoooX B.V.', 'Maagdenburgstraat 8', '7421 ZB Deventer', 'info@looox.eu']
export const LOOOX_VOET = 'LoooX B.V.  ·  Maagdenburgstraat 8, 7421 ZB Deventer  ·  info@looox.eu'
/** Tweede regel van de voettekst op documenten van LoooX zelf */
export const LOOOX_BEDRIJFSGEGEVENS = 'BTW nr. NL.818 859 738 B01  ·  KvK nr. 08167193  ·  Rabobank NL75 RABO 0109 2613 48  ·  BIC RABONL2U'

const DUN = 0.75
const kapitaal = { fontSize: 6.5, fontWeight: 500, color: MUTED, letterSpacing: 1.1, textTransform: 'uppercase' } as const

/**
 * Stijlen onder de namen die de documenten al gebruiken. Een document zet deze
 * achteraan in zijn eigen StyleSheet, zodat ze de oude opmaak vervangen.
 */
export const basisStijl = {
  page: { fontFamily: FONT, fontSize: 9, color: INK, padding: 40, paddingBottom: 54, backgroundColor: WIT },

  section: { marginBottom: 14 },
  sectionTitle: { ...kapitaal, marginBottom: 5 },
  sectionBox: { borderTopWidth: DUN, borderTopColor: INK, borderBottomWidth: DUN, borderBottomColor: LINE, paddingTop: 8, paddingBottom: 4 },

  infoRow: { flexDirection: 'row', marginBottom: 4 },
  infoLabel: { width: 100, color: MUTED, fontSize: 8.5 },
  infoValue: { flex: 1, fontSize: 8.5, fontWeight: 500 },

  // Specificatietabel: label links, waarde rechts ervan, dunne lijn per regel
  table: { borderTopWidth: DUN, borderTopColor: INK },
  tableRow: { flexDirection: 'row', borderBottomWidth: DUN, borderBottomColor: LINE, paddingVertical: 6 },
  tableRowLast: { flexDirection: 'row', borderBottomWidth: DUN, borderBottomColor: LINE, paddingVertical: 6 },
  tableLabel: { width: 140, color: MUTED, fontSize: 8.5 },
  tableValue: { flex: 1, fontSize: 8.5, fontWeight: 500 },

  // Prijsblok rechts uitgelijnd, totaal onder een donkere lijn
  pricingBox: { width: 285, marginLeft: 'auto' },
  pricingRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  pricingLabel: { color: INK, fontSize: 8.5 },
  pricingValue: { fontSize: 8.5 },
  pricingDivider: { borderTopWidth: DUN, borderTopColor: INK, marginTop: 3, marginBottom: 8 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  totalLabel: { fontWeight: 600, fontSize: 9, color: INK },
  totalValue: { fontWeight: 700, fontSize: 13, color: INK },
  vatNote: { fontSize: 7.5, color: MUTED, marginTop: 4, textAlign: 'right' },

  notesBox: {},
  notesText: { fontSize: 8.5, color: INK, lineHeight: 1.5 },
  noticeBox: {},
  noticeText: { fontSize: 8, color: MUTED, lineHeight: 1.6 },
  notice: { fontSize: 8, color: MUTED, lineHeight: 1.6 },

  // Kop van een bijlagepagina
  companyName: { fontSize: 10, fontWeight: 600, color: INK, marginBottom: 2 },
  companyDetails: { fontSize: 8, color: MUTED, marginTop: 1 },
  docTitle: { fontSize: 18, fontWeight: 700, color: INK },
  headerMeta: { fontSize: 8, color: MUTED, marginTop: 2 },

  footer: {
    position: 'absolute', bottom: 26, left: 40, right: 40, borderTopWidth: DUN, borderTopColor: LINE,
    paddingTop: 7, flexDirection: 'row', justifyContent: 'space-between',
  },
  footerText: { fontSize: 7, color: MUTED },
} as const

/** Logo linksboven, afzender rechtsboven. De eerste regel is de naam. */
export function PdfKop({ afzender }: { afzender: (string | null | undefined | false)[] }) {
  const regels = afzender.filter((r): r is string => !!r)
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 22 }}>
      <PdfLogo height={34} />
      <View style={{ alignItems: 'flex-end', maxWidth: 280 }}>
        {regels.map((r, i) => (
          <Text key={i} style={{ fontSize: 7.5, color: MUTED, marginBottom: 2.5, textAlign: 'right' }}>{r}</Text>
        ))}
      </View>
    </View>
  )
}

export type PdfBlok = { kop: string; regels: (string | null | undefined | false)[] }

/** Adresblokken naast elkaar ("Offerte aan", "Dealer"). De eerste regel staat vet. */
export function PdfBlokken({ blokken }: { blokken: (PdfBlok | null | undefined | false)[] }) {
  const lijst = blokken.filter((b): b is PdfBlok => !!b && b.regels.some(Boolean))
  if (lijst.length === 0) return null
  return (
    <View style={{ flexDirection: 'row', marginBottom: 20 }}>
      {lijst.map((b) => (
        <View key={b.kop} style={{ flex: 1, paddingRight: 12 }}>
          <Text style={{ ...kapitaal, marginBottom: 5 }}>{b.kop}</Text>
          {b.regels.filter((r): r is string => !!r).map((r, i) => (
            <Text key={i} style={{ fontSize: 8.5, marginBottom: 2.5, fontWeight: i === 0 ? 600 : 400 }}>{r}</Text>
          ))}
        </View>
      ))}
    </View>
  )
}

/** Titelregel: soort document vet, de naam ernaast in grijs. */
export function PdfTitel({ titel, naam }: { titel: string; naam?: string | null }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: 12 }}>
      <Text style={{ fontSize: 17, fontWeight: 700, color: INK }}>{titel}</Text>
      {naam ? <Text style={{ fontSize: 17, color: MUTED, marginLeft: 8, flex: 1 }}>{naam}</Text> : null}
    </View>
  )
}

/** Kenmerken op één rij tussen een donkere en een lichte lijn; de laatste staat rechts. */
export function PdfMeta({ items }: { items: ([string, string | number | null | undefined] | null | undefined | false)[] }) {
  const lijst = items.filter((i): i is [string, string | number] => !!i && i[1] !== null && i[1] !== undefined && i[1] !== '')
  return (
    <View style={{ flexDirection: 'row', borderTopWidth: DUN, borderTopColor: INK, borderBottomWidth: DUN, borderBottomColor: LINE, paddingTop: 9, paddingBottom: 8, marginBottom: 16 }}>
      {lijst.map(([label, waarde], i) => {
        const laatste = i === lijst.length - 1 && lijst.length > 1
        return (
          <View key={label} style={{ flex: 1, alignItems: laatste ? 'flex-end' : 'flex-start', paddingRight: laatste ? 0 : 8 }}>
            <Text style={{ ...kapitaal, marginBottom: 4 }}>{label}</Text>
            <Text style={{ fontSize: 8.5, textAlign: laatste ? 'right' : 'left' }}>{String(waarde)}</Text>
          </View>
        )
      })}
    </View>
  )
}

/** Voettekst op elke pagina, met paginanummer rechts. gegevens: tweede regel met btw, KvK en bank. */
export function PdfVoet({ links, rechts, gegevens }: { links: string; rechts?: string; gegevens?: string }) {
  return (
    <View style={gegevens ? [basisStijl.footer, { bottom: 18 }] : basisStijl.footer} fixed>
      <View>
        <Text style={basisStijl.footerText}>{links}</Text>
        {gegevens ? <Text style={[basisStijl.footerText, { marginTop: 2.5 }]}>{gegevens}</Text> : null}
      </View>
      <Text style={basisStijl.footerText} render={({ pageNumber, totalPages }) => `${rechts ? `${rechts}  ·  ` : ''}${pageNumber} / ${totalPages}`} />
    </View>
  )
}

/** Kop van een bijlagepagina: logo links, titel en kenmerk rechts. */
export function PdfBijlageKop({ titel, sub }: { titel: string; sub?: string | null }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, paddingBottom: 10, borderBottomWidth: DUN, borderBottomColor: INK }}>
      <PdfLogo height={26} />
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontSize: 11, fontWeight: 600, color: INK }}>{titel}</Text>
        {sub ? <Text style={{ fontSize: 8, color: MUTED, marginTop: 2 }}>{sub}</Text> : null}
      </View>
    </View>
  )
}
