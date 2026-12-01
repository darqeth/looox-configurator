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
import { MMS, addEuro, calcMmsBruto, clampMmsQuantity, isMmsAllowed, resolveMmsUnitPrice } from '@/lib/mms'
import { PdfLogo } from './pdf-logo'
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
import { getStaffelKorting } from '@/lib/projectspiegel-config'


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
  companyName: {
    fontSize: 16,
    fontFamily: 'Helvetica-Bold',
    color: DARK,
    marginBottom: 3,
  },
  companyDetails: {
    fontSize: 8,
    color: GRAY,
    marginTop: 1,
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

  // Spec table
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

  // Pricing
  pricingBox: {
    backgroundColor: BRAND_LIGHT,
    borderRadius: 4,
    padding: 14,
  },
  pricingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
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
    marginVertical: 8,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  totalLabel: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 10,
    color: DARK,
  },
  totalValue: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 14,
    color: BRAND,
  },
  vatNote: {
    fontSize: 7.5,
    color: GRAY,
    marginTop: 4,
    textAlign: 'right',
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

  // Notes
  notesBox: {
    borderWidth: 1,
    borderColor: DIVIDER,
    borderRadius: 4,
    padding: 10,
  },
  notesText: {
    fontSize: 8.5,
    color: DARK,
    lineHeight: 1.5,
  },

  // Validity notice
  noticeBox: {
    borderWidth: 1,
    borderColor: DIVIDER,
    borderRadius: 4,
    padding: 10,
    backgroundColor: '#F9FAFB',
  },
  noticeText: {
    fontSize: 8,
    color: GRAY,
    lineHeight: 1.6,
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

export type OfferteDocumentProps = {
  configName: string | null
  configDate: string
  articleNumber?: string | null
  dealer: {
    name: string | null
    company: string | null
    email: string
    phone?: string | null
    address?: string | null
    shippingAddress?: string | null
  }
  config: {
    width: number | null
    height: number | null
    options: ConfigOptions
  }
  unitPrice: number
  quantity: number
  attachmentUrl?: string | null
  visualisationUrl?: string | null
}

export default function OfferteDocument({
  configName, configDate, articleNumber,
  dealer, config, unitPrice, quantity,
  attachmentUrl, visualisationUrl,
}: OfferteDocumentProps) {
  const opts = config.options
  // Projectspiegel: nettoprijzen met staffel, geen verlichting of opties
  const isProject = isProjectspiegel(opts)
  const staffelPct = isProject ? getStaffelKorting(quantity) : 0
  const docTitel = isProject ? 'Prijsopgave' : 'Offerte'
  // Mirror Maintenance Set: eigen regel naast de spiegels. Btw rekenen we op de cent.
  const mmsQuantity = isMmsAllowed(opts.shape) ? clampMmsQuantity(opts.mmsQuantity) : 0
  const mmsUnitPrice = resolveMmsUnitPrice(opts.mmsUnitPrice)
  const mmsBruto = calcMmsBruto(mmsQuantity, mmsUnitPrice)
  const spiegelSubtotaal = Math.round(unitPrice * quantity * 100) / 100
  const subtotalExclBtw = addEuro(spiegelSubtotaal, mmsBruto)
  const btwBedrag = addEuro(Math.round(spiegelSubtotaal * 21) / 100, Math.round(mmsBruto * 21) / 100)
  const totalInclBtw = addEuro(subtotalExclBtw, btwBedrag)

  const today = formatDate(new Date().toISOString())

  return (
    <Document
      title={`${docTitel} ${configName ?? 'Configuratie'}`}
      author={dealer.company ?? dealer.name ?? 'LoooX dealer'}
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
            <Text style={styles.companyName}>{dealer.company ?? dealer.name ?? 'Uw leverancier'}</Text>
            {dealer.address && <Text style={styles.companyDetails}>{dealer.address}</Text>}
            {dealer.shippingAddress && (
              <Text style={styles.companyDetails}>Afleveradres: {dealer.shippingAddress}</Text>
            )}
            {dealer.phone && <Text style={styles.companyDetails}>{dealer.phone}</Text>}
            <Text style={styles.companyDetails}>{dealer.email}</Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.docTitle}>{docTitel}</Text>
            <Text style={styles.headerMeta}>Datum: {today}</Text>
          </View>
        </View>

        {/* Project */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Project</Text>
          <View style={styles.sectionBox}>
            {articleNumber && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Artikelnummer</Text>
                <Text style={styles.infoValue}>{articleNumber}</Text>
              </View>
            )}
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Projectnaam</Text>
              <Text style={styles.infoValue}>{configName ?? '—'}</Text>
            </View>
            {opts.reference && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Referentie</Text>
                <Text style={styles.infoValue}>{opts.reference}</Text>
              </View>
            )}
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Geconfigureerd op</Text>
              <Text style={styles.infoValue}>{formatDate(configDate)}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Aantal</Text>
              <Text style={styles.infoValue}>{quantity}×</Text>
            </View>
          </View>
        </View>

        {/* Spiegel preview */}
        <View style={[styles.section, { alignItems: 'center' }]}>
          <PdfMirrorPreview opts={opts} width={config.width} height={config.height} />
        </View>

        {/* Specificaties */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{isProject ? 'Specificatie projectspiegel' : 'Spiegelspecificatie'}</Text>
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
                <Text style={styles.tableValue}>{MMS.name}, {mmsQuantity}×</Text>
              </View>
            )}
            </>}
          </View>
        </View>

        {/* Prijs */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Prijsoverzicht</Text>
          {isPrijsOpAanvraag(opts.shape as string) ? (
            <View style={styles.pricingBox}>
              <View style={styles.pricingRow}>
                <Text style={styles.pricingLabel}>Prijs</Text>
                <Text style={[styles.pricingValue, { color: BRAND }]}>Op offerte</Text>
              </View>
              <View style={styles.pricingRow}>
                <Text style={styles.pricingLabel}>Aantal</Text>
                <Text style={styles.pricingValue}>{quantity}×</Text>
              </View>
            </View>
          ) : (
            <View style={styles.pricingBox}>
              <View style={styles.pricingRow}>
                <Text style={styles.pricingLabel}>{isProject ? 'Netto per stuk (excl. btw)' : 'Prijs per stuk (excl. btw)'}</Text>
                <Text style={styles.pricingValue}>{formatPrice(unitPrice)}</Text>
              </View>
              <View style={styles.pricingRow}>
                <Text style={styles.pricingLabel}>Aantal</Text>
                <Text style={styles.pricingValue}>{quantity}×</Text>
              </View>
              {staffelPct > 0 && (
                <View style={styles.pricingRow}>
                  <Text style={styles.pricingLabel}>Staffelkorting bij dit aantal</Text>
                  <Text style={styles.pricingValue}>{(staffelPct * 100).toLocaleString('nl-NL', { maximumFractionDigits: 1 })}%, al verwerkt in de stuksprijs</Text>
                </View>
              )}
              {mmsQuantity > 0 && (
                <View style={styles.pricingRow}>
                  <Text style={styles.pricingLabel}>{MMS.name}, {mmsQuantity}× {formatPrice(mmsUnitPrice)}</Text>
                  <Text style={styles.pricingValue}>{formatPrice(mmsBruto)}</Text>
                </View>
              )}
              <View style={styles.pricingRow}>
                <Text style={styles.pricingLabel}>Subtotaal excl. btw</Text>
                <Text style={styles.pricingValue}>{formatPrice(subtotalExclBtw)}</Text>
              </View>
              <View style={styles.pricingRow}>
                <Text style={styles.pricingLabel}>BTW 21%</Text>
                <Text style={styles.pricingValue}>{formatPrice(btwBedrag)}</Text>
              </View>
              <View style={styles.pricingDivider} />
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Totaal incl. btw</Text>
                <Text style={styles.totalValue}>{formatPrice(totalInclBtw)}</Text>
              </View>
            </View>
          )}
        </View>

        {/* Bijzonderheden */}
        {opts.description && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Bijzonderheden</Text>
            <View style={styles.notesBox}>
              <Text style={styles.notesText}>{opts.description}</Text>
            </View>
          </View>
        )}

        {/* Geldigheid */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Voorwaarden</Text>
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>
              {opts.shape === 'danish-oval'
                ? 'De prijs van de Danish Oval wordt op maat bepaald. U ontvangt een offerte na beoordeling van de specificaties. Productietijd is 4 tot 6 weken na akkoord. Neem contact op voor vragen.'
                : isPrijsOpAanvraag(opts.shape as string)
                ? 'Op aanvraag spiegel — prijs wordt op maat bepaald. U ontvangt een offerte na beoordeling van de tekening en specificaties. Productietijd is 4 tot 6 weken na akkoord. Neem contact op voor vragen.'
                : isProject
                ? 'Deze prijsopgave is 30 dagen geldig. De stuksprijs is een nettoprijs excl. btw en geldt bij het genoemde aantal; bij een ander aantal hoort een andere staffel. Het totaalbedrag is inclusief 21% btw. Onder voorbehoud van beschikbaarheid.'
                : 'Deze offerte is 30 dagen geldig. Prijzen zijn excl. btw, tenzij anders vermeld. Het totaalbedrag is inclusief 21% btw. Onder voorbehoud van beschikbaarheid. Productietijd is 4 tot 6 weken na akkoord. Neem contact op voor vragen of bestelling.'}
            </Text>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>{dealer.company ?? dealer.name ?? ''} - {dealer.email}</Text>
          <Text style={styles.footerText}>{docTitel} {configName ?? ''} - {today}</Text>
        </View>

      </Page>

      {/* Sfeerbeeld: spiegel in de badkamer (consumentenofferte) */}
      {visualisationUrl && (
        <Page size="A4" style={styles.page}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <View>
              <Text style={styles.companyName}>{dealer.company ?? dealer.name ?? 'Uw leverancier'}</Text>
              <Text style={styles.companyDetails}>{dealer.email}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontSize: 11, fontFamily: 'Helvetica-Bold', color: DARK }}>Sfeerimpressie</Text>
              <Text style={{ fontSize: 8, color: GRAY, marginTop: 2 }}>{configName ?? ''}</Text>
            </View>
          </View>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image
            src={visualisationUrl}
            style={{ width: 515, height: 380, objectFit: 'contain' }}
          />
          <Text style={{ fontSize: 8, color: GRAY, marginTop: 8, fontStyle: 'italic' }}>
            Indicatieve weergave. De spiegel is op ware grootte in een voorbeeldbadkamer geplaatst; de afgebeelde badkamer en omgeving zijn ter illustratie.
          </Text>
          <View style={styles.footer} fixed>
            <Text style={styles.footerText}>{dealer.company ?? dealer.name ?? ''} - {dealer.email}</Text>
            <Text style={styles.footerText}>Offerte {configName ?? ''} - Sfeerimpressie</Text>
          </View>
        </Page>
      )}

      {/* Bijlage: maattekening schuine zijden */}
      {attachmentUrl && (
        <Page size="A4" style={styles.page}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <View>
              <Text style={styles.companyName}>{dealer.company ?? dealer.name ?? 'Uw leverancier'}</Text>
              <Text style={styles.companyDetails}>{dealer.email}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontSize: 11, fontFamily: 'Helvetica-Bold', color: DARK }}>Bijlage - Maattekening</Text>
              <Text style={{ fontSize: 8, color: GRAY, marginTop: 2 }}>{configName ?? ''}</Text>
            </View>
          </View>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image
            src={attachmentUrl}
            style={{ width: 515, height: 690, objectFit: 'contain' }}
          />
          <View style={styles.footer} fixed>
            <Text style={styles.footerText}>{dealer.company ?? dealer.name ?? ''} - {dealer.email}</Text>
            <Text style={styles.footerText}>Offerte {configName ?? ''} - Bijlage maattekening</Text>
          </View>
        </Page>
      )}

    </Document>
  )
}
