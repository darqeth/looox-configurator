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
import { basisStijl, INK, MUTED, PdfKop, PdfTitel, PdfMeta, PdfVoet, PdfBijlageKop } from './stijl'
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


// Kleuren en opmaak komen uit de gedeelde huisstijl (stijl.tsx)
const BRAND = INK
const GRAY = MUTED

const styles = StyleSheet.create({ ...basisStijl })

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
  const voet = [dealer.company ?? dealer.name, dealer.email].filter(Boolean).join('  ·  ')

  return (
    <Document
      title={`${docTitel} ${configName ?? 'Configuratie'}`}
      author={dealer.company ?? dealer.name ?? 'LoooX dealer'}
      creator="LoooX Configurator"
    >
      <Page size="A4" style={styles.page}>

        <PdfKop afzender={[
          dealer.company ?? dealer.name ?? 'Uw leverancier',
          dealer.address,
          dealer.shippingAddress && `Afleveradres: ${dealer.shippingAddress}`,
          [dealer.phone, dealer.email].filter(Boolean).join(' · '),
        ]} />

        <PdfTitel titel={docTitel} naam={configName} />
        <PdfMeta items={[
          articleNumber ? ['Artikelnummer', articleNumber] : null,
          ['Datum', today],
          ['Geconfigureerd op', formatDate(configDate)],
          opts.reference ? ['Referentie', opts.reference] : null,
          ['Aantal', `${quantity}×`],
        ]} />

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
        <PdfVoet links={voet} rechts={`${docTitel} ${configName ?? ''}`.trim()} />

      </Page>

      {/* Sfeerbeeld: spiegel in de badkamer (consumentenofferte) */}
      {visualisationUrl && (
        <Page size="A4" style={styles.page}>
          <PdfBijlageKop titel="Sfeerimpressie" sub={configName} />
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image
            src={visualisationUrl}
            style={{ width: 515, height: 380, objectFit: 'contain' }}
          />
          <Text style={{ fontSize: 8, color: GRAY, marginTop: 8 }}>
            Indicatieve weergave. De spiegel is op ware grootte in een voorbeeldbadkamer geplaatst; de afgebeelde badkamer en omgeving zijn ter illustratie.
          </Text>
          <PdfVoet links={voet} rechts="Sfeerimpressie" />
        </Page>
      )}

      {/* Bijlage: maattekening schuine zijden */}
      {attachmentUrl && (
        <Page size="A4" style={styles.page}>
          <PdfBijlageKop titel="Bijlage maattekening" sub={configName} />
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image
            src={attachmentUrl}
            style={{ width: 515, height: 690, objectFit: 'contain' }}
          />
          <PdfVoet links={voet} rechts="Bijlage maattekening" />
        </Page>
      )}

    </Document>
  )
}
