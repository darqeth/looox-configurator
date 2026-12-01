import React from 'react'
import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer'
import { basisStijl, INK, MUTED, LINE, PdfKop, PdfBlokken, PdfTitel, PdfMeta, PdfVoet, LOOOX_AFZENDER, LOOOX_VOET, LOOOX_BEDRIJFSGEGEVENS } from './stijl'
import { formatDate } from './helpers'
import type { ProjectKlant, ProjectRegel } from '@/lib/project'

// Voorblad van een projectofferte of -order: alle regels met het totaal. Daarachter
// komen de bestaande documenten per regel, samengevoegd tot één PDF.

const GRAY = MUTED

const styles = StyleSheet.create({
  ...basisStijl,
  // Regeltabel: kolomkoppen in kleine kapitalen, dunne lijn per regel, bedragen rechts
  th: { flexDirection: 'row', borderTopWidth: 0.75, borderTopColor: INK, borderBottomWidth: 0.75, borderBottomColor: LINE, paddingVertical: 6 },
  tr: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: LINE, paddingVertical: 8 },
  trLast: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: LINE, paddingVertical: 8 },
  cNr: { width: 22, fontSize: 8.5, color: GRAY },
  cProduct: { flex: 1, paddingRight: 8 },
  cAantal: { width: 44, textAlign: 'right', fontSize: 8.5 },
  cStuk: { width: 78, textAlign: 'right', fontSize: 8.5 },
  cTotaal: { width: 82, textAlign: 'right', fontSize: 8.5, fontWeight: 600 },
  thText: { fontSize: 6.5, fontWeight: 500, color: GRAY, textTransform: 'uppercase', letterSpacing: 1.1 },
  productTitel: { fontSize: 9, fontWeight: 600 },
  productOmschrijving: { fontSize: 8, color: GRAY, marginTop: 2 },
})

function euro(cents: number): string {
  return `€ ${new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100)}`
}

export type ProjectVoorbladProps = {
  /** offerte: voor de klant van de dealer, met btw. order: bevestiging met netto regels. */
  variant: 'offerte' | 'order'
  projectNaam: string
  referentie: string
  /** Order: het gezamenlijke ordernummer */
  orderNummer?: string
  /** Offerte: nummer en de klant van de dealer */
  offerteNummer?: string
  klant?: ProjectKlant | null
  datum: string
  dealer: { name: string | null; company: string | null; email: string; phone?: string | null; address?: string | null }
  regels: ProjectRegel[]
}

export default function ProjectVoorblad({ variant, projectNaam, referentie, orderNummer, offerteNummer, klant, datum, dealer, regels }: ProjectVoorbladProps) {
  const isOrder = variant === 'order'
  const totaal = regels.reduce((som, r) => som + r.totaalCents, 0)
  const btw = Math.round(totaal * 0.21)
  const opAanvraag = regels.filter((r) => r.opAanvraag).length
  const titel = isOrder ? 'Orderbevestiging' : 'Offerte'

  return (
    <Document title={`${titel} ${orderNummer ?? projectNaam}`} author={isOrder ? 'LoooX' : (dealer.company ?? dealer.name ?? 'LoooX dealer')} creator="LoooX Configurator">
      <Page size="A4" style={styles.page}>
        {isOrder ? (
          <>
            <PdfKop afzender={LOOOX_AFZENDER} />
            <PdfBlokken blokken={[
              { kop: 'Dealer', regels: [dealer.company ?? dealer.name ?? '—', dealer.company ? dealer.name : null, dealer.address ? dealer.address.split('\t').filter(Boolean).join(' ') : null, dealer.email, dealer.phone] },
            ]} />
          </>
        ) : (
          <>
            <PdfKop afzender={[
              dealer.company ?? dealer.name ?? 'Uw leverancier',
              dealer.address ? dealer.address.split('\t').filter(Boolean).join(' ') : null,
              [dealer.phone, dealer.email].filter(Boolean).join(' · '),
            ]} />
            <PdfBlokken blokken={[
              klant ? { kop: 'Offerte aan', regels: [klant.naam, klant.adres, klant.plaats] } : null,
            ]} />
          </>
        )}

        <PdfTitel titel={titel} naam={projectNaam} />
        <PdfMeta items={[
          isOrder ? ['Ordernummer', orderNummer] : ['Offertenummer', offerteNummer],
          ['Datum', formatDate(datum)],
          referentie ? ['Referentie', referentie] : null,
          ['Aantal regels', regels.length],
        ]} />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Overzicht</Text>
          <View style={styles.table}>
            <View style={styles.th}>
              <Text style={[styles.cNr, styles.thText]}>Nr</Text>
              <Text style={[styles.cProduct, styles.thText]}>Product</Text>
              <Text style={[styles.cAantal, styles.thText]}>Aantal</Text>
              <Text style={[styles.cStuk, styles.thText]}>Per stuk</Text>
              <Text style={[styles.cTotaal, styles.thText]}>Totaal</Text>
            </View>
            {regels.map((r, i) => (
              <View key={r.id} style={i === regels.length - 1 ? styles.trLast : styles.tr} wrap={false}>
                <Text style={styles.cNr}>{i + 1}</Text>
                <View style={styles.cProduct}>
                  <Text style={styles.productTitel}>{r.titel}</Text>
                  <Text style={styles.productOmschrijving}>{r.omschrijving}</Text>
                </View>
                <Text style={styles.cAantal}>{r.quantity}×</Text>
                <Text style={styles.cStuk}>{r.opAanvraag ? '' : euro(r.stukCents)}</Text>
                <Text style={styles.cTotaal}>{r.opAanvraag ? 'Op aanvraag' : euro(r.totaalCents)}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section} wrap={false}>
          <View style={styles.pricingBox}>
            {isOrder ? (
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Totaal netto excl. btw</Text>
                <Text style={styles.totalValue}>{euro(totaal)}</Text>
              </View>
            ) : (
              <>
                <View style={styles.pricingRow}><Text style={styles.pricingLabel}>Subtotaal excl. btw</Text><Text style={styles.pricingValue}>{euro(totaal)}</Text></View>
                <View style={styles.pricingRow}><Text style={styles.pricingLabel}>BTW 21%</Text><Text style={styles.pricingValue}>{euro(btw)}</Text></View>
                <View style={styles.pricingDivider} />
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Totaal incl. btw</Text>
                  <Text style={styles.totalValue}>{euro(totaal + btw)}</Text>
                </View>
              </>
            )}
          </View>
        </View>

        <Text style={styles.notice}>
          {opAanvraag > 0 ? `${opAanvraag === 1 ? 'Eén regel is' : `${opAanvraag} regels zijn`} op aanvraag en ${opAanvraag === 1 ? 'telt' : 'tellen'} niet mee in het totaal; de prijs volgt na beoordeling. ` : ''}
          Op de volgende pagina&apos;s staat de specificatie per product.
          {isOrder ? '' : ' Deze offerte is 30 dagen geldig. Prijzen zijn excl. btw, tenzij anders vermeld.'}
        </Text>

        <PdfVoet
          gegevens={isOrder ? LOOOX_BEDRIJFSGEGEVENS : undefined}
          links={isOrder ? LOOOX_VOET : [dealer.company ?? dealer.name, dealer.email].filter(Boolean).join('  ·  ')}
          rechts={`${titel} ${orderNummer ?? offerteNummer ?? projectNaam}`}
        />
      </Page>
    </Document>
  )
}
