'use client'

import {
  isPrijsOpAanvraag,
  ShapeSlug,
  GlasKleur,
  LightType,
  SHAPES,
  ORGANIC_SIZES,
  GLAS_KLEUREN,
  POSITION_LABELS,
  LIGHT_TYPE_LABELS,
  CONTROLS_FOR_TYPE,
  EXTRA_OPTIONS,
  KRAANGAT_OPTIE_ID,
  formatKraangat,
  calcTotalPrice,
  DIRECT_LIGHT_POSITIONS,
  INDIRECT_LIGHT_POSITIONS,
} from '@/lib/configurator-config'
import { LightConfig } from './step-verlichting'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { Loader2, X } from 'lucide-react'
import { MMS, addEuro, calcMmsBruto, clampMmsQuantity, formatEuro, getMmsUnitPrice, isMmsAllowed } from '@/lib/mms'
import { VisualisationButton, type VisualisationConfig } from '@/components/visualisation-modal'

interface StepSamenvattingProps {
  shape: ShapeSlug
  width: number
  height: number
  diameter: number | null
  organicSizeKey: string | null
  glasKleur: GlasKleur
  solMeubelHoogte?: number
  solOnderkant?: number
  lunaMeubelHoogte?: number
  lunaOnderkant?: number
  lunaAfstand?: number
  lunaMuurZijde?: 'links' | 'rechts'
  directLight: LightConfig
  indirectLight: LightConfig
  selectedOptions: string[]
  optionSubChoices: Record<string, string>
  projectName: string
  reference: string
  quantity: number
  mmsQuantity: number
  saving: boolean
  schunineZijdenFile: File | null
  opAanvraagFile: File | null
  existingAttachmentUrl?: string | null
  isInternational?: boolean
  korting?: number
  onProjectNameChange: (v: string) => void
  onReferenceChange: (v: string) => void
  /** Regel van een project: naam en referentie volgen het project en zijn hier niet te wijzigen */
  projectVast?: boolean
  onQuantityChange: (n: number) => void
  onMmsQuantityChange: (n: number) => void
  onSchunineZijdenFileChange: (f: File | null) => void
  onOpAanvraagFileChange: (f: File | null) => void
  onGoToStep: (step: number) => void
  onSave: (asConcept: boolean) => void
  /** Opslaan als eerste regel van een nieuw project; ontbreekt bij een regel van een project en bij bewerken */
  onSaveProject?: () => void
  isEditing?: boolean
  onOrder: (params: {
    quantity: number
    notes: string
    discount: { id: string; type: 'pct' | 'fixed'; value: number; useType: 'single' | 'per_user' } | null
  }) => void
  canOrder?: boolean
}

// Zelfde grenzen als quantitySchema in lib/validation.ts
const MIN_AANTAL = 1
const MAX_AANTAL = 9999

function Row({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 border-b border-lx-divider last:border-0">
      <span className="text-[12.5px] text-lx-text-secondary font-medium flex-shrink-0 w-32">{label}</span>
      <span className="text-[13px] text-lx-text-primary font-medium flex-1">{value || '—'}</span>
      <button onClick={onEdit} className="text-[12px] text-lx-cta font-semibold hover:underline flex-shrink-0">
        Wijzigen
      </button>
    </div>
  )
}

function getControlName(type: LightType | null, controlId: string | null): string {
  if (!type || !controlId) return ''
  const controls = CONTROLS_FOR_TYPE[type]
  return controls.find((c) => c.id === controlId)?.name ?? controlId
}

function getLightSummary(config: LightConfig): string {
  if (config.position === 'geen' || !config.position) return 'Geen'
  const pos = POSITION_LABELS[config.position] ?? config.position
  const type = config.type ? LIGHT_TYPE_LABELS[config.type] : ''
  const ctrl = config.type ? getControlName(config.type, config.control) : ''
  return [pos, type, ctrl].filter(Boolean).join(' · ')
}

