import { isPrijsOpAanvraag } from '@/lib/configurator-config'
import React from 'react'
import {
  Document,
  Page,
  View,
  Text,
  Image,
  StyleSheet,
} from '@react-pdf/renderer'
import { PdfMirrorPreview } from './mirror-preview'
import { basisStijl, INK, MUTED, PdfKop, PdfBlokken, PdfTitel, PdfMeta, PdfVoet, PdfBijlageKop, LOOOX_AFZENDER, LOOOX_VOET, LOOOX_BEDRIJFSGEGEVENS } from './stijl'
import { getStaffelKorting } from '@/lib/projectspiegel-config'
import { MMS, addEuro, calcMmsBruto, calcMmsNetto, clampMmsQuantity, isMmsAllowed, resolveMmsUnitPrice } from '@/lib/mms'

function formatAddress(str: string | null | undefined): string {
  if (!str) return ''
  const parts = str.split('\t')
  if (parts.length === 5) {
    const [straat, huisnummer, woonplaats, provincie, land] = parts
    const line1 = [straat, huisnummer].filter(Boolean).join(' ')
    const landLabel = land === 'BE' ? 'België' : land === 'NL' ? 'Nederland' : land
    return [line1, woonplaats, provincie, landLabel].filter(Boolean).join(', ')
  }
  return str
}

import {
  ConfigOptions,
  formatShape,
  formatDimensions,
  formatGlas,
  formatLight,
  formatExtras,
  formatDate,
  formatPrice,
  isProjectspiegel,
  projectspiegelRijen,
} from './helpers'


// Kleuren en opmaak komen uit de gedeelde huisstijl (stijl.tsx)
const BRAND = INK
const GRAY = MUTED

const styles = StyleSheet.create({ ...basisStijl })

export type OrderDocumentProps = {
  orderNumber: string
  orderDate: string
  articleNumber?: string | null
  status: string
  dealer: {
    name: string | null
    company: string | null
    email: string
    phone?: string | null
    address?: string | null
    shippingAddress?: string | null
  }
  config: {
    name: string | null
    width: number | null
    height: number | null
    options: ConfigOptions
  }
  unitPrice: number
  korting: number
  quantity: number
  notes?: string | null
  attachmentUrl?: string | null
  staffelKortingPct?: number
}

const STATUS_NL: Record<string, string> = {
  pending: 'In behandeling',
  confirmed: 'Bevestigd',
  shipped: 'Verzonden',
  delivered: 'Geleverd',
  cancelled: 'Geannuleerd',
}

