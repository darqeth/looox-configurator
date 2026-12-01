'use client'

import { losseBeelden, losseBeeldenKlaar } from '@/components/visualisation-modal'

import { useNieuwProject, nieuwProjectActief, nieuwProjectKlaar } from '@/lib/nieuw-project'
import { comprimeerAfbeelding } from '@/lib/comprimeer-afbeelding'
import { memo, useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { ShapeSlug, GlasKleur, RECHTHOEK_CONSTRAINTS, calcTotalPrice, EXTRA_OPTIONS, LightType, computeSolMainPiece, computeLunaMainPiece, solLunaExceedsMax, solDiameterTeKlein, SOL_MIN_DIAMETER, KRAANGAT_OPTIE_ID, KRAANGAT_DIAMETER_KEY, isValidKraangatDiameter, isPrijsOpAanvraag, danishOvalRondomTeKlein } from '@/lib/configurator-config'
import ShapePicker from './shape-picker'
import { ModeSelector } from './mode-selector'
import { AIIntake } from './ai-intake'
import type { AISuggestion } from '@/lib/types/ai-configurator'
import StepAfmeting from './step-afmeting'
import StepVerlichting, { LightConfig } from './step-verlichting'
import StepOpties from './step-opties'
import StepSamenvatting from './step-samenvatting'
import PricePanel from './price-panel'
import { saveConfiguration, updateConfiguration } from '@/lib/actions/configurator'
import { placeOrder } from '@/lib/actions/orders'
import { checkAndAwardMilestones, type AwardedMilestone } from '@/lib/actions/milestones'
import MilestoneCelebration from '@/app/(main)/looox-circle/milestone-celebration'
import { createClient } from '@/lib/supabase/client'
import { loadDraft, saveDraft, clearDraft as clearSharedDraft } from '@/lib/configurator-draft'
import { foutTekst } from '@/lib/fout-tekst'

interface InitialConfig {
  id: string
  shape: ShapeSlug
  width: number
  height: number
  diameter: number | null
  organicSizeKey: string | null
  glasKleur: GlasKleur
  directLight: LightConfig
  indirectLight: LightConfig
  selectedOptions: string[]
  optionSubChoices: Record<string, string>
  projectName: string
  reference: string
  description: string
  quantity: number
  mmsQuantity?: number
  solMeubelHoogte?: number
  solOnderkant?: number
  lunaMeubelHoogte?: number
  lunaOnderkant?: number
  lunaAfstand?: number
  lunaMuurZijde?: 'links' | 'rechts'
  attachmentUrl?: string | null
}

const STEPS = [
  { label: 'Afmeting' },
  { label: 'Verlichting' },
  { label: 'Opties' },
  { label: 'Samenvatting' },
]

const DEFAULT_LIGHT: LightConfig = { position: 'geen', type: null, control: null }

const MobilePriceBar = memo(function MobilePriceBar({ shape, width, height, diameter, organicSizeKey, glasKleur, lunaMeubelHoogte, directLight, indirectLight, selectedOptions, optionSubChoices, isInternational, step, isStep1Valid, projectName, saving, onNext, onSave }: {
  shape: ShapeSlug; width: number; height: number; diameter: number | null; organicSizeKey: string | null
  glasKleur: GlasKleur; lunaMeubelHoogte: number
  directLight: LightConfig; indirectLight: LightConfig; selectedOptions: string[]; optionSubChoices: Record<string, string>
  isInternational: boolean
  step: number; isStep1Valid: boolean; projectName: string; saving: boolean
  onNext: () => void; onSave: () => void
}) {
  const netto = calcTotalPrice({
    shape, width, height, diameter, organicSizeKey, glasKleur, lunaMeubelHoogte,
    directPosition: directLight.position, directType: directLight.type,
    indirectPosition: indirectLight.position, indirectType: indirectLight.type,
    lightControl: directLight.control ?? indirectLight.control,
    selectedOptions, optionSubChoices,
  })
  const total = isInternational ? Math.round(netto * 1.05) : netto
  const priceLabel = 'Bruto ex. BTW'
  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-black/8 px-4 pt-2.5 pb-3 z-30">
      <div className="flex items-center justify-between mb-2">
        <div className="flex gap-1.5 items-center">
          {[1, 2, 3, 4].map(s => (
            <div
              key={s}
              className={`w-1.5 h-1.5 rounded-full transition-colors ${
                s === step ? 'bg-lx-cta' : s < step ? 'bg-lx-cta/40' : 'bg-black/15'
              }`}
            />
          ))}
        </div>
        <span className="text-[11px] text-lx-text-secondary font-medium">
          Stap {step} van 4
        </span>
      </div>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] text-lx-text-secondary font-medium">{priceLabel}</p>
          {isPrijsOpAanvraag(shape)
            ? <p className="text-[17px] font-bold text-lx-text-primary">Op offerte</p>
            : <p className="text-[17px] font-bold text-lx-text-primary">€{total.toLocaleString('nl-NL')}</p>
          }
        </div>
        {step < 4 ? (
          <button
            onClick={onNext}
            disabled={!isStep1Valid}
            className="px-5 py-2.5 rounded-xl text-[13px] font-semibold bg-lx-cta text-white hover:bg-lx-cta-hover disabled:opacity-60 transition-all"
          >
            Volgende →
          </button>
        ) : (
          <button
            onClick={onSave}
            disabled={!projectName.trim() || saving}
            className="px-5 py-2.5 rounded-xl text-[13px] font-semibold bg-lx-cta text-white hover:bg-lx-cta-hover disabled:opacity-60 transition-all"
          >
            Opslaan
          </button>
        )}
      </div>
    </div>
  )
})

