'use client'

import Image from 'next/image'
import { ShapeSlug, GlasKleur, EXTRA_OPTIONS, ROND_FRAME_PRIJZEN, calcHeatingPrice, calcRondHeatingPrice, calcGlasKosten, calcRechthoekFramePrice, RECHTHOEK_FRAME_PRIJS_PER_METER, SOL_CATALOGUS, LUNA_CATALOGUS, calcKraangatPrijsPerGat, isValidKraangatDiameter, KRAANGAT_OPTIE_ID, KRAANGAT_DIAMETER_KEY, KRAANGAT_DIAMETER_MM, getOrganicDims, isPrijsOpAanvraag } from '@/lib/configurator-config'

function OptionIcon({ id, active }: { id: string; active: boolean }) {
  const imgIds: Record<string, string> = {
    'verwarming': '/icons/verwarming.png',
    'makeup-spiegel': '/icons/makeup_spiegel.png',
    'bluetooth-speaker': '/icons/speaker.png',
    'digitale-klok': '/icons/clock.png',
  }
  if (imgIds[id]) {
    return (
      <Image
        src={imgIds[id]}
        alt=""
        width={32}
        height={32}
        className={`object-contain transition-all ${active ? 'opacity-100' : 'opacity-40'}`}
        style={active ? { filter: 'brightness(0) saturate(100%) invert(30%) sepia(40%) saturate(500%) hue-rotate(100deg) brightness(70%)' } : {}}
      />
    )
  }
  // Fallback SVG icons — zelfde opacity-behandeling als PNG icons
  const svgClass = `transition-all ${active ? 'opacity-100' : 'opacity-40'}`
  if (id === 'afgeronde-hoeken') return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={svgClass}>
      <path d="M3 9V7a4 4 0 0 1 4-4h2"/><path d="M21 9V7a4 4 0 0 0-4-4h-2"/>
      <path d="M3 15v2a4 4 0 0 0 4 4h2"/><path d="M21 15v2a4 4 0 0 1-4 4h-2"/>
    </svg>
  )
  if (id === 'frame-in-kleur') return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={svgClass}>
      <rect x="3" y="3" width="18" height="18" rx="2"/><rect x="7" y="7" width="10" height="10" rx="1"/>
    </svg>
  )
  if (id === 'schuine-zijden') return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={svgClass}>
      <polygon points="5,3 19,3 21,21 3,21"/>
    </svg>
  )
  if (id === 'kraangat') return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={svgClass}>
      <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="15" r="2.5"/>
    </svg>
  )
  return <div className="w-8 h-8 rounded-lg bg-lx-panel-bg" />
}

interface StepOptiesProps {
  shape: ShapeSlug
  width: number
  height: number
  diameter?: number | null
  organicSizeKey?: string | null
  glasKleur: GlasKleur
  selectedOptions: string[]
  onChange: (options: string[]) => void
  optionSubChoices: Record<string, string>
  onSubChoiceChange: (optionId: string, choiceId: string) => void
  optionTooltips?: Record<string, string>
  isInternational?: boolean
  indirectPosition?: string
  solOnderkant?: number
  lunaOnderkant?: number
  lunaMeubelHoogte?: number
  lightControl?: string | null
}