function getDimensionSummary(shape: ShapeSlug, width: number, height: number, diameter: number | null, organicSizeKey: string | null, solMeubelHoogte?: number, solOnderkant?: number, lunaMeubelHoogte?: number, lunaOnderkant?: number, lunaAfstand?: number, lunaMuurZijde?: 'links' | 'rechts'): string {
  if (shape === 'rond') return diameter ? `⌀ ${diameter} cm` : '—'
  if (shape === 'sol') return diameter ? `⌀ ${diameter} cm · meubel ${solMeubelHoogte ?? '?'} cm · uitsteek ${solOnderkant ?? '?'} cm` : '—'
  if (shape === 'luna') return diameter ? `⌀ ${diameter} cm · meubel ${lunaMeubelHoogte ?? '?'} cm · ${lunaMuurZijde ?? 'links'} ${lunaAfstand ?? '?'} cm · uitsteek ${lunaOnderkant ?? '?'} cm` : '—'
  if (shape === 'organic') {
    const size = ORGANIC_SIZES.find(s => s.key === organicSizeKey)
    return size?.label ?? '—'
  }
  return `${width} × ${height} cm`
}

export default function StepSamenvatting({
  shape, width, height, diameter, organicSizeKey, glasKleur,
  solMeubelHoogte, solOnderkant,
  lunaMeubelHoogte, lunaOnderkant, lunaAfstand, lunaMuurZijde,
  directLight, indirectLight, selectedOptions, optionSubChoices,
  projectName, reference, quantity, mmsQuantity,
  saving, schunineZijdenFile, opAanvraagFile, existingAttachmentUrl, isInternational = false, korting: _korting = 50, onProjectNameChange, onReferenceChange, projectVast = false, onSaveProject, isEditing = false,
  onQuantityChange, onMmsQuantityChange, onSchunineZijdenFileChange, onOpAanvraagFileChange,
  onGoToStep, onSave, onOrder: _onOrder, canOrder: _canOrder = true,
}: StepSamenvattingProps) {
  const hasSchunineZijden = selectedOptions.includes('schuine-zijden')
  const hasKraangat = selectedOptions.includes(KRAANGAT_OPTIE_ID)
  // Schuine zijden en kraangat delen één tekening (één bijlage per configuratie)
  const needsTekening = shape !== 'op-aanvraag' && (hasSchunineZijden || hasKraangat)
  const tekeningLabel = hasSchunineZijden && hasKraangat
    ? 'Maattekening schuine zijden en kraangat'
    : hasKraangat ? 'Tekening kraangat' : 'Maattekening schuine zijden'
  const tekeningUitleg = hasSchunineZijden && hasKraangat
    ? 'Upload één tekening met de gewenste hoeken en zijden én de positie van elk kraangat (PNG, JPG of PDF, max. 10 MB).'
    : hasKraangat
    ? 'Upload een tekening of schets met de positie van elk kraangat, gemeten vanaf de randen van de spiegel (PNG, JPG of PDF, max. 10 MB).'
    : 'Upload een tekening of schets met de gewenste hoeken en zijden (PNG, JPG of PDF, max. 10 MB).'
  const shapeName = SHAPES.find(s => s.slug === shape)?.name ?? shape
  const glasKleurNaam = GLAS_KLEUREN.find(g => g.id === glasKleur)?.name ?? glasKleur

  const basePrice = calcTotalPrice({
    shape, width, height, diameter, organicSizeKey, glasKleur,
    directPosition: directLight.position,
    directType: directLight.type,
    indirectPosition: indirectLight.position,
    indirectType: indirectLight.type,
    lightControl: directLight.control ?? indirectLight.control,
    selectedOptions,
    optionSubChoices,
  })
  const internationalSurcharge = isInternational ? Math.round(basePrice * 0.05) : 0
  const unitPrice = basePrice + internationalSurcharge

  // Mirror Maintenance Set: aparte regel naast de spiegels (eigen aantal, max. 10)
  const mmsToegestaan = isMmsAllowed(shape)
  const mmsAantal = mmsToegestaan ? clampMmsQuantity(mmsQuantity) : 0
  const mmsStuksprijs = getMmsUnitPrice(isInternational)
  const mmsBruto = calcMmsBruto(mmsAantal, mmsStuksprijs)
  // Vergrote productfoto van de set (klik op het plaatje)
  const [mmsFotoOpen, setMmsFotoOpen] = useState(false)
  useEffect(() => {
    if (!mmsFotoOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMmsFotoOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mmsFotoOpen])

  const selectedOptionNames = selectedOptions
    .map(id => id === KRAANGAT_OPTIE_ID ? formatKraangat(optionSubChoices) : EXTRA_OPTIONS.find(o => o.id === id)?.name)
    .filter(Boolean)
    .join(', ')


  // Badkamer-visualisatie: alleen voor de vormen die de engine ondersteunt
  const organicMaat = (organicSizeKey ?? '60x40').split('x').map(Number)
  const visualisationConfig: VisualisationConfig | null =
    (shape === 'rechthoek' || shape === 'rounded-rect' || shape === 'rond' || shape === 'organic' || shape === 'ovaal' || shape === 'arc')
      ? {
          shape,
          width: shape === 'rond' ? (diameter ?? 80) : shape === 'organic' ? (organicMaat[0] || 60) : width,
          height: shape === 'rond' ? (diameter ?? 80) : shape === 'organic' ? (organicMaat[1] || 40) : height,
          glasKleur,
          directPositions: directLight.position !== 'geen' && directLight.type ? [directLight.position] : [],
          indirectPositions: indirectLight.position !== 'geen' && indirectLight.type ? [indirectLight.position] : [],
          lichtKelvin: 3000,
          frameColor: selectedOptions.includes('frame-in-kleur')
            ? (optionSubChoices['frame-in-kleur'] as VisualisationConfig['frameColor']) ?? null
            : null,
          tipTouch: directLight.control === 'tip-touch' || indirectLight.control === 'tip-touch',
          clockPosition: selectedOptions.includes('digitale-klok')
            ? ((optionSubChoices['digitale-klok'] as VisualisationConfig['clockPosition']) ?? 'midden')
            : null,
        }
      : null

  return (
    <div className="space-y-6">
      {visualisationConfig && (
        <div className="flex justify-end">
          <VisualisationButton config={visualisationConfig} />
        </div>
      )}
      {/* Configuratie samenvatting */}
      <div className="bg-lx-panel-bg rounded-2xl p-4">
        <p className="text-[11px] font-bold uppercase tracking-widest text-lx-text-secondary mb-2">Configuratie</p>
        <Row label="Vorm" value={shapeName} onEdit={() => onGoToStep(0)} />
        <Row label="Afmeting" value={`${getDimensionSummary(shape, width, height, diameter, organicSizeKey, solMeubelHoogte, solOnderkant, lunaMeubelHoogte, lunaOnderkant, lunaAfstand, lunaMuurZijde)} · ${glasKleurNaam}`} onEdit={() => onGoToStep(1)} />
        {(DIRECT_LIGHT_POSITIONS[shape]?.length ?? 0) > 0 && <Row label="Directe verlichting" value={getLightSummary(directLight)} onEdit={() => onGoToStep(2)} />}
        {(INDIRECT_LIGHT_POSITIONS[shape]?.length ?? 0) > 0 && <Row label="Indirecte verlichting" value={getLightSummary(indirectLight)} onEdit={() => onGoToStep(2)} />}
        <Row label="Extra opties" value={selectedOptionNames || 'Geen'} onEdit={() => onGoToStep(3)} />
      </div>

      {/* Mirror Maintenance Set: optioneel accessoire, eigen aantal */}
      {mmsToegestaan && (
        <div className={`rounded-2xl border-2 p-4 transition-colors ${mmsAantal > 0 ? 'border-lx-cta bg-lx-panel-bg/50' : 'border-black/10 bg-white'}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0 flex-1 basis-[260px]">
              <button
                type="button"
                onClick={() => setMmsFotoOpen(true)}
                aria-label={`Bekijk een grotere foto van de ${MMS.name}`}
                title="Klik voor een grotere foto"
                className="w-[52px] h-[70px] rounded-xl bg-white border border-black/6 overflow-hidden flex-shrink-0 cursor-zoom-in hover:border-lx-cta/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lx-cta/40 transition-colors"
              >
                <Image
                  src={MMS.image}
                  alt={`${MMS.name}: spuitbus glasreiniger met oranje microvezeldoek`}
                  width={331}
                  height={448}
                  className="w-full h-full object-contain"
                />
              </button>
              <div className="min-w-0">
                <p className={`text-[13.5px] font-semibold ${mmsAantal > 0 ? 'text-lx-cta' : 'text-lx-text-primary'}`}>{MMS.name}</p>
                <p className="text-[11.5px] text-lx-text-secondary mt-0.5 leading-snug">
                  {MMS.description} {formatEuro(mmsStuksprijs)} per stuk, bruto ex. BTW.
                </p>
              </div>
            </div>
            {mmsAantal === 0 ? (
              <button
                type="button"
                onClick={() => onMmsQuantityChange(1)}
                className="px-4 h-10 rounded-xl border border-lx-cta text-lx-cta text-[13px] font-semibold hover:bg-lx-icon-bg transition-colors flex-shrink-0"
              >
                Toevoegen
              </button>
            ) : (
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  aria-label="Aantal sets verlagen"
                  onClick={() => onMmsQuantityChange(Math.max(1, mmsAantal - 1))}
                  disabled={mmsAantal <= 1}
                  className="w-10 h-10 rounded-xl bg-white border border-black/8 hover:bg-lx-border transition-colors flex items-center justify-center text-lg font-light disabled:opacity-40 disabled:cursor-not-allowed"
                >−</button>
                <span id="mms-aantal" aria-live="polite" className="w-10 h-10 rounded-xl border border-black/12 bg-white flex items-center justify-center text-[14px] font-semibold text-lx-text-primary">
                  {mmsAantal}
                </span>
                <button
                  type="button"
                  aria-label="Aantal sets verhogen"
                  onClick={() => onMmsQuantityChange(Math.min(MMS.max, mmsAantal + 1))}
                  disabled={mmsAantal >= MMS.max}
                  className="w-10 h-10 rounded-xl bg-white border border-black/8 hover:bg-lx-border transition-colors flex items-center justify-center text-lg font-light disabled:opacity-40 disabled:cursor-not-allowed"
                >+</button>
                <button
                  type="button"
                  onClick={() => onMmsQuantityChange(0)}
                  className="ml-1 text-[12px] font-semibold text-lx-text-secondary hover:text-red-400 transition-colors"
                >
                  Verwijderen
                </button>
              </div>
            )}
          </div>
          {mmsAantal > 0 && (
            <p className="text-[11px] text-lx-text-secondary mt-2">
              Maximaal {MMS.max} per configuratie. Het aantal staat los van het aantal spiegels.
            </p>
          )}
        </div>
      )}

      {/* Vergrote productfoto van de set */}
      {mmsFotoOpen && createPortal(
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          onClick={() => setMmsFotoOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={MMS.name}
            className="relative bg-white rounded-2xl shadow-xl overflow-hidden max-w-[min(92vw,520px)]"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMmsFotoOpen(false)}
              aria-label="Sluiten"
              autoFocus
              className="absolute top-3 right-3 w-8 h-8 rounded-lg bg-white/90 flex items-center justify-center text-lx-text-secondary hover:bg-lx-panel-bg transition-colors"
            >
              <X size={17} />
            </button>
            <Image
              src={MMS.imageLarge}
              alt={`${MMS.name}: spuitbus glasreiniger met oranje microvezeldoek`}
              width={968}
              height={1320}
              className="block w-auto h-auto max-h-[78vh] max-w-full"
            />
            <div className="px-5 py-3.5 border-t border-lx-divider">
              <p className="text-[13.5px] font-semibold text-lx-text-primary">{MMS.name}</p>
              <p className="text-[12px] text-lx-text-secondary mt-0.5">{MMS.description}</p>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* Prijs */}
      <div className="bg-lx-panel-bg rounded-xl px-4 py-3 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[12.5px] text-lx-text-secondary">Eenheidsprijs Bruto ex. BTW</span>
          {isPrijsOpAanvraag(shape)
            ? <span className="text-[17px] font-bold text-lx-cta">Op offerte</span>
            : <span className="text-[17px] font-bold text-lx-cta">€{unitPrice.toLocaleString('nl-NL')}</span>
          }
        </div>
        {!isPrijsOpAanvraag(shape) && quantity > 1 && (
          <div className="flex items-center justify-between pt-1.5 border-t border-lx-divider">
            <span className="text-[12.5px] text-lx-text-secondary">Totaal {quantity}× Bruto ex. BTW</span>
            <span className="text-[14px] font-bold text-lx-text-primary">€{(unitPrice * quantity).toLocaleString('nl-NL')}</span>
          </div>
        )}
        {mmsAantal > 0 && (
          <>
            <div className="flex items-center justify-between pt-1.5 border-t border-lx-divider">
              <span className="text-[12.5px] text-lx-text-secondary">{MMS.name} {mmsAantal}×</span>
              <span className="text-[13px] font-medium text-lx-text-primary">{formatEuro(mmsBruto)}</span>
            </div>
            <div className="flex items-center justify-between pt-1.5 border-t border-lx-divider">
              <span className="text-[12.5px] text-lx-text-secondary">Totaal Bruto ex. BTW</span>
              <span className="text-[14px] font-bold text-lx-text-primary">{formatEuro(addEuro(unitPrice * quantity, mmsBruto))}</span>
            </div>
          </>
        )}
      </div>

      {/* Project details */}
      <div className="space-y-3">
        <p className="text-[11px] font-bold uppercase tracking-widest text-lx-text-secondary">Projectgegevens</p>
        {projectVast && (
          <p className="text-[12px] text-lx-text-secondary bg-lx-panel-bg rounded-xl px-3.5 py-2.5">{isEditing ? 'Deze spiegel hoort bij' : 'Deze spiegel wordt toegevoegd aan'} project <span className="font-semibold text-lx-text-primary">{projectName}</span>. Naam en referentie wijzig je op de projectpagina.</p>
        )}

        <div>
          <label className="text-[12px] font-semibold text-lx-text-secondary mb-1.5 block">
            Projectnaam <span className="text-red-400">*</span>
          </label>
          <input
            type="text"
            value={projectName}
            onChange={(e) => onProjectNameChange(e.target.value)}
            disabled={projectVast}
            placeholder="Bijv. Badkamer renovatie De Vries"
            className="w-full h-10 rounded-xl border border-black/12 px-3.5 text-[13.5px] text-lx-text-primary placeholder-lx-placeholder outline-none focus:border-lx-cta bg-white transition-colors disabled:bg-lx-panel-bg disabled:text-lx-text-secondary disabled:cursor-not-allowed"
          />
        </div>

        <div>
          <label className="text-[12px] font-semibold text-lx-text-secondary mb-1.5 block">Order referentie</label>
          <input
            type="text"
            value={reference}
            onChange={(e) => onReferenceChange(e.target.value)}
            disabled={projectVast}
            placeholder={projectVast ? '' : 'Bijv. PO-2026-0042'}
            className="w-full h-10 rounded-xl border border-black/12 px-3.5 text-[13.5px] text-lx-text-primary placeholder-lx-placeholder outline-none focus:border-lx-cta bg-white transition-colors disabled:bg-lx-panel-bg disabled:text-lx-text-secondary disabled:cursor-not-allowed"
          />
        </div>

        <div>
          <label htmlFor="offerte-aantal" className="text-[12px] font-semibold text-lx-text-secondary mb-1.5 block">Aantal</label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Aantal verlagen"
              onClick={() => onQuantityChange(Math.max(MIN_AANTAL, quantity - 1))}
              disabled={quantity <= MIN_AANTAL}
              className="w-11 h-11 rounded-xl bg-lx-panel-bg border border-black/8 hover:bg-lx-border transition-colors flex items-center justify-center text-lg font-light disabled:opacity-40 disabled:cursor-not-allowed"
            >−</button>
            <input
              id="offerte-aantal"
              type="number"
              inputMode="numeric"
              min={MIN_AANTAL}
              max={MAX_AANTAL}
              step={1}
              value={quantity}
              onChange={(e) => onQuantityChange(Math.min(MAX_AANTAL, Math.max(MIN_AANTAL, parseInt(e.target.value) || MIN_AANTAL)))}
              className="w-16 h-11 rounded-xl border border-black/12 text-center text-[14px] font-semibold text-lx-text-primary outline-none focus:border-lx-cta bg-white"
            />
            <button
              type="button"
              aria-label="Aantal verhogen"
              onClick={() => onQuantityChange(Math.min(MAX_AANTAL, quantity + 1))}
              disabled={quantity >= MAX_AANTAL}
              className="w-11 h-11 rounded-xl bg-lx-panel-bg border border-black/8 hover:bg-lx-border transition-colors flex items-center justify-center text-lg font-light disabled:opacity-40 disabled:cursor-not-allowed"
            >+</button>
          </div>
          <p className="text-[11.5px] text-lx-text-secondary mt-1.5 leading-snug">
            Dit aantal komt op de offerte. Bij het bestellen kun je het nog aanpassen.
          </p>
        </div>

        {/* Upload schets — verplicht bij spiegel op aanvraag */}
        {shape === 'op-aanvraag' && (
          <div>
            <label className="text-[12px] font-semibold text-lx-text-secondary mb-1 block">
              Schets of tekening <span className="text-red-400">*</span>
            </label>
            <p className="text-[11.5px] text-lx-text-secondary mb-2 leading-snug">
              Upload een schets of tekening van de gewenste spiegel (PNG, JPG of PDF, max. 10 MB).
            </p>
            {opAanvraagFile ? (
              <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-lx-panel-bg border border-lx-cta/20">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--lx-cta)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                </svg>
                <span className="flex-1 text-[13px] text-lx-text-primary font-medium truncate">{opAanvraagFile.name}</span>
                <button
                  type="button"
                  onClick={() => onOpAanvraagFileChange(null)}
                  className="text-lx-text-secondary hover:text-red-400 transition-colors flex-shrink-0"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>
            ) : existingAttachmentUrl ? (
              <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-lx-panel-bg border border-lx-cta/20">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--lx-cta)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
                <span className="flex-1 text-[13px] text-lx-text-primary font-medium">Bijlage al geüpload</span>
                <label className="text-[11.5px] text-lx-cta font-semibold cursor-pointer hover:underline flex-shrink-0">
                  Vervangen
                  <input type="file" accept="image/*,.pdf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onOpAanvraagFileChange(f) }} />
                </label>
              </div>
            ) : (
              <label className="block cursor-pointer">
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) onOpAanvraagFileChange(f)
                  }}
                />
                <div className="border-2 border-dashed border-lx-cta/25 hover:border-lx-cta/50 rounded-xl p-5 text-center transition-colors hover:bg-lx-panel-bg">
                  <svg className="mx-auto mb-2" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--lx-cta)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                  </svg>
                  <p className="text-[12.5px] text-lx-text-secondary">
                    Sleep een bestand hierheen of <span className="text-lx-cta font-semibold">klik om te uploaden</span>
                  </p>
                </div>
              </label>
            )}
          </div>
        )}

        {/* Upload tekening, verplicht bij schuine zijden en bij kraangat */}
        {needsTekening && (
          <div>
            <label className="text-[12px] font-semibold text-lx-text-secondary mb-1 block">
              {tekeningLabel} <span className="text-red-400">*</span>
            </label>
            <p className="text-[11.5px] text-lx-text-secondary mb-2 leading-snug">
              {tekeningUitleg}
            </p>
            {schunineZijdenFile ? (
              <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-lx-panel-bg border border-lx-cta/20">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--lx-cta)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                </svg>
                <span className="flex-1 text-[13px] text-lx-text-primary font-medium truncate">{schunineZijdenFile.name}</span>
                <button
                  type="button"
                  onClick={() => onSchunineZijdenFileChange(null)}
                  className="text-lx-text-secondary hover:text-red-400 transition-colors flex-shrink-0"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>
            ) : existingAttachmentUrl ? (
              <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-lx-panel-bg border border-lx-cta/20">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--lx-cta)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
                <span className="flex-1 text-[13px] text-lx-text-primary font-medium">Maattekening al geüpload</span>
                <label className="text-[11.5px] text-lx-cta font-semibold cursor-pointer hover:underline flex-shrink-0">
                  Vervangen
                  <input type="file" accept="image/*,.pdf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onSchunineZijdenFileChange(f) }} />
                </label>
              </div>
            ) : (
              <label className="block cursor-pointer">
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) onSchunineZijdenFileChange(f)
                  }}
                />
                <div className="border-2 border-dashed border-lx-cta/25 hover:border-lx-cta/50 rounded-xl p-5 text-center transition-colors hover:bg-lx-panel-bg">
                  <svg className="mx-auto mb-2" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--lx-cta)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                  </svg>
                  <p className="text-[12.5px] text-lx-text-secondary">
                    Sleep een bestand hierheen of <span className="text-lx-cta font-semibold">klik om te uploaden</span>
                  </p>
                </div>
              </label>
            )}
          </div>
        )}
      </div>

      {/* Volgende stappen info */}
      <div className="bg-lx-panel-bg rounded-xl px-4 py-3 flex gap-3">
        <svg className="flex-shrink-0 mt-0.5" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--lx-cta)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
        </svg>
        <p className="text-[12px] text-lx-text-secondary leading-relaxed">
          {projectVast ? 'De spiegel komt als regel in het project. Je bestelt het project in één keer.' : 'Sla de configuratie op als offerte. Vanuit het overzicht kun je daarna een bestelling plaatsen.'}
        </p>
      </div>

      {/* Actieknoppen */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          onClick={() => onSave(false)}
          disabled={!projectName.trim() || saving || (shape === 'op-aanvraag' && !opAanvraagFile && !existingAttachmentUrl) || (needsTekening && !schunineZijdenFile && !existingAttachmentUrl)}
          className="w-full h-11 rounded-xl bg-lx-cta text-white text-[13.5px] font-semibold hover:bg-lx-cta-hover transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Opslaan…</span>
            </>
          ) : projectVast ? (isEditing ? 'Wijzigingen opslaan' : 'Toevoegen aan project') : 'Opslaan als offerte'}
        </button>
        {onSaveProject && (
          <button
            onClick={onSaveProject}
            disabled={!projectName.trim() || saving || (shape === 'op-aanvraag' && !opAanvraagFile && !existingAttachmentUrl) || (needsTekening && !schunineZijdenFile && !existingAttachmentUrl)}
            className="w-full h-11 rounded-xl border border-black/10 text-lx-text-primary text-[13.5px] font-semibold hover:bg-lx-panel-bg transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            Opslaan en nog een product toevoegen
          </button>
        )}
      </div>
      {!projectName.trim() && (
        <p className="text-[11px] text-lx-text-secondary text-center">Vul een projectnaam in om op te slaan</p>
      )}
      {shape === 'op-aanvraag' && !opAanvraagFile && !existingAttachmentUrl && projectName.trim() && (
        <p className="text-[11px] text-lx-text-secondary text-center">Upload een schets of tekening om op te slaan</p>
      )}
      {needsTekening && !schunineZijdenFile && !existingAttachmentUrl && projectName.trim() && (
        <p className="text-[11px] text-lx-text-secondary text-center">
          {hasKraangat && !hasSchunineZijden ? 'Upload een tekening voor het kraangat om op te slaan' : 'Upload een maattekening om op te slaan'}
        </p>
      )}
    </div>
  )
}
