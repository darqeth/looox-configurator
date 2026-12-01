'use client'

import { memo } from 'react'
import Image from 'next/image'
import {
  isPrijsOpAanvraag,
  ShapeSlug,
  LightType,
  DIRECT_LIGHT_POSITIONS,
  INDIRECT_LIGHT_POSITIONS,
  POSITION_LABELS,
  LIGHT_TYPE_LABELS,
  LIGHT_TYPE_DESCRIPTIONS,
  CONTROLS_FOR_TYPE,
  CONTROL_PRICES,
  lightTypesForShape,
  controlsForShapeType,
  danishOvalRondomTeKlein,
  DANISH_OVAL_RONDOM_MELDING,
} from '@/lib/configurator-config'

type LightConfig = {
  position: string
  type: LightType | null
  control: string | null
}

const CONTROL_IMG: Record<string, string> = {
  'tip-touch': '/icons/tiptouch.png',
  'wip-schakelaar': '/icons/wipschakelaar.png',
  'motion-sensor': '/icons/motion.png',
}

const ControlIcon = memo(function ControlIcon({ id, active }: { id: string; active: boolean }) {
  if (CONTROL_IMG[id]) {
    return (
      <Image
        src={CONTROL_IMG[id]}
        alt=""
        width={32}
        height={32}
        className={`object-contain transition-all ${active ? 'opacity-100' : 'opacity-35'}`}
        style={active ? { filter: 'brightness(0) saturate(100%) invert(30%) sepia(40%) saturate(500%) hue-rotate(100deg) brightness(70%)' } : {}}
      />
    )
  }
  const svgClass = `transition-all ${active ? 'opacity-100' : 'opacity-35'}`
  if (id === 'externe-schakeling') return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={svgClass}><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="12" cy="12" r="3"/></svg>
  )
  if (id === 'afstandsbediening') return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={svgClass}><rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="7" r="1.5" fill="currentColor"/><line x1="9" y1="12" x2="15" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/><line x1="9" y1="18" x2="15" y2="18"/></svg>
  )
  return <div className="w-7 h-7" />
})

// Positiekiezer per lichtsectie (direct / indirect).
const prijsVerschil = (d: number) => (d === 0 ? '' : `${d > 0 ? '+' : '−'}€${Math.abs(d).toLocaleString('nl-NL')}`)

