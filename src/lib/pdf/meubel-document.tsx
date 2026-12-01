import React from 'react'
import { meubelExtraPrijs } from '@/lib/meubel-opslag'
import { Document, Page, View, Text, Image, StyleSheet, Svg, Rect, Line, Ellipse, Polygon, Circle, G, Text as SvgText } from '@react-pdf/renderer'
import { basisStijl, FONT, INK, MUTED, PdfKop, PdfBlokken, PdfTitel, PdfMeta, PdfVoet, PdfBijlageKop, LOOOX_AFZENDER, LOOOX_VOET, LOOOX_BEDRIJFSGEGEVENS } from './stijl'
import { formatDate } from './helpers'
import { formatMm, formatPct, getLadeBreedtes, getMeubelOrderOpbouw, indelingLabel, indelingTekst, kleurLabel, meubelAfmeting, meubelOptiesTekst, waskomTekst, SOLID_KLEUR_LABEL } from '@/lib/meubel-config'
import type { OpgeslagenMeubel } from '@/lib/meubel-opslag'
import { gatenTabel, spiegelGlans, tekenGaten, tekenIndeling, tekenKast, tekenKommenIndicatief } from '@/lib/meubel-tekening'

// PDF voor een Tailor-Made meubel, in dezelfde opmaak als de spiegeldocumenten.
//   offerte: voor de klant van de dealer, met de brutoprijs (netto × factor)
//   order:   orderbevestiging voor dealer en LoooX, met de nettoprijs
// Een meubel op aanvraag heeft in beide varianten geen prijs.

// Kleuren en opmaak komen uit de gedeelde huisstijl (stijl.tsx)
const GRAY = MUTED
const DARK = INK

const styles = StyleSheet.create({
  ...basisStijl,
  // Compacter dan de spiegeldocumenten: tekening, specificatie en prijs moeten op één pagina passen
  section: { marginBottom: 10 },
  tableRow: { ...basisStijl.tableRow, paddingVertical: 4.5 },
  tableRowLast: { ...basisStijl.tableRowLast, paddingVertical: 4.5 },
  noticeText: { fontSize: 7.5, color: GRAY, lineHeight: 1.5 },
  caption: { fontSize: 7.5, color: GRAY, marginTop: 4, textAlign: 'center' },
})

const STATUS_NL: Record<string, string> = {
  pending: 'In behandeling',
  confirmed: 'Bevestigd',
  shipped: 'Verzonden',
  delivered: 'Geleverd',
  cancelled: 'Geannuleerd',
}

// Afleveradres uit de bestelmodal: vijf velden met tabs ertussen (zelfde als bij spiegels)
function formatAddress(str: string): string {
  const parts = str.split('\t')
  if (parts.length !== 5) return str
  const [straat, huisnummer, woonplaats, provincie, land] = parts
  const landLabel = land === 'BE' ? 'België' : land === 'NL' ? 'Nederland' : land
  return [[straat, huisnummer].filter(Boolean).join(' '), woonplaats, provincie, landLabel].filter(Boolean).join(', ')
}

/** Bedrag met altijd twee decimalen: meubelprijzen hebben centen. */
function euro(bedrag: number): string {
  return `€ ${new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(bedrag)}`
}

