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
import { PdfLogo } from './pdf-logo'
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


const BRAND = '#3D6B4F'
const BRAND_LIGHT = '#EAF0EC'
const GRAY = '#6B7280'
const DARK = '#111827'
const DIVIDER = '#E5E7EB'

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    fontSize: 9,
    color: DARK,
    padding: 40,
    backgroundColor: '#FFFFFF',
  },

  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 2,
    borderBottomColor: BRAND,
  },
  logo: {
    fontSize: 20,
    fontFamily: 'Helvetica-Bold',
    color: BRAND,
    letterSpacing: 2,
  },
  headerRight: {
    alignItems: 'flex-end',
  },
  docTitle: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: DARK,
    marginBottom: 4,
  },
  headerMeta: {
    fontSize: 8,
    color: GRAY,
    marginTop: 2,
  },

  // Section
  section: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: BRAND,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  sectionBox: {
    backgroundColor: BRAND_LIGHT,
    borderRadius: 4,
    padding: 10,
  },

  // Two columns
  row2: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 12,
  },
  col: {
    flex: 1,
  },

  // Info rows
  infoRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  infoLabel: {
    width: 110,
    color: GRAY,
    fontSize: 8.5,
  },
  infoValue: {
    flex: 1,
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
  },

  // Specs table
  table: {
    borderWidth: 1,
    borderColor: DIVIDER,
    borderRadius: 4,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: DIVIDER,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tableRowLast: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tableLabel: {
    width: 130,
    color: GRAY,
    fontSize: 8.5,
  },
  tableValue: {
    flex: 1,
    fontSize: 8.5,
  },

  // Pricing box
  pricingBox: {
    backgroundColor: BRAND_LIGHT,
    borderRadius: 4,
    padding: 12,
    marginTop: 4,
  },
  pricingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  pricingLabel: {
    color: GRAY,
    fontSize: 8.5,
  },
  pricingValue: {
    fontSize: 8.5,
  },
  pricingDivider: {
    borderTopWidth: 1,
    borderTopColor: BRAND,
    marginVertical: 6,
  },
  totalLabel: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 10,
    color: DARK,
  },
  totalValue: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 12,
    color: BRAND,
  },
  vatNote: {
    fontSize: 7.5,
    color: GRAY,
    marginTop: 3,
    textAlign: 'right',
  },

  // Notes
  notesBox: {
    borderWidth: 1,
    borderColor: DIVIDER,
    borderRadius: 4,
    padding: 10,
    marginTop: 4,
  },
  notesText: {
    fontSize: 8.5,
    color: DARK,
    lineHeight: 1.5,
  },

  // Footer
  footer: {
    position: 'absolute',
    bottom: 28,
    left: 40,
    right: 40,
    borderTopWidth: 1,
    borderTopColor: DIVIDER,
    paddingTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerText: {
    fontSize: 7.5,
    color: GRAY,
  },
})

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

        {/* Logo gecentreerd bovenaan */}
        <View style={{ alignItems: 'center', marginBottom: 4 }}>
          <PdfLogo />
        </View>

        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerMeta}>{isProject ? 'Projectspiegel' : 'Spiegel op maat'}</Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.docTitle}>{docTitle}</Text>
            <Text style={styles.headerMeta}>Datum: {formatDate(orderDate)}</Text>
            <Text style={styles.headerMeta}>Status: {STATUS_NL[status] ?? status}</Text>
          </View>
        </View>

        {/* Dealer + Config info naast elkaar */}
        <View style={styles.row2}>
          <View style={styles.col}>
            <Text style={styles.sectionTitle}>Dealer</Text>
            <View style={styles.sectionBox}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Bedrijf</Text>
                <Text style={styles.infoValue}>{dealer.company ?? '—'}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Naam</Text>
                <Text style={styles.infoValue}>{dealer.name ?? '—'}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>E-mail</Text>
                <Text style={styles.infoValue}>{dealer.email}</Text>
              </View>
              {dealer.phone && (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Telefoon</Text>
                  <Text style={styles.infoValue}>{dealer.phone}</Text>
                </View>
              )}
              {dealer.address && (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Adres</Text>
                  <Text style={styles.infoValue}>{formatAddress(dealer.address)}</Text>
                </View>
              )}
              {dealer.shippingAddress && (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Afleveradres</Text>
                  <Text style={styles.infoValue}>{formatAddress(dealer.shippingAddress)}</Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.col}>
            <Text style={styles.sectionTitle}>Project</Text>
            <View style={styles.sectionBox}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{nummerLabel}</Text>
                <Text style={styles.infoValue}>{orderNumber}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Projectnaam</Text>
                <Text style={styles.infoValue}>{config.name ?? '—'}</Text>
              </View>
              {opts.reference && (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Referentie</Text>
                  <Text style={styles.infoValue}>{opts.reference}</Text>
                </View>
              )}
              {articleNumber && (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Artikelnummer</Text>
                  <Text style={styles.infoValue}>{articleNumber}</Text>
                </View>
              )}
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Aantal</Text>
                <Text style={styles.infoValue}>{quantity}×</Text>
              </View>
            </View>
          </View>
        </View>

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
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>LoooX - Spiegel op maat - info@looox.nl</Text>
          <Text style={styles.footerText}>{orderNumber} - {formatDate(orderDate)}</Text>
        </View>

      </Page>

      {/* Bijlage: maattekening schuine zijden */}
      {attachmentUrl && (
        <Page size="A4" style={styles.page}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <PdfLogo />
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontSize: 11, fontFamily: 'Helvetica-Bold', color: DARK }}>Bijlage - Maattekening</Text>
              <Text style={{ fontSize: 8, color: GRAY, marginTop: 2 }}>{orderNumber} - {config.name ?? ''}</Text>
            </View>
          </View>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image
            src={attachmentUrl}
            style={{ width: 515, height: 690, objectFit: 'contain' }}
          />
          <View style={styles.footer} fixed>
            <Text style={styles.footerText}>LoooX - Spiegel op maat - info@looox.nl</Text>
            <Text style={styles.footerText}>{orderNumber} - Bijlage maattekening</Text>
          </View>
        </Page>
      )}

    </Document>
  )
}