const PositionPicker = memo(function PositionPicker({ title, positions, selected, onSelect, meerprijs }: {
  title: string
  positions: string[]
  selected: string
  onSelect: (pos: string) => void
  /** Prijsverschil met de huidige keuze, in euro's */
  meerprijs?: (pos: string) => { bedrag: number; vanaf: boolean }
}) {
  if (positions.length === 0) return null
  return (
    <div className="space-y-3">
      <p className="text-[13px] font-semibold text-lx-text-primary">{title}</p>
      <div className="flex flex-wrap gap-2">
        {positions.map((pos) => (
          <button
            key={pos}
            onClick={() => onSelect(pos)}
            className={`px-3.5 py-2 rounded-xl text-[13px] font-semibold border transition-all ${
              selected === pos
                ? 'bg-lx-cta text-white border-lx-cta'
                : 'bg-white text-lx-text-primary border-black/12 hover:border-lx-cta hover:text-lx-cta'
            }`}
          >
            {POSITION_LABELS[pos]}
            {selected !== pos && meerprijs && meerprijs(pos).bedrag !== 0 && (
              <span className="ml-1.5 text-[11px] font-semibold opacity-70 tabular-nums">{meerprijs(pos).vanaf ? 'vanaf ' : ''}{prijsVerschil(meerprijs(pos).bedrag)}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
})

// Gedeeld lichttype + bediening: geldt voor direct én indirect samen, 1× geprijsd.
const SharedLightSettings = memo(function SharedLightSettings({
  shape, type, control, onTypeChange, onControlChange, controlTooltips, isInternational = false, typeMeerprijs,
}: {
  typeMeerprijs?: (type: LightType) => number
  shape: ShapeSlug
  type: LightType | null
  control: string | null
  onTypeChange: (type: LightType) => void
  onControlChange: (control: string) => void
  controlTooltips?: Record<string, string>
  isInternational?: boolean
}) {
  const mult = isInternational ? 1.05 : 1
  const lightTypes: LightType[] = lightTypesForShape(shape)

  return (
    <div className="pl-0.5 space-y-4 pt-4 border-t border-lx-divider">
      {/* Lichttype */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5">
          <p className="text-[11.5px] font-semibold text-lx-text-secondary uppercase tracking-wide">Lichttype</p>
          {!type && (
            <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full">Verplicht</span>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {lightTypes.map((lt) => (
            <button
              key={lt}
              onClick={() => onTypeChange(lt)}
              className={`flex flex-col gap-0.5 px-3 py-2.5 rounded-xl border text-left transition-all ${
                type === lt
                  ? 'bg-lx-panel-bg border-lx-cta text-lx-cta'
                  : 'bg-white border-black/10 text-lx-text-primary hover:border-lx-cta/50'
              }`}
            >
              <span className="text-[13px] font-bold">
                {LIGHT_TYPE_LABELS[lt]}
                {type !== lt && typeMeerprijs && typeMeerprijs(lt) !== 0 && <span className="ml-1.5 text-[11px] font-semibold text-lx-text-secondary tabular-nums">{prijsVerschil(typeMeerprijs(lt))}</span>}
              </span>
              <span className="text-[10.5px] text-lx-text-secondary leading-tight">{LIGHT_TYPE_DESCRIPTIONS[lt]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Bediening */}
      {type && (
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-1.5">
            <p className="text-[11.5px] font-semibold text-lx-text-secondary uppercase tracking-wide">Bediening</p>
            {!control && !controlsForShapeType(shape, type)[0]?.auto && (
              <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full">Verplicht</span>
            )}
          </div>

          {controlsForShapeType(shape, type)[0]?.auto ? (
            <div className="relative flex items-center gap-3 p-3 bg-lx-panel-bg rounded-xl border border-black/8">
              <span className="absolute top-2 right-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-lx-icon-bg text-lx-cta">
                {isPrijsOpAanvraag(shape) ? 'Op offerte' : `+€${Math.round(CONTROL_PRICES['afstandsbediening'] * mult)}`}
              </span>
              <div className="text-lx-cta"><ControlIcon id="afstandsbediening" active={true} /></div>
              <div className="pr-14">
                <p className="text-[13px] font-semibold text-lx-text-primary">Afstandsbediening</p>
                <p className="text-[11px] text-lx-text-secondary">RGB+W werkt altijd met afstandsbediening</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {controlsForShapeType(shape, type).filter(ctrl => (shape !== 'sol' && shape !== 'luna') || ['tip-touch', 'afstandsbediening'].includes(ctrl.id)).map((ctrl) => {
                const price = Math.round((CONTROL_PRICES[ctrl.id] ?? 0) * mult)
                const isActive = control === ctrl.id
                const tooltip = controlTooltips?.[ctrl.id]
                return (
                  <div key={ctrl.id} className="relative group/tooltip">
                    <button
                      onClick={() => onControlChange(ctrl.id)}
                      className={`relative w-full h-full flex flex-col items-center gap-2 p-3 rounded-xl border transition-all ${
                        isActive
                          ? 'bg-lx-panel-bg border-lx-cta text-lx-cta'
                          : 'bg-white border-black/10 text-lx-text-secondary hover:border-lx-cta/50 hover:text-lx-cta'
                      }`}
                    >
                      <span className={`absolute top-2 right-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        isActive ? 'bg-lx-icon-bg text-lx-cta' : 'bg-lx-panel-bg text-lx-text-secondary'
                      }`}>
                        {isPrijsOpAanvraag(shape) ? 'Op offerte' : price === 0 ? 'Inbegrepen' : `+€${price}`}
                      </span>
                      {tooltip && (
                        <span className="absolute top-2 left-2 text-lx-text-secondary/50">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
                          </svg>
                        </span>
                      )}
                      <ControlIcon id={ctrl.id} active={isActive} />
                      <span className="text-[11.5px] font-semibold text-center leading-tight text-lx-text-primary">{ctrl.name}</span>
                    </button>
                    {tooltip && (
                      <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-20 opacity-0 group-hover/tooltip:opacity-100 transition-opacity duration-150">
                        <div className="bg-gray-900 text-white text-[11.5px] rounded-lg px-2.5 py-2 w-48 leading-relaxed shadow-lg text-center">
                          {tooltip}
                        </div>
                        <div className="w-2 h-2 bg-gray-900 rotate-45 mx-auto -mt-1" />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
})

interface StepVerlichtingProps {
  shape: ShapeSlug
  /** Maat in cm; bepaalt bij de Danish Oval of een lichtbaan rondom kan */
  width?: number
  height?: number
  directLight: LightConfig
  indirectLight: LightConfig
  onDirectChange: (updates: Partial<LightConfig>) => void
  onIndirectChange: (updates: Partial<LightConfig>) => void
  controlTooltips?: Record<string, string>
  isInternational?: boolean
  /** Prijsverschil als deze keuze wordt gemaakt, in euro's; zo staat de meerprijs bij de knop */
  meerprijs?: (wijziging: { directPosition?: string; indirectPosition?: string; type?: LightType }) => number
}

export default function StepVerlichting({
  shape,
  width = 0,
  height = 0,
  directLight,
  indirectLight,
  onDirectChange,
  onIndirectChange,
  controlTooltips,
  isInternational = false,
  meerprijs,
}: StepVerlichtingProps) {
  // Alleen van toepassing als de vorm directe verlichting rondom aanbiedt
  const rondomTeKlein = (DIRECT_LIGHT_POSITIONS[shape] ?? []).includes('rondom') && danishOvalRondomTeKlein(shape, width, height)
  const directPositions = (DIRECT_LIGHT_POSITIONS[shape] ?? []).filter((p) => !(rondomTeKlein && p === 'rondom'))
  const indirectPositions = INDIRECT_LIGHT_POSITIONS[shape] ?? []

  const hasAnyLight = directPositions.length > 0 || indirectPositions.length > 0

  if (!hasAnyLight) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center gap-3">
        <div className="w-12 h-12 rounded-full bg-lx-panel-bg flex items-center justify-center text-lx-text-secondary">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 1 7 7c0 3.5-2.3 6.4-5.5 7.5V18h-3v-1.5C7.3 15.4 5 12.5 5 9a7 7 0 0 1 7-7z"/></svg>
        </div>
        <p className="text-[14px] text-lx-text-secondary">Geen verlichtingsopties beschikbaar voor deze vorm.</p>
      </div>
    )
  }

  // ── Sol/Luna: verlichting is vast (indirect rondom, extern) — alleen temp-keuze ──
  if (shape === 'sol' || shape === 'luna') {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-lx-divider bg-lx-icon-bg px-4 py-3 text-[13px] text-lx-text-secondary leading-relaxed">
          Verlichting is altijd inbegrepen: indirect LED rondom, extern geschakeld.
        </div>
        <div className="space-y-3">
          <p className="text-[13px] font-semibold text-lx-text-primary">Lichttemperatuur</p>
          <div className="flex flex-wrap gap-2">
            {(['3000k', '4000k'] as const).map(t => (
              <button
                key={t}
                onClick={() => onIndirectChange({ type: t })}
                className={`px-3.5 py-2 rounded-xl text-[13px] font-semibold border transition-colors cursor-pointer ${
                  indirectLight.type === t
                    ? 'border-lx-cta bg-lx-cta text-white'
                    : 'border-lx-divider bg-white text-lx-text-secondary hover:border-lx-cta'
                }`}
              >
                {LIGHT_TYPE_LABELS[t]}
                <span className="ml-1.5 text-[11px] font-normal opacity-70">{LIGHT_TYPE_DESCRIPTIONS[t]}</span>
              </button>
            ))}
          </div>
          <p className="text-[12px] text-lx-text-muted">Geen prijsverschil tussen 3000K en 4000K.</p>
        </div>
      </div>
    )
  }

  // ── Overige vormen: positie per sectie, daarna 1× gedeeld type + bediening ──
  const sharedType = directLight.type ?? indirectLight.type
  const sharedControl = directLight.control ?? indirectLight.control
  const anyActive = directLight.position !== 'geen' || indirectLight.position !== 'geen'

  // Bij activeren van een lichtsectie: neem het reeds gekozen gedeelde type/bediening over.
  function selectDirect(pos: string) {
    if (pos === 'geen') onDirectChange({ position: 'geen', type: null, control: null })
    else onDirectChange({ position: pos, type: sharedType, control: sharedControl })
  }
  function selectIndirect(pos: string) {
    if (pos === 'geen') onIndirectChange({ position: 'geen', type: null, control: null })
    else onIndirectChange({ position: pos, type: sharedType, control: sharedControl })
  }

  // Meerprijs van een positie. Zonder gekozen lichttype kost een positie nog niets:
  // dan de prijs met het voordeligste type, als "vanaf".
  const positieMeerprijs = (soort: 'directPosition' | 'indirectPosition') => meerprijs && ((pos: string) => {
    if (sharedType || pos === 'geen') return { bedrag: meerprijs({ [soort]: pos }), vanaf: false }
    const bedragen = (Object.keys(LIGHT_TYPE_LABELS) as LightType[]).map((t) => meerprijs({ [soort]: pos, type: t })).filter((b) => b !== 0)
    return { bedrag: bedragen.length ? Math.min(...bedragen) : 0, vanaf: true }
  })

  // Gedeeld type/bediening: zet beide actieve lichten gelijk.
  function setSharedType(t: LightType) {
    const autoCtrl = CONTROLS_FOR_TYPE[t][0]?.auto ? CONTROLS_FOR_TYPE[t][0].id : null
    if (directLight.position !== 'geen') onDirectChange({ type: t, control: autoCtrl })
    if (indirectLight.position !== 'geen') onIndirectChange({ type: t, control: autoCtrl })
  }
  function setSharedControl(c: string) {
    if (directLight.position !== 'geen') onDirectChange({ control: c })
    if (indirectLight.position !== 'geen') onIndirectChange({ control: c })
  }

  return (
    <div className="space-y-6">
      {directPositions.length > 0 && (
        <PositionPicker
          title="Directe verlichting"
          positions={directPositions}
          selected={directLight.position}
          onSelect={selectDirect}
          meerprijs={positieMeerprijs('directPosition')}
        />
      )}
      {rondomTeKlein && (
        <p className="text-[12px] text-lx-text-secondary -mt-3">{DANISH_OVAL_RONDOM_MELDING}</p>
      )}

      <PositionPicker
        title="Indirecte verlichting"
        positions={indirectPositions}
        selected={indirectLight.position}
        onSelect={selectIndirect}
        meerprijs={positieMeerprijs('indirectPosition')}
      />

      {anyActive && (
        <SharedLightSettings
          shape={shape}
          type={sharedType}
          control={sharedControl}
          onTypeChange={setSharedType}
          onControlChange={setSharedControl}
          controlTooltips={controlTooltips}
          isInternational={isInternational}
          typeMeerprijs={meerprijs && ((t) => meerprijs({ type: t }))}
        />
      )}
    </div>
  )
}

export type { LightConfig }