// Vooraanzicht op schaal met maatlijnen, als lijntekening (zonder houtkleur)
function PdfMeubelTekening({ meubel }: { meubel: OpgeslagenMeubel }) {
  const W = 420
  const PAD_X = 40
  const PAD_TOP = 22
  const PAD_BOTTOM = 28
  const MAX_H = 72
  const ruimteB = W - PAD_X * 2 - 30
  const { model, lengte } = meubel
  // Bij een kast staat in `lades` het aantal deuren: daar zijn geen ladevakken
  const breedtes = model.kast ? [] : getLadeBreedtes(meubel.ladeBreedtes, meubel.ladeRuimte, meubel.lades)
  const kast = tekenKast(model, meubel.lades)
  // Plank: de diepte bepaalt de schaal, zodat een vierkante nisplank niet te groot wordt
  const schaal = model.plank ? Math.min(ruimteB / lengte, 110 / model.diepte) : Math.min(ruimteB / lengte, (kast ? 150 : MAX_H) / model.hoogte)
  const w = lengte * schaal
  const h = model.hoogte * schaal
  // Solid Surface: bovenaanzicht van het blad boven het vooraanzicht
  const ctx = meubel.gatenContext
  const getekend = meubel.tekenwijze === 'module'
  const heeftBlad = !!ctx || model.categorie === 'solid-surface' || !!model.plank
  // Zelf getekend: de gaten op hun plaats, genummerd zoals in de tabel. Eigen tekening: waskommen als aanduiding.
  const bladGaten = !ctx ? [] : getekend ? tekenGaten(meubel.gaten, ctx) : tekenKommenIndicatief(ctx)
  const bladD = heeftBlad ? model.diepte * schaal : 0
  const yBlad = PAD_TOP
  const x = (W - 30 - w) / 2
  const y = PAD_TOP + (heeftBlad ? bladD + 22 : 0)
  const zonderVakken = breedtes.length === 0
  const H = y + h + (zonderVakken ? (kast ? 20 : 8) : PAD_BOTTOM)
  const yMaat = heeftBlad ? yBlad : y
  // Zelfde indeling als de tekening op het scherm
  const { vakken, links, rechts, boven, onder, scheidingen } = tekenIndeling({
    model, breedtes, x, y, w, h, schaal,
    regaal: meubel.regaalBreedte > 0 ? { breedte: meubel.regaalBreedte, zijde: meubel.regaalZijde } : null,
  })
  const heeftRand = (model.rand ?? 0) > 0
  const rijH = (onder - boven) / model.rijen
  const lijn = { stroke: '#26282B', strokeWidth: 1 }
  const maat = { stroke: GRAY, strokeWidth: 0.6 }
  const tekst = { fontSize: 8, fill: DARK, fontFamily: FONT }

  return (
    <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      {/* Bovenaanzicht: Solid Surface blad met de waskommen (plaats indicatief) */}
      {heeftBlad && <Rect x={x} y={yBlad} width={w} height={bladD} fill={model.plank ? '#F6F4EF' : '#FBFAF7'} stroke="#26282B" strokeWidth={1.2} />}
      {heeftBlad && ctx && !ctx.blad.los && ctx.blad.vakken.flatMap((v) => [v.x0, v.x1]).filter((gx, i, alle) => gx > 0.5 && gx < lengte - 0.5 && alle.indexOf(gx) === i).map((gx, i) => (
        <Line key={`bv${i}`} x1={x + gx * schaal} y1={yBlad} x2={x + gx * schaal} y2={yBlad + bladD} stroke={GRAY} strokeWidth={0.4} strokeDasharray="2 2" />
      ))}
      {heeftBlad && bladGaten.map((g) => {
        const cx = x + g.x * schaal, cy = yBlad + g.y * schaal
        if (g.soort === 'kom') {
          const b = (g.b ?? 0) * schaal, h = (g.h ?? 0) * schaal
          return (
            <G key={`g${g.nr}`}>
              {g.ovaal
                ? <Ellipse cx={cx} cy={cy} rx={b / 2} ry={h / 2} fill="#EDEAE3" stroke="#26282B" strokeWidth={0.7} />
                : <Rect x={cx - b / 2} y={cy - h / 2} width={b} height={h} rx={(g.radius ?? 0) * schaal} ry={(g.radius ?? 0) * schaal} fill="#EDEAE3" stroke="#26282B" strokeWidth={0.7} />}
              <Circle cx={cx} cy={cy} r={((g.afvoer ?? 0) / 2) * schaal} fill="#ffffff" stroke="#26282B" strokeWidth={0.5} />
              {getekend && <SvgText x={cx - b / 2 + 3} y={cy - h / 2 + 8} style={{ ...tekst, fontSize: 6.5, fontFamily: FONT, fontWeight: 600 }}>{String(g.nr)}</SvgText>}
            </G>
          )
        }
        const r = Math.max(1.2, (g.d / 2) * schaal)
        return (
          <G key={`g${g.nr}`}>
            <Circle cx={cx} cy={cy} r={r} fill="#ffffff" stroke="#26282B" strokeWidth={0.7} />
            <Line x1={cx - r - 2} y1={cy} x2={cx + r + 2} y2={cy} stroke="#26282B" strokeWidth={0.4} />
            <Line x1={cx} y1={cy - r - 2} x2={cx} y2={cy + r + 2} stroke="#26282B" strokeWidth={0.4} />
            <SvgText x={cx + r + 3} y={cy - r - 1} style={{ ...tekst, fontSize: 6.5, fontFamily: FONT, fontWeight: 600 }}>{String(g.nr)}</SvgText>
          </G>
        )
      })}
      {heeftBlad && (
        <>
          <Line x1={x + w + 11} y1={yBlad} x2={x + w + 11} y2={yBlad + bladD} {...maat} />
          <Line x1={x + w + 5} y1={yBlad} x2={x + w + 15} y2={yBlad} {...maat} />
          <Line x1={x + w + 5} y1={yBlad + bladD} x2={x + w + 15} y2={yBlad + bladD} {...maat} />
          <SvgText x={x + w + 17} y={yBlad + bladD / 2 + 3} style={{ ...tekst, fontFamily: FONT, fontWeight: 600 }}>{String(model.diepte)}</SvgText>
          <SvgText x={x} y={yBlad + bladD + 9} style={{ ...tekst, fontSize: 6.5, fill: GRAY }}>{`Bovenaanzicht${!getekend && bladGaten.length > 0 ? ', plaats waskom indicatief' : getekend && bladGaten.length > 0 ? ', nummers zie tabel Uitsparingen' : ''}`}</SvgText>
        </>
      )}
      <Rect x={x} y={y} width={w} height={h} fill={model.geenHout ? '#FBFAF7' : '#F6F4EF'} stroke="#26282B" strokeWidth={1.2} />
      {kast?.spiegel && <Rect x={x + 3} y={y + 3} width={Math.max(0, w - 6)} height={Math.max(0, h - 6)} fill="#DDE5E8" />}
      {kast?.spiegel && spiegelGlans(x + 3, y + 3, Math.max(0, w - 6), Math.max(0, h - 6), kast.verticaal).map((g, i) => (
        <Polygon key={`sg${i}`} points={g.punten} fill="#ffffff" fillOpacity={g.dekking} />
      ))}
      {kast?.open && <Rect x={x + 3} y={y + 3} width={Math.max(0, w - 6)} height={Math.max(0, h - 6)} fill="#D9D5CC" stroke="#26282B" strokeWidth={0.5} />}
      {kast?.horizontaal.map((f, i) => <Line key={`kh${i}`} x1={x + (kast.open ? 3 : 0)} y1={y + h * f} x2={x + w - (kast.open ? 3 : 0)} y2={y + h * f} stroke="#26282B" strokeWidth={kast.open ? 1.6 : 1} />)}
      {kast?.verticaal.map((f, i) => <Line key={`kv${i}`} x1={x + w * f} y1={y + 3} x2={x + w * f} y2={y + h - 3} {...lijn} />)}
      {kast && <SvgText x={x + w / 2} y={y + h + 14} textAnchor="middle" style={{ ...tekst, fill: GRAY }}>{`Diepte ${model.diepte} mm`}</SvgText>}
      {vakken.filter((v) => v.soort === 'regaal').map((v, i) => (
        <React.Fragment key={`g${i}`}>
          <Rect x={v.x0} y={boven} width={v.x1 - v.x0} height={onder - boven} fill="#D9D5CC" />
          <Rect x={v.x0 + 3} y={boven + 3} width={Math.max(0, v.x1 - v.x0 - 6)} height={Math.max(0, onder - boven - 6)} fill="none" stroke="#26282B" strokeWidth={0.5} />
        </React.Fragment>
      ))}
      {scheidingen.map((gx, i) => <Line key={`k${i}`} x1={gx} y1={boven} x2={gx} y2={onder} {...lijn} />)}
      {vakken.filter((v) => v.soort === 'lade').flatMap((v, vi) => Array.from({ length: model.rijen - 1 }, (_, i) => (
        <Line key={`r${vi}-${i}`} x1={v.x0} y1={boven + rijH * (i + 1)} x2={v.x1} y2={boven + rijH * (i + 1)} {...lijn} />
      )))}
      {model.randBoven && heeftRand && <Line x1={links} y1={boven} x2={rechts} y2={boven} {...lijn} />}
      {model.randOnder && heeftRand && <Line x1={links} y1={onder} x2={rechts} y2={onder} {...lijn} />}

      {/* Lengte */}
      <Line x1={x} y1={yMaat - 12} x2={x + w} y2={yMaat - 12} {...maat} />
      <Line x1={x} y1={yMaat - 16} x2={x} y2={yMaat - 5} {...maat} />
      <Line x1={x + w} y1={yMaat - 16} x2={x + w} y2={yMaat - 5} {...maat} />
      <SvgText x={x + w / 2} y={yMaat - 16} textAnchor="middle" style={{ ...tekst, fontFamily: FONT, fontWeight: 600 }}>{String(lengte)}</SvgText>

      {/* Hoogte */}
      <Line x1={x + w + 11} y1={y} x2={x + w + 11} y2={y + h} {...maat} />
      <Line x1={x + w + 5} y1={y} x2={x + w + 15} y2={y} {...maat} />
      <Line x1={x + w + 5} y1={y + h} x2={x + w + 15} y2={y + h} {...maat} />
      <SvgText x={x + w + 17} y={y + h / 2 + 3} style={{ ...tekst, fontFamily: FONT, fontWeight: 600 }}>{String(model.hoogte)}</SvgText>

      {/* Per vak */}
      {!zonderVakken && <Line x1={links} y1={y + h + 11} x2={rechts} y2={y + h + 11} {...maat} />}
      {!zonderVakken && [links, ...vakken.map((v) => v.x1)].map((gx, i) => <Line key={`m${i}`} x1={gx} y1={y + h + 5} x2={gx} y2={y + h + 15} {...maat} />)}
      {vakken.filter((v) => v.x1 - v.x0 > 22).map((v, i) => (
        <SvgText key={`t${i}`} x={(v.x0 + v.x1) / 2} y={y + h + 24} textAnchor="middle" style={{ ...tekst, fill: GRAY }}>{formatMm(v.breedte)}</SvgText>
      ))}
    </Svg>
  )
}