export default function ConfiguratorWizard({ initialConfig, korting = 50, canOrder = true, magInkoopZien = false, isInternational = false, resumeDraft = false, optionTooltips = {}, controlTooltips = {}, project = null }: { initialConfig?: InitialConfig; korting?: number; canOrder?: boolean; /** Recht om de eigen inkoopprijs te zien */ magInkoopZien?: boolean; isInternational?: boolean; resumeDraft?: boolean; optionTooltips?: Record<string, string>; controlTooltips?: Record<string, string>; /** Project (winkelmandje) waar deze spiegel bij komt of al bij hoort */ project?: { id: string; naam: string; referentie: string } | null }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const isEditing = !!initialConfig
  type WizardMode = 'selecting' | 'manual' | 'ai-intake' | 'configuring'
  const [wizardMode, setWizardMode] = useState<WizardMode>(isEditing ? 'configuring' : 'selecting')
  const [shape, setShape] = useState<ShapeSlug | null>(initialConfig?.shape ?? null)
  const [step, setStep] = useState(1)
  // Een nieuwe stap begint bovenaan: anders land je halverwege en mis je de eerste keuzes
  const eersteStap = useRef(true)
  useEffect(() => {
    if (eersteStap.current) { eersteStap.current = false; return }
    window.scrollTo({ top: 0 })
  }, [step, shape])

  // Step 1: dimensions + glaskleur
  const [width, setWidth] = useState(initialConfig?.width ?? 80)
  const [height, setHeight] = useState(initialConfig?.height ?? 60)
  const [diameter, setDiameter] = useState<number | null>(initialConfig?.diameter ?? 60)
  const [organicSizeKey, setOrganicSizeKey] = useState<string | null>(initialConfig?.organicSizeKey ?? '60x40')
  const [glasKleur, setGlasKleur] = useState<GlasKleur>(initialConfig?.glasKleur ?? 'helder')
  const [solMeubelHoogte, setSolMeubelHoogte] = useState<number>(initialConfig?.solMeubelHoogte ?? 35)
  const [solOnderkant, setSolOnderkant] = useState<number>(initialConfig?.solOnderkant ?? 15)
  const [lunaMeubelHoogte, setLunaMeubelHoogte] = useState<number>(initialConfig?.lunaMeubelHoogte ?? 35)
  const [lunaOnderkant, setLunaOnderkant] = useState<number>(initialConfig?.lunaOnderkant ?? 15)
  const [lunaAfstand, setLunaAfstand] = useState<number>(initialConfig?.lunaAfstand ?? 20)
  const [lunaMuurZijde, setLunaMuurZijde] = useState<'links' | 'rechts'>(initialConfig?.lunaMuurZijde ?? 'links')

  // Step 2: lighting
  const [directLight, setDirectLight] = useState<LightConfig>(initialConfig?.directLight ?? DEFAULT_LIGHT)
  const [indirectLight, setIndirectLight] = useState<LightConfig>(initialConfig?.indirectLight ?? DEFAULT_LIGHT)

  // Step 3: options
  const [selectedOptions, setSelectedOptions] = useState<string[]>(initialConfig?.selectedOptions ?? [])
  const [optionSubChoices, setOptionSubChoices] = useState<Record<string, string>>(initialConfig?.optionSubChoices ?? {})

  // Step 4: save info
  const [projectName, setProjectName] = useState(project?.naam ?? initialConfig?.projectName ?? '')
  const [reference, setReference] = useState(project?.referentie ?? initialConfig?.reference ?? '')
  // Begonnen via "Nieuw project": de naam staat er al en opslaan maakt er een project van
  useNieuwProject(!project && !initialConfig, setProjectName)
  const [quantity, setQuantity] = useState(initialConfig?.quantity ?? 1)
  const [mmsQuantity, setMmsQuantity] = useState(initialConfig?.mmsQuantity ?? 0)
  const [schunineZijdenFile, setSchunineZijdenFile] = useState<File | null>(null)
  const [opAanvraagFile, setOpAanvraagFile] = useState<File | null>(null)
  const opAanvraagFileRef = useRef<File | null>(null)
  const schunineZijdenFileRef = useRef<File | null>(null)
  const [existingAttachmentUrl] = useState<string | null>(initialConfig?.attachmentUrl ?? null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [orderResult, setOrderResult] = useState<{ orderNumber: string; orderId: string } | null>(null)
  const [newMilestones, setNewMilestones] = useState<AwardedMilestone[]>([])
  const [saveError, setSaveError] = useState<string | null>(null)

  const initSolLunaDefaults = useCallback((currentType: LightType | null) => {
    setIndirectLight({
      position: 'rondom',
      type: currentType ?? '3000k',
      control: 'externe-schakeling',
    })
    setSelectedOptions(prev => prev.includes('verwarming') ? prev : [...prev, 'verwarming'])
  }, [])

  const handleShapeSelect = useCallback((s: ShapeSlug) => {
    setShape(s)
    setStep(1)
    setGlasKleur('helder')
    setDirectLight(DEFAULT_LIGHT)
    setIndirectLight(DEFAULT_LIGHT)
    setSelectedOptions([])
    setOptionSubChoices({})
    if (s === 'sol') {
      setDiameter(160)
      setSolMeubelHoogte(35)
      setSolOnderkant(15)
    }
    if (s === 'luna') {
      setDiameter(160)
      setLunaMeubelHoogte(35)
      setLunaOnderkant(15)
      setLunaAfstand(20)
      setLunaMuurZijde('links')
    }
    if (s === 'sol' || s === 'luna') {
      initSolLunaDefaults(null)
    }
    if (s === 'elips') {
      // Geldige 1:2-startmaat (liggend)
      setWidth(100)
      setHeight(50)
    }
  }, [initSolLunaDefaults])

  const handleAIConfirm = useCallback((s: AISuggestion, aiImageFile?: File | null) => {
    setShape(s.shape)
    if (s.width != null)          setWidth(s.width)
    if (s.height != null)         setHeight(s.height)
    if (s.diameter != null)       setDiameter(s.diameter)
    if (s.organicSizeKey != null) setOrganicSizeKey(s.organicSizeKey)
    setGlasKleur(s.glasKleur)
    if (s.directLight)   setDirectLight(s.directLight as LightConfig)
    if (s.indirectLight) setIndirectLight(s.indirectLight as LightConfig)
    setSelectedOptions(s.selectedOptions)
    if (s.optionSubChoices) setOptionSubChoices(s.optionSubChoices)
    if (s.shape === 'op-aanvraag' && aiImageFile) { opAanvraagFileRef.current = aiImageFile; setOpAanvraagFile(aiImageFile) }
    // Sol is leverbaar vanaf SOL_MIN_DIAMETER; een AI-voorstel zonder of met een
    // te kleine diameter start op de ondergrens.
    if (s.shape === 'sol') setDiameter(Math.max(SOL_MIN_DIAMETER, s.diameter ?? SOL_MIN_DIAMETER))
    if (s.shape === 'sol' || s.shape === 'luna') {
      initSolLunaDefaults(s.indirectLight?.type as LightType | null)
    }
    setWizardMode('configuring')
    setStep(1)
  }, [initSolLunaDefaults])

  // Danish Oval: een lichtbaan rondom vervalt als de spiegel kleiner dan 70 x 70 cm wordt
  useEffect(() => {
    if (directLight.position === 'rondom' && danishOvalRondomTeKlein(shape, width, height)) setDirectLight(DEFAULT_LIGHT)
  }, [shape, width, height, directLight.position])

  function isStep1Valid(): boolean {
    if (!shape) return false
    if (shape === 'rechthoek' || shape === 'op-aanvraag' || shape === 'rounded-rect' || shape === 'ovaal' || shape === 'arc' || shape === 'danish-oval') {
      const { min, max } = RECHTHOEK_CONSTRAINTS
      return width >= min && width <= max && height >= min && height <= max
    }
    if (shape === 'elips') {
      const lo = Math.min(width, height)
      const hi = Math.max(width, height)
      return lo >= 40 && hi <= 200 && lo > 0
    }
    if (shape === 'rond') return diameter !== null
    if (shape === 'organic') return organicSizeKey !== null
    if (shape === 'sol') return (
      diameter !== null && !solDiameterTeKlein(diameter) && solMeubelHoogte > 0 && solOnderkant >= 0 &&
      !solLunaExceedsMax(computeSolMainPiece(diameter, solMeubelHoogte, solOnderkant))
    )
    if (shape === 'luna') return (
      diameter !== null &&
      lunaMeubelHoogte > 0 &&
      lunaOnderkant >= 0 &&
      lunaAfstand >= 0 &&
      lunaAfstand < (diameter ?? 0) / 2 &&
      !solLunaExceedsMax(computeLunaMainPiece(diameter, lunaMeubelHoogte, lunaOnderkant, lunaAfstand))
    )
    return false
  }

  function isStep2Valid(): boolean {
    if (directLight.position === 'rondom' && danishOvalRondomTeKlein(shape, width, height)) return false
    if (directLight.position !== 'geen' && !directLight.type) return false
    if (indirectLight.position !== 'geen' && !indirectLight.type) return false
    if (directLight.position !== 'geen' && directLight.type && !directLight.control) return false
    if (indirectLight.position !== 'geen' && indirectLight.type && !indirectLight.control) return false
    return true
  }

  function isStep3Valid(): boolean {
    return selectedOptions.every((id) => {
      const opt = EXTRA_OPTIONS.find((o) => o.id === id)
      if (id === KRAANGAT_OPTIE_ID && !isValidKraangatDiameter(optionSubChoices[KRAANGAT_DIAMETER_KEY])) return false
      if (!opt?.subChoices) return true
      return !!optionSubChoices[id]
    })
  }

  async function uploadAttachment(): Promise<string | null> {
    const gekozenBestand = shape === 'op-aanvraag' ? opAanvraagFileRef.current : schunineZijdenFileRef.current
    if (!gekozenBestand) return existingAttachmentUrl
    const fileToUpload = await comprimeerAfbeelding(gekozenBestand)
    const supabase = createClient()
    const ext = fileToUpload.name.split('.').pop() ?? 'bin'
    const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
    const { error: uploadError } = await supabase.storage
      .from('attachments')
      .upload(path, fileToUpload, { upsert: false })
    if (uploadError) {
      // Stil doorgaan zou een bestelling zonder verplichte schets opleveren
      // (audit U5) — fout tonen zodat de gebruiker opnieuw kan proberen
      console.error('[upload] Supabase Storage fout:', uploadError)
      throw new Error('Uploaden van de bijlage is mislukt. Probeer het opnieuw.')
    }
    const { data: urlData } = supabase.storage.from('attachments').getPublicUrl(path)
    return urlData.publicUrl
  }

  // ── Draft-persistentie (audit U1): F5 of tab-sluiten = configuratie kwijt ──
  // Debounced naar localStorage; herstel-banner bij terugkomst.
  const [draftAvailable, setDraftAvailable] = useState(false)

  useEffect(() => {
    if (isEditing) return
    const draft = loadDraft()
    if (draft?.type !== 'maatwerk' || !draft.data?.shape) return
    if (resumeDraft) {
      // Via de typekeuze al bevestigd: direct herstellen, geen tweede banner
      restoreDraft()
    } else {
      setDraftAvailable(true)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (isEditing || wizardMode !== 'configuring' || !shape) return
    const t = setTimeout(() => {
      saveDraft('maatwerk', {
        shape, step, width, height, diameter, organicSizeKey, glasKleur,
        solMeubelHoogte, solOnderkant, lunaMeubelHoogte, lunaOnderkant, lunaAfstand, lunaMuurZijde,
        directLight, indirectLight, selectedOptions, optionSubChoices, projectName, reference, quantity, mmsQuantity,
      })
    }, 800)
    return () => clearTimeout(t)
  }, [isEditing, wizardMode, shape, step, width, height, diameter, organicSizeKey, glasKleur,
      solMeubelHoogte, solOnderkant, lunaMeubelHoogte, lunaOnderkant, lunaAfstand, lunaMuurZijde,
      directLight, indirectLight, selectedOptions, optionSubChoices, projectName, reference, quantity, mmsQuantity])

  const clearDraft = () => {
    clearSharedDraft()
    losseBeeldenKlaar()
    setDraftAvailable(false)
  }

  const restoreDraft = () => {
    try {
      const draft = loadDraft()
      if (draft?.type !== 'maatwerk') return
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const d = draft.data as Record<string, any>
      setShape(d.shape ?? null); setStep(d.step ?? 1)
      setWidth(d.width ?? 80); setHeight(d.height ?? 60)
      setDiameter(d.diameter ?? 60); setOrganicSizeKey(d.organicSizeKey ?? '60x40')
      setGlasKleur(d.glasKleur ?? 'helder')
      setSolMeubelHoogte(d.solMeubelHoogte ?? 35); setSolOnderkant(d.solOnderkant ?? 15)
      setLunaMeubelHoogte(d.lunaMeubelHoogte ?? 35); setLunaOnderkant(d.lunaOnderkant ?? 15)
      setLunaAfstand(d.lunaAfstand ?? 20); setLunaMuurZijde(d.lunaMuurZijde ?? 'links')
      setDirectLight(d.directLight ?? DEFAULT_LIGHT); setIndirectLight(d.indirectLight ?? DEFAULT_LIGHT)
      setSelectedOptions(d.selectedOptions ?? []); setOptionSubChoices(d.optionSubChoices ?? {})
      setProjectName(d.projectName ?? ''); setReference(d.reference ?? ''); setQuantity(d.quantity ?? 1)
      setMmsQuantity(d.mmsQuantity ?? 0)
      setWizardMode('configuring')
      setDraftAvailable(false)
    } catch {
      clearDraft()
    }
  }

  // Meerprijs bij de keuzeknop: het verschil tussen de prijs mét die keuze en de prijs nu
  type PrijsStaat = Parameters<typeof calcTotalPrice>[0]
  const meerprijs = (wijziging: Partial<PrijsStaat>): number => {
    if (!shape || isPrijsOpAanvraag(shape)) return 0
    const nu: PrijsStaat = {
      shape, width, height, diameter, organicSizeKey, glasKleur, solMeubelHoogte, solOnderkant, lunaMeubelHoogte,
      directPosition: directLight.position, directType: directLight.type,
      indirectPosition: indirectLight.position, indirectType: indirectLight.type,
      lightControl: directLight.control ?? indirectLight.control,
      selectedOptions, optionSubChoices,
    }
    const verschil = calcTotalPrice({ ...nu, ...wijziging }) - calcTotalPrice(nu)
    return Math.round(verschil * (isInternational ? 1.05 : 1))
  }

  // Eén gedeelde volgende-stap-handler voor desktop én mobiel — de
  // verwarming-autoselectie voor Sol/Luna mag nooit per device verschillen
  // (audit U4: mobiel sloeg deze over → andere prijs dan desktop)
  const goNext = () => {
    if (step === 2 && (shape === 'sol' || shape === 'luna') && indirectLight.position !== 'geen' && !selectedOptions.includes('verwarming')) {
      setSelectedOptions(prev => [...prev, 'verwarming'])
    }
    setStep(step + 1)
  }

  // Stap 0 bestaat niet — "Vorm wijzigen" vanuit de samenvatting moet terug
  // naar de vormkiezer i.p.v. een lege stap te tonen (audit U3)
  const goToStep = (s: number) => {
    if (s === 0) {
      setShape(null)
      setWizardMode('manual')
    } else {
      setStep(s)
    }
  }

  // nieuwProject: opslaan als eerste regel van een project, om er daarna een product aan toe te voegen
  const handleSave = useCallback(async (nieuwProject?: unknown) => {
    if (!shape || !projectName.trim()) return
    let nieuwProjectId: string | null = null
    setSaving(true)
    setSaveError(null)
    try {
      const attachmentUrl = await uploadAttachment()
      const payload = {
        shape, width, height, diameter, organicSizeKey, glasKleur,
        directLight, indirectLight, selectedOptions, optionSubChoices,
        projectName: projectName.trim(),
        reference: reference.trim(),
        description: '',
        quantity,
        mmsQuantity,
        status: 'saved' as const,
        attachmentUrl,
        solMeubelHoogte,
        solOnderkant,
        lunaMeubelHoogte,
        lunaOnderkant,
        lunaAfstand,
        lunaMuurZijde,
      }
      if (isEditing && initialConfig) {
        await updateConfiguration({ ...payload, visualisationIds: losseBeelden(), configId: initialConfig.id })
      } else {
        nieuwProjectId = (await saveConfiguration({ ...payload, visualisationIds: losseBeelden(), projectId: project?.id ?? null, nieuwProject: !project && (nieuwProject === true || nieuwProjectActief()) })).projectId
        nieuwProjectKlaar()
      }
      setSaved(true)
      clearDraft()
      // Een regel van een project gaat terug naar het project, een losse configuratie naar de lijst
      router.push(project ? `/projecten/${project.id}` : nieuwProjectId ? `/projecten/${nieuwProjectId}` : '/configuraties')
      // background: sidebar/dashboard counts bijwerken
      queryClient.invalidateQueries({ queryKey: ['sidebar'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      // milestones fire-and-forget (navigatie is al gestart)
      if (!isInternational) {
        checkAndAwardMilestones().catch(console.error)
      }
    } catch (e) {
      console.error(e)
      setSaveError(foutTekst(e, 'Opslaan mislukt'))
      setSaving(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, width, height, diameter, organicSizeKey, glasKleur, directLight, indirectLight, selectedOptions, optionSubChoices, projectName, reference, quantity, mmsQuantity, isEditing, initialConfig, isInternational, router])

  const handleOrder = useCallback(async ({ quantity: qty, notes, discount }: {
    quantity: number
    notes: string
    discount: { id: string; type: 'pct' | 'fixed'; value: number; useType: 'single' | 'per_user' } | null
  }) => {
    if (!shape || !projectName.trim()) return
    setQuantity(qty)
    setSaving(true)
    try {
      const attachmentUrl = await uploadAttachment()

      const result = await placeOrder({
        shape, width, height, diameter, organicSizeKey, glasKleur,
        directLight, indirectLight, selectedOptions, optionSubChoices,
        projectName: projectName.trim(),
        reference: reference.trim(),
        description: notes.trim(),
        quantity: qty,
        attachmentUrl,
        discountCodeId: discount?.id ?? null,
        discountType: discount?.type ?? null,
        discountValue: discount?.value ?? null,
        discountUseType: discount?.useType ?? null,
        solMeubelHoogte,
        solOnderkant,
        lunaMeubelHoogte,
        lunaOnderkant,
        lunaAfstand,
        lunaMuurZijde,
      })
      setOrderResult(result)
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      queryClient.invalidateQueries({ queryKey: ['sidebar'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['looox-circle'] })
      // milestones na het tonen van de bevestiging
      checkAndAwardMilestones().then(awarded => {
        if (awarded.length > 0) setNewMilestones(awarded)
      }).catch(console.error)
    } catch (e) {
      console.error(e)
      setSaving(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, width, height, diameter, organicSizeKey, glasKleur, directLight, indirectLight, selectedOptions, optionSubChoices, projectName, reference, router])

  if (newMilestones.length > 0) {
    const celebrationMilestones = newMilestones.map(m => ({ ...m, done: true }))
    return (
      <MilestoneCelebration
        milestones={celebrationMilestones}
        skipStorage
        onDone={() => {
          setNewMilestones([])
          if (!orderResult) router.push('/configuraties')
        }}
      />
    )
  }

  if (orderResult) {
    return (
      <div className="flex items-center justify-center min-h-[80vh] px-4 py-8">
        <div className="max-w-md w-full space-y-4">
          {/* Checkmark + titel */}
          <div className="text-center">
            <div className="relative w-20 h-20 mx-auto mb-5">
              <div className="absolute inset-0 rounded-full bg-lx-panel-bg/50 animate-ping" style={{ animationDuration: '1.5s', animationIterationCount: 1 }} />
              <div className="relative w-20 h-20 rounded-full bg-lx-icon-bg flex items-center justify-center">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" stroke="var(--lx-cta)" strokeWidth="2.5"
                    strokeDasharray="28" strokeDashoffset="0"
                    style={{ animation: 'drawCheck 0.4s ease-out 0.3s both' }}
                  />
                </svg>
              </div>
            </div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-lx-text-secondary mb-1">
              {isPrijsOpAanvraag(shape) ? 'Offerte aangevraagd' : 'Bestelling geplaatst'}
            </p>
            <h2 className="text-[24px] font-bold text-lx-text-primary mb-2">{projectName}</h2>
            <p className="text-[13.5px] text-lx-text-secondary leading-relaxed max-w-sm mx-auto">
              {isPrijsOpAanvraag(shape)
                ? 'Je aanvraag is ontvangen. We streven ernaar om binnen 1 werkdag contact op te nemen. Productietijd is 4 tot 6 weken na bevestiging.'
                : 'Je bestelling is ontvangen. We streven ernaar om binnen 1 werkdag een orderbevestiging te sturen. Productietijd is 4 tot 6 weken.'}
            </p>
          </div>

          {/* Ordernummer card */}
          <div className="bg-white rounded-2xl border border-black/8 shadow-sm px-6 py-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[11px] text-lx-text-secondary font-medium uppercase tracking-wide mb-0.5">
                {isPrijsOpAanvraag(shape) ? 'Offertenummer' : 'Bestelnummer'}
              </p>
                <p className="text-[22px] font-bold text-lx-text-primary tracking-wide font-mono">{orderResult.orderNumber}</p>
              </div>
              <span className="px-3 py-1.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11.5px] font-semibold">
                In behandeling
              </span>
            </div>
            <div className="border-t border-lx-divider pt-4 space-y-2">
              <div className="flex justify-between text-[13px]">
                <span className="text-lx-text-secondary">Project</span>
                <span className="text-lx-text-primary font-medium">{projectName}</span>
              </div>
              {reference && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-lx-text-secondary">Referentie</span>
                  <span className="text-lx-text-primary font-medium">{reference}</span>
                </div>
              )}
              <div className="flex justify-between text-[13px]">
                <span className="text-lx-text-secondary">Aantal</span>
                <span className="text-lx-text-primary font-medium">{quantity}×</span>
              </div>
            </div>
          </div>

          {/* Knoppen */}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => router.push('/bestellingen')}
              className="flex-1 h-11 rounded-xl bg-lx-cta text-white text-[13.5px] font-semibold hover:bg-lx-cta-hover transition-colors"
            >
              {isPrijsOpAanvraag(shape) ? 'Mijn offertes' : 'Mijn bestellingen'}
            </button>
            <button
              onClick={() => {
                setOrderResult(null)
                setShape(null)
                setWizardMode('selecting')
                setStep(1)
                setWidth(80); setHeight(60); setDiameter(60); setOrganicSizeKey('60x40'); setGlasKleur('helder')
                setDirectLight(DEFAULT_LIGHT); setIndirectLight(DEFAULT_LIGHT)
                setSelectedOptions([]); setOptionSubChoices({})
                setProjectName(''); setReference(''); setQuantity(1); setMmsQuantity(0)
                setSaving(false); setSaved(false)
              }}
              className="flex-1 h-11 rounded-xl border border-black/12 text-lx-text-secondary text-[13.5px] font-semibold hover:bg-lx-panel-bg transition-colors cursor-pointer"
            >
              Nieuwe spiegel
            </button>
          </div>
        </div>
        <style>{`
          @keyframes drawCheck {
            from { stroke-dashoffset: 28; }
            to   { stroke-dashoffset: 0; }
          }
        `}</style>
      </div>
    )
  }

  if (saved) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center space-y-3">
          <div className="w-14 h-14 rounded-full bg-lx-panel-bg flex items-center justify-center mx-auto">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--lx-cta)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
          <p className="text-[16px] font-semibold text-lx-text-primary">Configuratie opgeslagen</p>
          <p className="text-[13px] text-lx-text-secondary">Je wordt doorgestuurd…</p>
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Herstel-banner: niet-opgeslagen configuratie gevonden (audit U1) */}
      {draftAvailable && wizardMode === 'selecting' && (
        <div className="fixed inset-x-0 top-0 z-[60] flex justify-center p-3 pointer-events-none">
          <div className="pointer-events-auto bg-lx-text-primary text-white rounded-2xl shadow-lg px-5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 max-w-xl">
            <p className="text-[13px] font-medium">
              Je hebt een niet-opgeslagen configuratie. Wil je verdergaan waar je was gebleven?
            </p>
            <div className="flex gap-2">
              <button
                onClick={restoreDraft}
                className="px-3.5 h-8 rounded-lg bg-white text-lx-text-primary text-[12.5px] font-semibold hover:bg-white/90 transition-colors"
              >
                Verdergaan
              </button>
              <button
                onClick={clearDraft}
                className="px-3.5 h-8 rounded-lg border border-white/30 text-white text-[12.5px] font-semibold hover:bg-white/10 transition-colors"
              >
                Opnieuw beginnen
              </button>
            </div>
          </div>
        </div>
      )}
      {wizardMode === 'selecting' && !isEditing && (
        <ModeSelector
          onSelectManual={() => setWizardMode('manual')}
          onSelectAI={() => setWizardMode('ai-intake')}
          onClose={() => { setWizardMode('configuring'); router.push('/configuraties') }}
        />
      )}
      {wizardMode === 'manual' && !shape && !isEditing && (
        <ShapePicker
          onSelect={(s) => { handleShapeSelect(s); setWizardMode('configuring') }}
          onClose={() => setWizardMode('selecting')}
        />
      )}
      {wizardMode === 'ai-intake' && (
        <AIIntake onConfirm={handleAIConfirm} onBack={() => setWizardMode('selecting')} />
      )}

      <div className="px-4 sm:px-6 py-6 max-w-[1100px] mx-auto pb-24 lg:pb-6">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <Link href="/dashboard" className="text-lx-text-secondary hover:text-lx-text-primary transition-colors">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 18-6-6 6-6"/>
            </svg>
          </Link>
          <div>
            <h1 className="text-[18px] font-bold text-lx-text-primary leading-tight">{isEditing ? 'Configuratie bewerken' : 'Nieuwe spiegel'}</h1>
            {shape && (
              <button onClick={() => { setShape(null); setWizardMode('manual') }} className="text-[12px] text-lx-cta hover:underline font-medium">
                Vorm wijzigen
              </button>
            )}
          </div>
        </div>

        {/* Step indicator */}
        {shape && (
          <div className="flex items-center gap-1 mb-7 overflow-x-auto pb-1">
            {STEPS.map((s, i) => {
              const num = i + 1
              const isActive = step === num
              const isDone = step > num
              return (
                <div key={num} className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={() => isDone && setStep(num)}
                    disabled={!isDone}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold transition-all ${
                      isActive ? 'bg-lx-cta text-white'
                        : isDone ? 'bg-lx-panel-bg text-lx-cta hover:bg-lx-panel-bg/70 cursor-pointer'
                        : 'bg-white/70 text-lx-text-secondary cursor-default'
                    }`}
                  >
                    <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 ${
                      isActive ? 'bg-white/20 text-white' : isDone ? 'bg-lx-cta text-white' : 'bg-black/10 text-lx-text-secondary'
                    }`}>
                      {isDone ? (
                        <svg width="8" height="8" viewBox="0 0 10 10" fill="none">
                          <polyline points="2,5 4.5,7.5 8.5,2.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      ) : num}
                    </span>
                    <span className="hidden sm:inline">{s.label}</span>
                    <span className="sm:hidden">{num}</span>
                  </button>
                  {i < STEPS.length - 1 && (
                    <div className={`w-4 h-px ${step > num ? 'bg-lx-panel-bg' : 'bg-black/10'}`} />
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Two-column layout */}
        {shape && (
          <div className="flex flex-col lg:flex-row gap-6">
            {/* Left: step content */}
            <div className="flex-1 min-w-0">
              {/* Vaste hoogte tot onderaan het scherm: de knoppen staan zo altijd op dezelfde plek, ook als een keuze een blok openklapt */}
              <div className={`bg-white rounded-2xl shadow-sm border border-black/8 p-6 ${step < 4 ? 'lg:min-h-[calc(100dvh-182px)] flex flex-col' : ''}`}>
                <h2 className="text-[16px] font-bold text-lx-text-primary mb-5">
                  {step === 1 && 'Afmeting'}
                  {step === 2 && 'Verlichting'}
                  {step === 3 && 'Extra opties'}
                  {step === 4 && 'Controleer & sla op'}
                </h2>

                {step === 1 && (
                  <StepAfmeting
                    shape={shape} width={width} height={height}
                    diameter={diameter} organicSizeKey={organicSizeKey}
                    glasKleur={glasKleur}
                    glasMeerprijs={(k) => meerprijs({ glasKleur: k })}
                    solMeubelHoogte={solMeubelHoogte}
                    solOnderkant={solOnderkant}
                    lunaMeubelHoogte={lunaMeubelHoogte}
                    lunaOnderkant={lunaOnderkant}
                    lunaAfstand={lunaAfstand}
                    lunaMuurZijde={lunaMuurZijde}
                    onChange={(updates) => {
                      if (updates.width !== undefined) setWidth(updates.width)
                      if (updates.height !== undefined) setHeight(updates.height)
                      if (updates.diameter !== undefined) setDiameter(updates.diameter)
                      if (updates.organicSizeKey !== undefined) setOrganicSizeKey(updates.organicSizeKey)
                      if (updates.glasKleur !== undefined) setGlasKleur(updates.glasKleur)
                      if (updates.solMeubelHoogte !== undefined) setSolMeubelHoogte(updates.solMeubelHoogte)
                      if (updates.solOnderkant !== undefined) setSolOnderkant(updates.solOnderkant)
                      if (updates.lunaMeubelHoogte !== undefined) setLunaMeubelHoogte(updates.lunaMeubelHoogte)
                      if (updates.lunaOnderkant !== undefined) setLunaOnderkant(updates.lunaOnderkant)
                      if (updates.lunaAfstand !== undefined) setLunaAfstand(updates.lunaAfstand)
                      if (updates.lunaMuurZijde !== undefined) setLunaMuurZijde(updates.lunaMuurZijde)
                    }}
                  />
                )}

                {step === 2 && (
                  <StepVerlichting
                    shape={shape}
                    width={width}
                    height={height}
                    directLight={directLight}
                    indirectLight={indirectLight}
                    onDirectChange={(updates) => setDirectLight(prev => ({ ...prev, ...updates }))}
                    onIndirectChange={(updates) => setIndirectLight(prev => ({ ...prev, ...updates }))}
                    controlTooltips={controlTooltips}
                    meerprijs={(w) => meerprijs({
                      ...(w.directPosition !== undefined && { directPosition: w.directPosition }),
                      ...(w.indirectPosition !== undefined && { indirectPosition: w.indirectPosition }),
                      ...(w.type !== undefined && { directType: w.type, indirectType: w.type }),
                    })}
                    isInternational={isInternational}
                  />
                )}

                {step === 3 && (
                  <StepOpties
                    shape={shape}
                    width={width}
                    height={height}
                    diameter={diameter}
                    organicSizeKey={organicSizeKey}
                    glasKleur={glasKleur}
                    selectedOptions={selectedOptions}
                    onChange={setSelectedOptions}
                    optionSubChoices={optionSubChoices}
                    onSubChoiceChange={(id, val) => setOptionSubChoices(prev => ({ ...prev, [id]: val }))}
                    optionTooltips={optionTooltips}
                    isInternational={isInternational}
                    indirectPosition={indirectLight.position}
                    solOnderkant={solOnderkant}
                    lunaOnderkant={lunaOnderkant}
                    lunaMeubelHoogte={lunaMeubelHoogte}
                    lightControl={directLight.control ?? indirectLight.control}
                  />
                )}

                {step === 4 && (
                  <>
                    <StepSamenvatting
                      shape={shape} width={width} height={height}
                      diameter={diameter} organicSizeKey={organicSizeKey}
                      glasKleur={glasKleur}
                      solMeubelHoogte={solMeubelHoogte}
                      solOnderkant={solOnderkant}
                      lunaMeubelHoogte={lunaMeubelHoogte}
                      lunaOnderkant={lunaOnderkant}
                      lunaAfstand={lunaAfstand}
                      lunaMuurZijde={lunaMuurZijde}
                      directLight={directLight} indirectLight={indirectLight}
                      selectedOptions={selectedOptions}
                      optionSubChoices={optionSubChoices}
                      projectName={projectName} reference={reference}
                      projectVast={!!project}
                      quantity={quantity}
                      mmsQuantity={mmsQuantity}
                      saving={saving}
                      schunineZijdenFile={schunineZijdenFile}
                      opAanvraagFile={opAanvraagFile}
                      existingAttachmentUrl={existingAttachmentUrl}
                      isInternational={isInternational}
                      korting={korting}
                      onProjectNameChange={setProjectName}
                      onReferenceChange={setReference}
                      onQuantityChange={setQuantity}
                      onMmsQuantityChange={setMmsQuantity}
                      onSchunineZijdenFileChange={(f) => { schunineZijdenFileRef.current = f; setSchunineZijdenFile(f) }}
                      onOpAanvraagFileChange={(f) => { opAanvraagFileRef.current = f; setOpAanvraagFile(f) }}
                      onGoToStep={goToStep}
                      onSave={() => handleSave()}
                      onSaveProject={!project && !isEditing ? () => handleSave(true) : undefined}
                      isEditing={isEditing}
                      onOrder={handleOrder}
                      canOrder={canOrder}
                    />
                    {saveError && (
                      <div className="mt-3 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-[12.5px] text-red-600 font-medium">
                        {saveError}
                      </div>
                    )}
                  </>
                )}

                {/* Navigation */}
                {step < 4 && (
                  <>
                  {step === 1 && (() => {
                    const m = shape === 'sol' && diameter != null
                      ? computeSolMainPiece(diameter, solMeubelHoogte, solOnderkant)
                      : shape === 'luna' && diameter != null
                      ? computeLunaMainPiece(diameter, lunaMeubelHoogte, lunaOnderkant, lunaAfstand)
                      : null
                    return m && solLunaExceedsMax(m) ? (
                      <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3">
                        <p className="text-[12.5px] text-amber-800 leading-relaxed">
                          Deze spiegel is te groot om te produceren: zowel de breedte ({m.breedte} cm) als de hoogte ({m.hoogte} cm) is groter dan 150 cm. Plaats het meubel hoger of kies een kleinere maat, zodat de breedte óf de hoogte onder 150 cm komt.
                        </p>
                      </div>
                    ) : null
                  })()}
                  <div className="h-8 flex-shrink-0" aria-hidden="true" />
                  <div className="flex justify-between mt-auto pt-5 pb-4 -mb-4 border-t border-lx-divider lg:sticky lg:bottom-0 bg-white z-10">
                    <button
                      onClick={() => step > 1 ? setStep(step - 1) : (setShape(null), setWizardMode('manual'))}
                      className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-[13px] font-semibold text-lx-text-secondary hover:text-lx-text-primary hover:bg-lx-panel-bg transition-all"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m15 18-6-6 6-6"/>
                      </svg>
                      {step === 1 ? 'Vorm wijzigen' : 'Terug'}
                    </button>
                    <button
                      onClick={goNext}
                      disabled={
                        (step === 1 && !isStep1Valid()) ||
                        (step === 2 && !isStep2Valid()) ||
                        (step === 3 && !isStep3Valid())
                      }
                      className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-[13px] font-semibold bg-lx-cta text-white hover:bg-lx-cta-hover disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                    >
                      Volgende: {STEPS[step]?.label}
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m9 18 6-6-6-6"/>
                      </svg>
                    </button>
                  </div>
                  </>
                )}
              </div>
            </div>

            {/* Right: price panel */}
            <div className="hidden lg:block w-72 xl:w-80 flex-shrink-0">
              <PricePanel
                shape={shape} width={width} height={height}
                diameter={diameter} organicSizeKey={organicSizeKey}
                glasKleur={glasKleur}
                directLight={directLight} indirectLight={indirectLight}
                selectedOptions={selectedOptions}
                optionSubChoices={optionSubChoices}
                isInternational={isInternational}
                korting={korting}
                magInkoopZien={magInkoopZien}
                solMeubelHoogte={solMeubelHoogte}
                solOnderkant={solOnderkant}
                lunaMeubelHoogte={lunaMeubelHoogte}
                lunaOnderkant={lunaOnderkant}
                lunaAfstandLinks={lunaMuurZijde === 'links' ? lunaAfstand : 0}
                lunaAfstandRechts={lunaMuurZijde === 'rechts' ? lunaAfstand : 0}
              />
            </div>
          </div>
        )}

        {/* Mobile sticky price bar */}
        {shape && (
          <MobilePriceBar
            shape={shape} width={width} height={height}
            diameter={diameter} organicSizeKey={organicSizeKey}
            glasKleur={glasKleur} lunaMeubelHoogte={lunaMeubelHoogte}
            directLight={directLight} indirectLight={indirectLight}
            selectedOptions={selectedOptions}
            optionSubChoices={optionSubChoices}
            isInternational={isInternational}
            step={step} isStep1Valid={step === 1 ? isStep1Valid() : step === 2 ? isStep2Valid() : isStep3Valid()}
            projectName={projectName} saving={saving}
            onNext={goNext}
            onSave={() => handleSave()}
          />
        )}
      </div>
    </>
  )
}