export default function StepOpties({ shape, width: wizardWidth, height: wizardHeight, diameter, organicSizeKey, glasKleur, selectedOptions, onChange, optionSubChoices, onSubChoiceChange, optionTooltips, isInternational = false, indirectPosition: _indirectPosition, solOnderkant, lunaOnderkant, lunaMeubelHoogte = 35, lightControl }: StepOptiesProps) {
  const mult = isInternational ? 1.05 : 1
  // Organic: maat komt uit de maat-key, niet uit de rechthoek-invoer van de wizard
  const { width, height } = shape === 'organic' ? getOrganicDims(organicSizeKey) : { width: wizardWidth, height: wizardHeight }
  // Verwarming-schakeling: mee met de spiegelschakelaar, of (bij afstandsbediening
  // / geen schakelaar) via de centrale wandschakelaar in de ruimte.
  const verwarmingViaSchakelaar = !!lightControl && lightControl !== 'afstandsbediening'
  const verwarmingViaAfstand = lightControl === 'afstandsbediening'
  const available = EXTRA_OPTIONS.filter((opt) => {
    if ((shape === 'sol' || shape === 'luna') && ['bluetooth-speaker', 'digitale-klok'].includes(opt.id)) return false
    return opt.shapes.includes(shape)
  })

  function getIncompatibleReason(optionId: string): string | null {
    const option = EXTRA_OPTIONS.find((o) => o.id === optionId)
    if (!option) return null

    for (const selectedId of selectedOptions) {
      if (option.incompatibleWith.includes(selectedId)) {
        const conflicting = EXTRA_OPTIONS.find((o) => o.id === selectedId)
        return `Niet combineerbaar met ${conflicting?.name}`
      }
    }

    // Check if any selected option lists this one as incompatible
    for (const selectedId of selectedOptions) {
      const selected = EXTRA_OPTIONS.find((o) => o.id === selectedId)
      if (selected?.incompatibleWith.includes(optionId)) {
        return `Niet combineerbaar met ${selected.name}`
      }
    }

    // Shape-specific incompatibilities (e.g. verwarming excludes klok+speaker for Sol)
    const shapeConflicts = option.shapeIncompatibleWith?.[shape]
    if (shapeConflicts) {
      for (const conflictId of shapeConflicts) {
        if (selectedOptions.includes(conflictId)) {
          const conflictOpt = EXTRA_OPTIONS.find((o) => o.id === conflictId)
          return `Niet combineerbaar met ${conflictOpt?.name ?? conflictId}`
        }
      }
    }
    // Bidirectioneel: check if a selected option has shapeIncompatibleWith that includes optionId
    for (const selectedId of selectedOptions) {
      const selected = EXTRA_OPTIONS.find((o) => o.id === selectedId)
      if (selected?.shapeIncompatibleWith?.[shape]?.includes(optionId)) {
        return `Niet combineerbaar met ${selected.name}`
      }
    }

    return null
  }

  // Sol/Luna: verwarming is vergrendeld als verlichting actief is
  function getLockedReason(optionId: string): string | null {
    if ((shape === 'sol' || shape === 'luna') && optionId === 'verwarming') {
      return 'Altijd inbegrepen'
    }
    if (shape === 'sol' && optionId === 'sol-extra-deel' && (solOnderkant === undefined || solOnderkant < 15)) {
      return 'Uitsteek onder meubel moet minimaal 15 cm zijn'
    }
    if ((shape === 'sol' || shape === 'luna')) {
      const extraDeelId = `${shape}-extra-deel`
      const onderkant = shape === 'sol' ? solOnderkant : lunaOnderkant
      if (optionId === extraDeelId && (onderkant === undefined || onderkant < 15)) {
        return 'Uitsteek onder meubel moet minimaal 15 cm zijn'
      }
    }
    return null
  }

  function toggle(optionId: string) {
    if (getLockedReason(optionId)) return
    if (selectedOptions.includes(optionId)) {
      onChange(selectedOptions.filter((id) => id !== optionId))
    } else {
      onChange([...selectedOptions, optionId])
      // Kraangat start op 1 gat; de dealer kan dat daarna ophogen
      if (optionId === KRAANGAT_OPTIE_ID && !optionSubChoices[KRAANGAT_OPTIE_ID]) onSubChoiceChange(KRAANGAT_OPTIE_ID, '1')
    }
  }

  if (available.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center gap-3">
        <p className="text-[14px] text-lx-text-secondary">Geen extra opties beschikbaar voor deze vorm.</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {available.map((option) => {
        const isSelected = selectedOptions.includes(option.id)
        const incompatibleReason = getIncompatibleReason(option.id)
        const lockedReason = getLockedReason(option.id)
        const isDisabled = (!isSelected && incompatibleReason !== null) || (lockedReason !== null && !(option.id === 'verwarming' && isSelected))
        const isLocked = lockedReason !== null
        const tooltipText = lockedReason ?? (isDisabled ? incompatibleReason : null)
        const selectedSubChoice = optionSubChoices[option.id]

        return (
          <div
            key={option.id}
            onClick={() => !isDisabled && toggle(option.id)}
            role="checkbox"
            aria-checked={isSelected}
            aria-disabled={isDisabled}
            tabIndex={isDisabled ? -1 : 0}
            onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !isDisabled) toggle(option.id) }}
            className={`group/card relative flex flex-col p-4 rounded-2xl border-2 text-left transition-all ${
              isLocked && isSelected
                ? 'border-lx-cta bg-lx-panel-bg/50 cursor-not-allowed'
                : isDisabled
                ? 'opacity-45 cursor-not-allowed border-black/8 bg-white'
                : isSelected
                ? 'border-lx-cta bg-lx-panel-bg/50 cursor-pointer'
                : 'border-black/10 bg-white hover:border-lx-cta/50 hover:bg-lx-panel-bg cursor-pointer'
            }`}
          >
            {/* Tooltip bij disabled/locked */}
            {tooltipText && (
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1.5 bg-lx-text-primary text-white text-[11px] font-medium rounded-lg shadow-lg whitespace-nowrap opacity-0 group-hover/card:opacity-100 transition-opacity duration-150 pointer-events-none z-50">
                {tooltipText}
                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-lx-text-primary" />
              </div>
            )}

            {/* Top row: icon + text + price badge */}
            <div className="flex items-start gap-4">
              {/* Prijs badge */}
              <span className={`absolute top-3 right-3 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                isSelected ? 'bg-lx-icon-bg text-lx-cta' : 'bg-lx-panel-bg text-lx-text-secondary'
              }`}>
                {isPrijsOpAanvraag(shape)
                  ? 'Op offerte'
                  : option.id === 'verwarming' && (shape === 'sol' || shape === 'luna')
                  ? 'Inbegrepen'
                  : option.id === 'verwarming'
                  ? `+€${Math.round((shape === 'rond' ? calcRondHeatingPrice(diameter ?? 60) : calcHeatingPrice(width, height)) * mult)}`
                  : option.id === 'afgeronde-hoeken'
                  ? `+€${Math.round(calcGlasKosten(width, height, glasKleur) * 0.60 * mult)}`
                  : option.id === 'schuine-zijden'
                  ? `+€${Math.round(calcGlasKosten(width, height, glasKleur) * 0.30 * mult)}`
                  : option.id === 'frame-in-kleur' && shape !== 'rond'
                  ? (() => {
                      const colorId = optionSubChoices[option.id]
                      if (colorId) return `+€${Math.round(calcRechthoekFramePrice(colorId, width, height) * mult)}`
                      const minPrice = Math.round(calcRechthoekFramePrice(Object.keys(RECHTHOEK_FRAME_PRIJS_PER_METER).reduce((a, b) => RECHTHOEK_FRAME_PRIJS_PER_METER[a] <= RECHTHOEK_FRAME_PRIJS_PER_METER[b] ? a : b), width, height) * mult)
                      return `v.a. €${minPrice}`
                    })()
                  : option.id === KRAANGAT_OPTIE_ID
                  ? `+€${Math.round(calcKraangatPrijsPerGat(shape, width, height, diameter) * mult)} per gat`
                  : option.id === 'sol-extra-deel'
                  ? `+€${Math.round((SOL_CATALOGUS.metExtraDeel - SOL_CATALOGUS.basis) * mult)}`
                  : option.id === 'luna-extra-deel'
                  ? `+€${Math.round((lunaMeubelHoogte <= 30 ? LUNA_CATALOGUS.extraDeel30 : LUNA_CATALOGUS.extraDeel35) * mult)}`
                  : (option.priceDisplay ?? `+€${Math.round(option.price * mult)}`)
                }
              </span>

              {/* Icoon */}
              <div className={`flex-shrink-0 mt-0.5 ${isSelected ? 'text-lx-cta' : 'text-lx-text-secondary'}`}>
                <OptionIcon id={option.id} active={isSelected} />
              </div>

              {/* Tekst */}
              <div className="flex-1 min-w-0 pr-14">
                <div className="flex items-center gap-1.5">
                  <p className={`text-[13.5px] font-semibold ${isSelected ? 'text-lx-cta' : 'text-lx-text-primary'}`}>
                    {option.name}
                  </p>
                  {optionTooltips?.[option.id] && (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0 text-lx-text-secondary/60">
                      <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
                    </svg>
                  )}
                </div>
                {optionTooltips?.[option.id] && (
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1.5 bg-lx-text-primary text-white text-[11px] font-medium rounded-lg shadow-lg w-48 opacity-0 group-hover/card:opacity-100 transition-opacity duration-150 pointer-events-none z-50 leading-snug">
                    {optionTooltips[option.id]}
                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-lx-text-primary" />
                  </div>
                )}
                <p className="text-[11.5px] text-lx-text-secondary mt-0.5 leading-snug">{option.description}</p>
                {isSelected && option.id === 'schuine-zijden' && (
                  <p className="text-[11px] text-lx-cta mt-1 font-medium">Tekening vereist — aanleveren in stap 5</p>
                )}
                {isSelected && option.id === KRAANGAT_OPTIE_ID && (
                  <p className="text-[11px] text-lx-cta mt-1 font-medium">Tekening met de positie vereist, aanleveren in de laatste stap</p>
                )}
                {isSelected && option.id === 'verwarming' && (
                  <p className="text-[11px] text-lx-text-secondary mt-1 leading-snug" onClick={e => e.stopPropagation()}>
                    <span className="font-semibold text-lx-text-primary">Schakeling</span><br />
                    {verwarmingViaSchakelaar
                      ? 'De verwarming schakelt automatisch mee met de gekozen schakelaar van de verlichting.'
                      : verwarmingViaAfstand
                      ? 'De verwarming wordt geschakeld via de centrale wandschakelaar in de ruimte, niet via de afstandsbediening.'
                      : 'De verwarming wordt geschakeld via de centrale wandschakelaar in de ruimte.'}
                  </p>
                )}
                <p className={`text-[11px] mt-0.5 ${isDisabled && incompatibleReason ? 'text-red-400' : 'invisible'}`}>
                  Niet beschikbaar
                </p>
              </div>
            </div>

            {/* Sub-choices (shown when selected and option has subChoices) */}
            {isSelected && option.subChoices && (
              <div
                className="mt-3 pt-3 border-t border-lx-divider w-full"
                onClick={e => e.stopPropagation()}
              >
                <div className="flex items-center gap-1.5 mb-2">
                  <p className="text-[10.5px] font-semibold text-lx-text-muted uppercase tracking-wide">
                    {option.subChoices.label}
                  </p>
                  {!selectedSubChoice && (
                    <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full">Verplicht</span>
                  )}
                </div>

                {/* Color swatches */}
                {(option.subChoices.options[0]?.color !== undefined || option.subChoices.options[0]?.image !== undefined) ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    {option.subChoices.options.map((choice) => {
                      // Voor ronde spiegels: check of dit frametype beschikbaar is voor de gekozen diameter
                      const unavailable = shape === 'rond' && option.id === 'frame-in-kleur' && diameter != null
                        && ROND_FRAME_PRIJZEN[choice.id] !== undefined
                        && ROND_FRAME_PRIJZEN[choice.id]![diameter] === undefined
                      return (
                        <div key={choice.id} className="relative group">
                          <button
                            onClick={e => {
                              e.stopPropagation()
                              if (!unavailable) onSubChoiceChange(option.id, choice.id)
                            }}
                            disabled={unavailable}
                            className={`rounded-lg border-2 overflow-hidden transition-all ring-offset-1 ${
                              unavailable
                                ? 'opacity-25 cursor-not-allowed border-transparent'
                                : selectedSubChoice === choice.id
                                  ? 'border-lx-cta ring-2 ring-lx-cta/20 scale-105'
                                  : 'border-transparent hover:border-lx-cta/40 hover:scale-105'
                            } ${choice.image ? 'w-10 h-10' : 'w-7 h-7 rounded-full'}`}
                            style={choice.image ? undefined : { backgroundColor: choice.color }}
                          >
                            {choice.image && (
                              <Image src={choice.image} alt={choice.name} width={40} height={40} className="w-full h-full object-cover" />
                            )}
                          </button>
                          {/* Tooltip */}
                          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 bg-lx-text-primary text-white text-[10.5px] font-medium rounded-md whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                            {unavailable ? 'Niet beschikbaar voor deze maat' : choice.name}
                            <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-lx-text-primary" />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  /* Pill buttons for position/location */
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {option.subChoices.options.map((choice) => (
                      <button
                        key={choice.id}
                        onClick={e => {
                          e.stopPropagation()
                          onSubChoiceChange(option.id, choice.id)
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[12px] font-semibold border transition-all ${
                          selectedSubChoice === choice.id
                            ? 'bg-lx-cta text-white border-lx-cta'
                            : 'bg-white text-lx-text-secondary border-black/12 hover:border-lx-cta/50 hover:text-lx-cta'
                        }`}
                      >
                        {choice.name}
                      </button>
                    ))}
                  </div>
                )}

                {option.id === KRAANGAT_OPTIE_ID && (() => {
                  const diameterWaarde = optionSubChoices[KRAANGAT_DIAMETER_KEY] ?? ''
                  const diameterOk = isValidKraangatDiameter(diameterWaarde)
                  return (
                    <div className="mt-3">
                      <div className="flex items-center gap-1.5 mb-2">
                        <label htmlFor="kraangat-diameter" className="text-[10.5px] font-semibold text-lx-text-muted uppercase tracking-wide">
                          Gatdiameter
                        </label>
                        {!diameterOk && (
                          <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full">Verplicht</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          id="kraangat-diameter"
                          type="number"
                          inputMode="numeric"
                          min={KRAANGAT_DIAMETER_MM.min}
                          max={KRAANGAT_DIAMETER_MM.max}
                          step={1}
                          value={diameterWaarde}
                          onClick={e => e.stopPropagation()}
                          onKeyDown={e => e.stopPropagation()}
                          onChange={e => onSubChoiceChange(KRAANGAT_DIAMETER_KEY, e.target.value.replace(/\D/g, '').slice(0, 3))}
                          placeholder="Bijv. 35"
                          className="w-24 h-9 rounded-xl border border-black/12 px-3 text-[13px] font-semibold text-lx-text-primary placeholder-lx-placeholder placeholder:font-normal outline-none focus:border-lx-cta bg-white"
                        />
                        <span className="text-[12px] text-lx-text-secondary">mm</span>
                      </div>
                      <p className="text-[11px] text-lx-text-secondary mt-1.5 leading-snug">
                        {diameterWaarde && !diameterOk
                          ? `Vul een diameter in tussen ${KRAANGAT_DIAMETER_MM.min} en ${KRAANGAT_DIAMETER_MM.max} mm.`
                          : 'Eén diameter voor alle gaten. Afwijkende maten zet je op de tekening.'}
                      </p>
                    </div>
                  )
                })()}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