export type MeubelDocumentProps = {
  variant: 'offerte' | 'order'
  projectName: string | null
  /** Offerte: datum van de configuratie. Order: besteldatum. */
  date: string
  articleNumber?: string | null
  orderNumber?: string
  status?: string
  dealer: {
    name: string | null
    company: string | null
    email: string
    phone?: string | null
    address?: string | null
    shippingAddress?: string | null
  }
  meubel: OpgeslagenMeubel
  /** Per stuk in euro: bruto bij de offerte, netto bij de order */
  unitPrice: number
  quantity: number
  notes?: string | null
  /** Maattekening voor de uitsparingen, al omgezet voor de PDF (data-URL) */
  attachmentUrl?: string | null
}

export default function MeubelDocument({
  variant, projectName, date, articleNumber, orderNumber, status, dealer, meubel, unitPrice, quantity, notes, attachmentUrl,
}: MeubelDocumentProps) {
  const isOrder = variant === 'order'
  const { model } = meubel
  const opAanvraag = meubel.opAanvraag
  const docTitle = !isOrder ? 'Offerte' : opAanvraag ? 'Offerteaanvraag' : 'Orderbevestiging'
  const today = formatDate(new Date().toISOString())
  const subtotaal = Math.round(unitPrice * quantity * 100) / 100
  const btw = Math.round(subtotaal * 21) / 100
  const inclBtw = Math.round((subtotaal + btw) * 100) / 100
  // Order: bruto, korting en netto, net als bij spiegels. Bruto volgt uit de factor van de offerte.
  const opbouw = getMeubelOrderOpbouw(Math.round(unitPrice * 100), meubel.factor, meubelExtraPrijs(meubel))
  const footerLinks = isOrder ? LOOOX_VOET : [dealer.company ?? dealer.name, dealer.email].filter(Boolean).join('  ·  ')
  const footerRechts = isOrder ? `${docTitle} ${orderNumber ?? ''}`.trim() : `Offerte ${projectName ?? ''}`.trim()

  const uitsparingen = meubel.tekenwijze === 'module' && meubel.gatenContext ? gatenTabel(meubel.gaten, meubel.gatenContext) : []

  const specs: [string, string][] = [
    ['Model', model.naam],
    ['Afmeting', meubelAfmeting(model, meubel.lengte)],
    [indelingLabel(model), indelingTekst(model, meubel.lades, meubel.ladeBreedtes, meubel.ladeRuimte, meubel)],
    ...(meubel.waskomVorm ? [['Waskom', waskomTekst(meubel)] as [string, string]] : []),
    ...(meubel.regaalBreedte > 0 ? [['Regaalkast', `${meubel.regaalBreedte} mm breed, ${meubel.regaalZijde}`] as [string, string]] : []),
    ...(model.rand ? [['Rand', `${model.rand} mm ${model.randOnder ? 'rondom' : model.randBoven ? 'links, rechts en boven' : 'links en rechts'}`] as [string, string]] : []),
    // Een los artikel (waskom, accessoire) heeft geen houtkleur
    ...(model.artikel ? [] : [[kleurLabel(model), meubel.houtkleurNaam || 'Geen'] as [string, string]]),
    ...(meubel.solidKleurNaam ? [[SOLID_KLEUR_LABEL, meubel.solidKleurNaam] as [string, string]] : []),
    ['Opties', meubelOptiesTekst(meubel)],
    ...(opAanvraag ? [['Bijzonderheid', 'Groter dan de standaardmaten, op aanvraag'] as [string, string]] : []),
  ]

  return (
    <Document
      title={isOrder ? `${docTitle} ${orderNumber ?? ''}` : `Offerte — ${projectName ?? 'Meubel'}`}
      author={isOrder ? 'LoooX' : (dealer.company ?? dealer.name ?? 'LoooX dealer')}
      creator="LoooX Configurator"
    >
      <Page size="A4" style={styles.page}>
        {isOrder ? (
          <>
            <PdfKop afzender={LOOOX_AFZENDER} />
            <PdfBlokken blokken={[
              { kop: 'Dealer', regels: [dealer.company ?? dealer.name ?? '—', dealer.company ? dealer.name : null, dealer.address ? formatAddress(dealer.address) : null, dealer.email, dealer.phone] },
              dealer.shippingAddress ? { kop: 'Afleveradres', regels: [formatAddress(dealer.shippingAddress)] } : null,
            ]} />
            <PdfTitel titel={docTitle} naam={projectName} />
            <PdfMeta items={[
              [opAanvraag ? 'Offertenummer' : 'Ordernummer', orderNumber ?? '—'],
              ['Datum', formatDate(date)],
              status ? ['Status', STATUS_NL[status] ?? status] : null,
              articleNumber ? ['Artikelnummer', articleNumber] : null,
              ['Aantal', `${quantity}×`],
              ['Uw referentie', meubel.reference || '—'],
            ]} />
          </>
        ) : (
          <>
            <PdfKop afzender={[
              dealer.company ?? dealer.name ?? 'Uw leverancier',
              dealer.address ? formatAddress(dealer.address) : null,
              [dealer.phone, dealer.email].filter(Boolean).join(' · '),
            ]} />
            <PdfTitel titel="Offerte" naam={projectName} />
            <PdfMeta items={[
              articleNumber ? ['Artikelnummer', articleNumber] : null,
              ['Datum', today],
              ['Geconfigureerd op', formatDate(date)],
              meubel.reference ? ['Referentie', meubel.reference] : null,
              ['Aantal', `${quantity}×`],
            ]} />
          </>
        )}

        {/* Tekening */}
        <View style={[styles.section, { alignItems: 'center' }]} wrap={false}>
          {!meubel.model.artikel && <PdfMeubelTekening meubel={meubel} />}
          {!meubel.model.artikel && <Text style={styles.caption}>{meubel.gatenContext || meubel.model.categorie === 'solid-surface' || meubel.model.plank ? 'Bovenaanzicht en vooraanzicht, maten in mm' : 'Vooraanzicht, maten in mm'}</Text>}
        </View>

        {/* Specificatie */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>{meubel.model.artikel ? 'Specificatie' : 'Specificatie meubel'}</Text>
          <View style={styles.table}>
            {specs.map(([label, value], i) => (
              <View key={label} style={i === specs.length - 1 ? styles.tableRowLast : styles.tableRow}>
                <Text style={styles.tableLabel}>{label}</Text>
                <Text style={styles.tableValue}>{value}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Uitsparingen uit de tekenmodule: plaats naar het hart, voor de werkplaats */}
        {uitsparingen.length > 0 && (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>Uitsparingen (maten naar het hart)</Text>
            <View style={styles.table}>
              <View style={styles.tableRow}>
                {['Nr', 'Soort', 'X vanaf links', 'Y vanaf achterkant', 'Maat'].map((kop, k) => (
                  <Text key={kop} style={{ ...(k === 0 ? { width: 28 } : k === 1 ? { flex: 2 } : { flex: 1 }), color: GRAY, fontSize: 7.5 }}>{kop}</Text>
                ))}
              </View>
              {uitsparingen.map((u, i) => (
                <View key={u.nr} style={i === uitsparingen.length - 1 ? styles.tableRowLast : styles.tableRow}>
                  <Text style={{ width: 28, fontSize: 8.5, fontFamily: FONT, fontWeight: 600 }}>{String(u.nr)}</Text>
                  <Text style={{ flex: 2, fontSize: 8.5 }}>{u.soort}</Text>
                  <Text style={{ flex: 1, fontSize: 8.5 }}>{u.x} mm</Text>
                  <Text style={{ flex: 1, fontSize: 8.5 }}>{u.y} mm</Text>
                  <Text style={{ flex: 1, fontSize: 8.5 }}>{u.maat} mm</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Prijs */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>{!isOrder ? 'Prijsoverzicht' : opAanvraag ? 'Prijs' : 'Prijsoverzicht (excl. BTW)'}</Text>
          <View style={styles.pricingBox}>
            {opAanvraag ? (
              <>
                <Prijs label="Prijs" value="Op aanvraag" />
                <Prijs label="Aantal" value={`${quantity}×`} />
              </>
            ) : isOrder ? (
              <>
                <Prijs label="Bruto ex. BTW" value={euro(opbouw.brutoCents / 100)} grijs />
                <Prijs label={`Dealer korting (${formatPct(opbouw.kortingPct)})`} value={`-${euro(opbouw.kortingCents / 100)}`} grijs />
                <Prijs label="Netto ex. BTW" value={euro(unitPrice)} />
                <Prijs label="Aantal" value={`${quantity}×`} />
                <View style={styles.pricingDivider} />
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Totaal</Text>
                  <Text style={styles.totalValue}>{euro(subtotaal)}</Text>
                </View>
                <Text style={{ fontSize: 7.5, color: GRAY, marginTop: 4, textAlign: 'right' }}>Alle prijzen excl. BTW</Text>
              </>
            ) : (
              <>
                <Prijs label="Prijs per stuk (excl. btw)" value={euro(unitPrice)} />
                <Prijs label="Aantal" value={`${quantity}×`} />
                <Prijs label="Subtotaal excl. btw" value={euro(subtotaal)} />
                <Prijs label="BTW 21%" value={euro(btw)} />
                <View style={styles.pricingDivider} />
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Totaal incl. btw</Text>
                  <Text style={styles.totalValue}>{euro(inclBtw)}</Text>
                </View>
              </>
            )}
          </View>
        </View>

        {/* Opmerking uit de configuratie, en bij een order de opmerking bij het bestellen */}
        {meubel.description && (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>Bijzonderheden</Text>
            <View style={styles.notesBox}>
              <Text style={styles.notesText}>{meubel.description}</Text>
            </View>
          </View>
        )}
        {isOrder && notes && (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>Opmerking bij de bestelling</Text>
            <View style={styles.notesBox}>
              <Text style={styles.notesText}>{notes}</Text>
            </View>
          </View>
        )}

        {!isOrder && (
          <Text style={styles.noticeText}>
            {opAanvraag
              ? 'Dit meubel is groter dan de standaardmaten en wordt op aanvraag gemaakt. De prijs volgt na beoordeling van de aanvraag. De levertijd van maatwerkmeubels is 8 tot 12 weken.'
              : 'Deze offerte is 30 dagen geldig. Prijzen zijn excl. btw, tenzij anders vermeld. Het totaalbedrag is inclusief 21% btw. Onder voorbehoud van beschikbaarheid. De levertijd van maatwerkmeubels is 8 tot 12 weken.'}
          </Text>
        )}

        <PdfVoet links={footerLinks} gegevens={isOrder ? LOOOX_BEDRIJFSGEGEVENS : undefined} rechts={footerRechts} />
      </Page>

      {/* Bijlage: maattekening voor de uitsparingen */}
      {attachmentUrl && (
        <Page size="A4" style={styles.page}>
          <PdfBijlageKop titel="Bijlage maattekening uitsparingen" sub={projectName} />
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={attachmentUrl} style={{ width: 515, height: 690, objectFit: 'contain' }} />
          <PdfVoet links={footerLinks} gegevens={isOrder ? LOOOX_BEDRIJFSGEGEVENS : undefined} rechts={`${footerRechts}  ·  Bijlage`} />
        </Page>
      )}
    </Document>
  )
}

function Prijs({ label, value, grijs = false }: { label: string; value: string; grijs?: boolean }) {
  return (
    <View style={styles.pricingRow}>
      <Text style={styles.pricingLabel}>{label}</Text>
      <Text style={grijs ? [styles.pricingValue, { color: GRAY }] : styles.pricingValue}>{value}</Text>
    </View>
  )
}