export default function OrderDocument({
  orderNumber, orderDate, articleNumber, status,
  dealer, config, unitPrice, korting, quantity, notes, attachmentUrl, staffelKortingPct,
}: OrderDocumentProps) {
  const opts = config.options
  const isOpAanvraag = isPrijsOpAanvraag(opts.shape as string)
  const docTitle = isOpAanvraag ? 'Offerteaanvraag' : 'Orderbevestiging'
  const nummerLabel = isOpAanvraag ? 'Offertenummer' : 'Ordernummer'
  // Projectspiegel: unitPrice is al de nettoprijs per stuk (staffel verwerkt), zonder dealerkorting en met centen
  const isProject = isProjectspiegel(opts)
  const projectStaffelPct = isProject ? getStaffelKorting(quantity) : 0
  const nettoUnitPrice = isProject ? unitPrice : Math.round(unitPrice * (1 - korting / 100))
  const staffelAmountPerStuk = !isProject && staffelKortingPct && staffelKortingPct > 0
    ? Math.round(nettoUnitPrice * staffelKortingPct)
    : 0
  const finalNettoUnitPrice = nettoUnitPrice - staffelAmountPerStuk
  const nettoSubtotal = Math.round(finalNettoUnitPrice * quantity * 100) / 100
  const discountAmount = (opts.discountAmount as number | null) ?? 0
  // Mirror Maintenance Set: aparte regel, alleen dealerkorting (zie lib/mms.ts)
  const mmsQuantity = isMmsAllowed(opts.shape) ? clampMmsQuantity(opts.mmsQuantity) : 0
  const mmsUnitPrice = resolveMmsUnitPrice(opts.mmsUnitPrice)
  const mmsBruto = calcMmsBruto(mmsQuantity, mmsUnitPrice)
  const mmsNetto = calcMmsNetto(mmsQuantity, korting, mmsUnitPrice)
  // Eén kortingsregel: korting op de spiegel (per stuk) plus die op de set, opgeteld
  const dealerKortingBedrag = addEuro(Math.round(unitPrice * korting / 100), mmsQuantity > 0 ? addEuro(mmsBruto, -mmsNetto) : 0)
  // Met een set erbij benoemen we expliciet welke regels over de spiegel gaan
  const spiegelSuffix = mmsQuantity > 0 ? ' (spiegel)' : ''
  const nettoTotal = mmsQuantity > 0 ? addEuro(nettoSubtotal - discountAmount, mmsNetto) : nettoSubtotal - discountAmount

  return (
    <Document
      title={`${docTitle} ${orderNumber}`}
      author="LoooX"
      creator="LoooX Configurator"
    >
      <Page size="A4" style={styles.page}>

        <PdfKop afzender={LOOOX_AFZENDER} />

        <PdfBlokken blokken={[
          { kop: 'Dealer', regels: [dealer.company ?? dealer.name ?? '—', dealer.company ? dealer.name : null, formatAddress(dealer.address), dealer.email, dealer.phone] },
          dealer.shippingAddress ? { kop: 'Afleveradres', regels: [formatAddress(dealer.shippingAddress)] } : null,
        ]} />

        <PdfTitel titel={docTitle} naam={config.name} />
        <PdfMeta items={[
          [nummerLabel, orderNumber],
          ['Datum', formatDate(orderDate)],
          ['Status', STATUS_NL[status] ?? status],
          articleNumber ? ['Artikelnummer', articleNumber] : null,
          ['Aantal', `${quantity}×`],
          ['Uw referentie', opts.reference || '—'],
        ]} />

        {/* Spiegel preview */}
        <View style={[styles.section, { alignItems: 'center' }]}>
          <PdfMirrorPreview opts={config.options} width={config.width} height={config.height} />
        </View>

        {/* Specificaties */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Specificatie</Text>
          <View style={styles.table}>
            {isProject ? projectspiegelRijen(opts, config.width, config.height).map(([label, waarde], i, alle) => (
              <View key={label} style={i === alle.length - 1 ? styles.tableRowLast : styles.tableRow}>
                <Text style={styles.tableLabel}>{label}</Text>
                <Text style={styles.tableValue}>{waarde}</Text>
              </View>
            )) : <>
            <View style={styles.tableRow}>
              <Text style={styles.tableLabel}>Vorm</Text>
              <Text style={styles.tableValue}>{formatShape(opts.shape)}</Text>
            </View>
            <View style={styles.tableRow}>
              <Text style={styles.tableLabel}>Afmeting</Text>
              <Text style={styles.tableValue}>
                {formatDimensions(opts.shape, config.width, config.height, opts)}
              </Text>
            </View>
            <View style={styles.tableRow}>
              <Text style={styles.tableLabel}>Glas</Text>
              <Text style={styles.tableValue}>{formatGlas(opts.glasKleur)}</Text>
            </View>
            <View style={styles.tableRow}>
              <Text style={styles.tableLabel}>Directe verlichting</Text>
              <Text style={styles.tableValue}>{formatLight(opts.directLight, opts)}</Text>
            </View>
            <View style={styles.tableRow}>
              <Text style={styles.tableLabel}>Indirecte verlichting</Text>
              <Text style={styles.tableValue}>{formatLight(opts.indirectLight, opts)}</Text>
            </View>
            <View style={mmsQuantity > 0 ? styles.tableRow : styles.tableRowLast}>
              <Text style={styles.tableLabel}>Extra opties</Text>
              <Text style={styles.tableValue}>
                {formatExtras(opts.extras, opts.optionSubChoices)}
              </Text>
            </View>
            {mmsQuantity > 0 && (
              <View style={styles.tableRowLast}>
                <Text style={styles.tableLabel}>Accessoire</Text>
                <Text style={styles.tableValue}>{MMS.name}, {mmsQuantity}×, EAN {MMS.ean}</Text>
              </View>
            )}
            </>}
          </View>
        </View>

        {/* Prijs */}
        {isOpAanvraag ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Prijs</Text>
            <View style={styles.pricingBox}>
              <View style={styles.pricingRow}>
                <Text style={styles.pricingLabel}>Prijs</Text>
                <Text style={styles.pricingValue}>Op aanvraag</Text>
              </View>
              <Text style={styles.vatNote}>De prijs wordt nader bepaald en gecommuniceerd.</Text>
            </View>
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Prijsoverzicht (excl. BTW)</Text>
            <View style={styles.pricingBox}>
              {!isProject && <View style={styles.pricingRow}>
                <Text style={styles.pricingLabel}>Bruto ex. BTW{spiegelSuffix}</Text>
                <Text style={[styles.pricingValue, { color: GRAY }]}>{formatPrice(unitPrice)}</Text>
              </View>}
              {/* De set staat boven de dealerkorting, zodat zichtbaar is dat de korting daar ook op geldt */}
              {mmsQuantity > 0 && (
                <View style={styles.pricingRow}>
                  <Text style={styles.pricingLabel}>{MMS.name}, {mmsQuantity}× {formatPrice(mmsUnitPrice)} bruto</Text>
                  <Text style={[styles.pricingValue, { color: GRAY }]}>{formatPrice(mmsBruto)}</Text>
                </View>
              )}
              {!isProject && <View style={styles.pricingRow}>
                <Text style={styles.pricingLabel}>Dealer korting ({korting}%)</Text>
                <Text style={[styles.pricingValue, { color: GRAY }]}>-{formatPrice(dealerKortingBedrag)}</Text>
              </View>}
              {projectStaffelPct > 0 && (
                <View style={styles.pricingRow}>
                  <Text style={styles.pricingLabel}>Staffelkorting bij dit aantal</Text>
                  <Text style={[styles.pricingValue, { color: GRAY }]}>{(projectStaffelPct * 100).toLocaleString('nl-NL', { maximumFractionDigits: 1 })}%, al verwerkt</Text>
                </View>
              )}
              {staffelAmountPerStuk > 0 && (
                <View style={styles.pricingRow}>
                  <Text style={styles.pricingLabel}>
                    Staffelkorting ({((staffelKortingPct ?? 0) * 100).toFixed(0)}%)
                  </Text>
                  <Text style={[styles.pricingValue, { color: GRAY }]}>-{formatPrice(staffelAmountPerStuk)}</Text>
                </View>
              )}
              <View style={styles.pricingRow}>
                <Text style={styles.pricingLabel}>{isProject ? 'Netto per stuk ex. BTW' : `Netto ex. BTW${spiegelSuffix}`}</Text>
                <Text style={styles.pricingValue}>{formatPrice(finalNettoUnitPrice)}</Text>
              </View>
              <View style={styles.pricingRow}>
                <Text style={styles.pricingLabel}>{mmsQuantity > 0 ? 'Aantal spiegels' : 'Aantal'}</Text>
                <Text style={styles.pricingValue}>{quantity}×</Text>
              </View>
              {opts.discountType && opts.discountAmount ? (
                <>
                  <View style={styles.pricingRow}>
                    <Text style={styles.pricingLabel}>Subtotaal</Text>
                    <Text style={[styles.pricingValue, { color: GRAY }]}>{formatPrice(nettoSubtotal)}</Text>
                  </View>
                  <View style={styles.pricingRow}>
                    <Text style={styles.pricingLabel}>
                      Kortingscode ({opts.discountType === 'pct' ? `${opts.discountValue}%` : `${formatPrice(opts.discountValue ?? 0)} eenmalig`})
                    </Text>
                    <Text style={[styles.pricingValue, { color: BRAND }]}>
                      -{formatPrice(discountAmount)}
                    </Text>
                  </View>
                </>
              ) : null}
              <View style={styles.pricingDivider} />
              <View style={styles.pricingRow}>
                <Text style={styles.totalLabel}>Totaal</Text>
                <Text style={styles.totalValue}>{formatPrice(nettoTotal)}</Text>
              </View>
              <Text style={styles.vatNote}>Alle prijzen excl. BTW</Text>
            </View>
          </View>
        )}

        {/* Bijzonderheden */}
        {(notes || opts.description) && (
          <View style={styles.section} wrap={(notes ?? opts.description ?? '').length > 1500}>
            <Text style={styles.sectionTitle}>Bijzonderheden</Text>
            <View style={styles.notesBox}>
              <Text style={styles.notesText}>{notes ?? opts.description}</Text>
            </View>
          </View>
        )}

        {/* Footer */}
        <PdfVoet links={LOOOX_VOET} gegevens={LOOOX_BEDRIJFSGEGEVENS} rechts={orderNumber} />

      </Page>

      {/* Bijlage: maattekening schuine zijden */}
      {attachmentUrl && (
        <Page size="A4" style={styles.page}>
          <PdfBijlageKop titel="Bijlage maattekening" sub={`${orderNumber} · ${config.name ?? ''}`} />
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image
            src={attachmentUrl}
            style={{ width: 515, height: 690, objectFit: 'contain' }}
          />
          <PdfVoet links={LOOOX_VOET} gegevens={LOOOX_BEDRIJFSGEGEVENS} rechts={`${orderNumber}  ·  Bijlage maattekening`} />
        </Page>
      )}

    </Document>
  )
}
