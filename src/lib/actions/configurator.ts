'use server'

import { createClient } from '@/lib/supabase/server'
import { isAdmin } from '@/lib/company-utils'
import { revalidatePath } from 'next/cache'
import { ShapeSlug, GlasKleur, LightType, calcTotalPrice, isPrijsOpAanvraag } from '@/lib/configurator-config'
import { DEFAULT_PRODUCT_ID, generateArticleNumber, buildSelectedOptionsJson, assertSolLunaMaat, assertKraangat, resolveStoredDims } from '@/lib/actions/configurator-helpers'
import { z } from 'zod'
import { bepaalProjectDoel, projectVelden, behoudKlant } from '@/lib/actions/project-helpers'
import { parseOrThrow, configInputSchema } from '@/lib/validation'

const saveConfigSchema = configInputSchema.extend({
  status: z.enum(['draft', 'saved']),
  /** Toevoegen aan een bestaand project (winkelmandje) */
  projectId: z.string().uuid().nullish(),
  /** Opslaan als eerste regel van een nieuw project */
  nieuwProject: z.boolean().optional(),
  /** Door het hulpje ingevuld: bestellen kan pas nadat de dealer de regel heeft nagelopen en opgeslagen */
  nalopen: z.boolean().optional(),
  aiNotities: z.array(z.string().max(200)).max(8).optional(),
})
const updateConfigSchema = saveConfigSchema.extend({
  configId: z.string().uuid(),
})

type LightConfig = {
  position: string
  type: LightType | null
  control: string | null
}

type SaveConfigInput = {
  shape: ShapeSlug
  width: number
  height: number
  diameter: number | null
  organicSizeKey: string | null
  glasKleur?: GlasKleur | null
  directLight: LightConfig
  indirectLight: LightConfig
  selectedOptions: string[]
  optionSubChoices?: Record<string, string>
  projectName: string
  reference: string
  description: string
  quantity: number
  mmsQuantity?: number
  status: 'draft' | 'saved'
  projectId?: string | null
  nieuwProject?: boolean
  nalopen?: boolean
  aiNotities?: string[]
  /** Sfeerbeelden die in de wizard zijn gemaakt, nog zonder configuratie */
  visualisationIds?: string[]
  attachmentUrl?: string | null
  solMeubelHoogte?: number
  solOnderkant?: number
  lunaMeubelHoogte?: number
  lunaOnderkant?: number
  lunaAfstand?: number
  lunaMuurZijde?: 'links' | 'rechts'
}


// Server-side poort (epic EN/EN): de standen zijn niet via de API te omzeilen.
async function assertConfiguratorAccess(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  type: 'maatwerk' | 'project',
) {
  const { data: profile } = await supabase
    .from('profiles').select('configurator_access').eq('id', userId).single()
  const access = profile?.configurator_access ?? 'maatwerk'
  const toegestaan = type === 'maatwerk'
    ? access === 'maatwerk' || access === 'beide'
    : access === 'project' || access === 'beide'
  if (!toegestaan) {
    throw new Error(type === 'maatwerk'
      ? 'Dit account heeft geen toegang tot de maatwerk-configurator'
      : 'Dit account heeft geen toegang tot de projectspiegel-configurator')
  }
}

/**
 * Een sfeerbeeld dat in de wizard is gemaakt hangt nog aan geen configuratie; zonder deze
 * koppeling komt het vinkje "Toon in consumentenofferte" nooit in de PDF terecht.
 */
async function koppelVisualisaties(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, configId: string, ids: unknown) {
  const geldig = (Array.isArray(ids) ? ids : []).filter((id): id is string => z.string().uuid().safeParse(id).success).slice(0, 20)
  if (geldig.length === 0) return
  const { error } = await supabase.from('visualisations').update({ configuration_id: configId })
    .in('id', geldig).eq('user_id', userId).is('configuration_id', null)
  if (error) console.error('[visualisatie-koppelen]', error.message)
}

export async function saveConfiguration(rawInput: SaveConfigInput): Promise<{ projectId: string | null }> {
  const input = parseOrThrow(saveConfigSchema, rawInput) as SaveConfigInput
  assertSolLunaMaat(input)
  assertKraangat(input)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Niet ingelogd')
  await assertConfiguratorAccess(supabase, user.id, 'maatwerk')

  const { data: profile } = await supabase.from('profiles').select('is_international').eq('id', user.id).single()
  const isInternational = profile?.is_international ?? false

  const calcPrice = calcTotalPrice({
    shape: input.shape,
    width: input.width,
    height: input.height,
    diameter: input.diameter,
    organicSizeKey: input.organicSizeKey,
    glasKleur: input.glasKleur,
    directPosition: input.directLight.position,
    directType: input.directLight.type,
    indirectPosition: input.indirectLight.position,
    indirectType: input.indirectLight.type,
    lightControl: input.directLight.control ?? input.indirectLight.control,
    selectedOptions: input.selectedOptions,
    optionSubChoices: input.optionSubChoices,
    // Zonder deze params valt de berekening terug op defaults en wijkt de
    // opgeslagen prijs af van wat de klant zag (audit C1)
    solMeubelHoogte: input.solMeubelHoogte,
    solOnderkant: input.solOnderkant,
    lunaMeubelHoogte: input.lunaMeubelHoogte,
  })
  // Spiegel op aanvraag heeft geen prijs vanuit de configurator — die volgt
  // pas na offerte. Sla dus 0 op i.p.v. een misleidende rechthoek-prijs.
  const totalPrice = isPrijsOpAanvraag(input.shape)
    ? 0
    : isInternational ? Math.round(calcPrice * 1.05) : calcPrice

  const selectedOptionsJson = {
    ...buildSelectedOptionsJson(input, { isInternational }),
    ...(input.nalopen && { nalopen: true, aiNotities: input.aiNotities ?? [] }),
  }

  // Project (winkelmandje): naam en referentie volgen dan het project
  const doel = await bepaalProjectDoel(supabase, { projectId: input.projectId, nieuwProject: input.nieuwProject, naam: input.projectName, referentie: input.reference })

  const { data: nieuw, error } = await supabase.from('configurations').insert({
    user_id: user.id,
    product_id: DEFAULT_PRODUCT_ID,
    name: doel?.naam ?? input.projectName,
    ...resolveStoredDims(input),
    selected_options: doel ? { ...selectedOptionsJson, ...projectVelden(doel) } : selectedOptionsJson,
    total_price: totalPrice.toString(),
    status: input.status,
    article_number: generateArticleNumber(),
    project_id: doel?.projectId ?? null,
  }).select('id').single()

  if (error) throw new Error(error.message)
  await koppelVisualisaties(supabase, user.id, nieuw.id, rawInput.visualisationIds)

  revalidatePath('/configuraties')
  revalidatePath('/dashboard')
  if (doel) revalidatePath(`/projecten/${doel.projectId}`)
  return { projectId: doel?.projectId ?? null }
}

export async function deleteConfiguration(configId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Niet ingelogd')

  // Geen .eq('user_id') filter: RLS bepaalt wie mag verwijderen (eigenaar,
  // manager binnen hetzelfde bedrijf, of admin). .select() maakt van een
  // door RLS geblokkeerde/niet-bestaande rij een expliciete fout i.p.v. stil falen.
  const { data, error } = await supabase
    .from('configurations')
    .delete()
    .eq('id', configId)
    .select('id')

  if (error) throw new Error(error.message)
  if (!data || data.length === 0) throw new Error('Configuratie niet gevonden of geen rechten om te verwijderen')

  revalidatePath('/configuraties')
  revalidatePath('/dashboard')
  revalidatePath('/looox-circle')
}

export async function adminDeleteConfiguration(configId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Niet ingelogd')

  if (!await isAdmin(supabase, user.id)) throw new Error('Geen toegang')

  const { error } = await supabase.from('configurations').delete().eq('id', configId)
  if (error) throw new Error(error.message)

  revalidatePath('/admin/configuraties')
  revalidatePath('/dashboard')
}

type UpdateConfigInput = SaveConfigInput & { configId: string }

export async function updateConfiguration(rawInput: UpdateConfigInput) {
  const input = parseOrThrow(updateConfigSchema, rawInput) as UpdateConfigInput
  assertSolLunaMaat(input)
  assertKraangat(input)

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Niet ingelogd')
  await assertConfiguratorAccess(supabase, user.id, 'maatwerk')

  const { data: profile } = await supabase.from('profiles').select('is_international').eq('id', user.id).single()
  const isInternational = profile?.is_international ?? false

  const calcPrice = calcTotalPrice({
    shape: input.shape,
    width: input.width,
    height: input.height,
    diameter: input.diameter,
    organicSizeKey: input.organicSizeKey,
    glasKleur: input.glasKleur,
    directPosition: input.directLight.position,
    directType: input.directLight.type,
    indirectPosition: input.indirectLight.position,
    indirectType: input.indirectLight.type,
    lightControl: input.directLight.control ?? input.indirectLight.control,
    selectedOptions: input.selectedOptions,
    optionSubChoices: input.optionSubChoices,
    // Zonder deze params valt de berekening terug op defaults en wijkt de
    // opgeslagen prijs af van wat de klant zag (audit C1)
    solMeubelHoogte: input.solMeubelHoogte,
    solOnderkant: input.solOnderkant,
    lunaMeubelHoogte: input.lunaMeubelHoogte,
  })
  // Spiegel op aanvraag heeft geen prijs vanuit de configurator — die volgt
  // pas na offerte. Sla dus 0 op i.p.v. een misleidende rechthoek-prijs.
  const totalPrice = isPrijsOpAanvraag(input.shape)
    ? 0
    : isInternational ? Math.round(calcPrice * 1.05) : calcPrice

  const selectedOptionsJson = buildSelectedOptionsJson(input, { isInternational })

  // Geen .eq('user_id') filter: RLS staat eigenaar én manager-binnen-bedrijf toe.
  // .select() zet een geblokkeerde/niet-bestaande rij om in een fout i.p.v. stil falen.
  const { data, error } = await supabase.from('configurations').update({
    name: input.projectName,
    ...resolveStoredDims(input),
    selected_options: { ...selectedOptionsJson, ...await behoudKlant(supabase, input.configId) },
    total_price: totalPrice.toString(),
    status: input.status,
    updated_at: new Date().toISOString(),
  }).eq('id', input.configId).select('id')

  if (error) throw new Error(error.message)
  if (!data || data.length === 0) throw new Error('Configuratie niet gevonden of geen rechten om op te slaan')
  await koppelVisualisaties(supabase, user.id, input.configId, (rawInput as { visualisationIds?: unknown }).visualisationIds)

  revalidatePath('/configuraties')
  revalidatePath('/dashboard')
  revalidatePath(`/configurator/${input.configId}`)
}

export async function updateProjectspiegelConfiguration(configId: string, input: SaveProjectspiegelInput) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Niet ingelogd')
  await assertConfiguratorAccess(supabase, user.id, 'project')

  const { calcBasisprijs, calcTotaal } = await import('@/lib/projectspiegel-config')
  const basisprijs = calcBasisprijs({
    lengte: input.lengte,
    hoogte: input.hoogte,
    glasdikte: input.glasdikte,
    ophanging: input.ophanging,
    verpakkingPerStuk: input.verpakkingPerStuk,
  })
  const totalPrice = calcTotaal(basisprijs, input.quantity)

  const selectedOptionsJson = {
    shape: 'projectspiegel' as const,
    glasdikte: input.glasdikte,
    ophanging: input.ophanging,
    voormonteren: input.voormonteren,
    verpakkingPerStuk: input.verpakkingPerStuk,
    quantity: input.quantity,
    reference: input.reference,
    description: '',
    diameter: null,
    organicSizeKey: null,
    glasKleur: 'helder',
    directLight: { position: 'geen', type: null, control: null },
    indirectLight: { position: 'geen', type: null, control: null },
    extras: [],
    optionSubChoices: {},
    attachmentUrl: null,
  }

  // Geen .eq('user_id') filter: RLS staat eigenaar én manager-binnen-bedrijf toe.
  const { data, error } = await supabase.from('configurations').update({
    name: input.projectName,
    width: input.lengte,
    height: input.hoogte,
    selected_options: { ...selectedOptionsJson, ...await behoudKlant(supabase, configId) },
    total_price: totalPrice.toString(),
    updated_at: new Date().toISOString(),
  }).eq('id', configId).select('id')

  if (error) throw new Error(error.message)
  if (!data || data.length === 0) throw new Error('Configuratie niet gevonden of geen rechten om op te slaan')

  revalidatePath('/configuraties')
  revalidatePath('/dashboard')
  revalidatePath(`/configurator/${configId}`)
}

export type SaveProjectspiegelInput = {
  lengte: number
  hoogte: number
  glasdikte: '4' | '5' | '6'
  ophanging: boolean
  voormonteren: boolean
  verpakkingPerStuk: boolean
  quantity: number
  projectName: string
  reference: string
  /** Toevoegen aan een bestaand project (winkelmandje) */
  projectId?: string | null
  /** Opslaan als eerste regel van een nieuw project */
  nieuwProject?: boolean
}

export async function saveProjectspiegelConfiguration(input: SaveProjectspiegelInput): Promise<{ projectId: string | null }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Niet ingelogd')
  await assertConfiguratorAccess(supabase, user.id, 'project')

  const { calcBasisprijs, calcTotaal } = await import('@/lib/projectspiegel-config')
  const basisprijs = calcBasisprijs({
    lengte: input.lengte,
    hoogte: input.hoogte,
    glasdikte: input.glasdikte,
    ophanging: input.ophanging,
    verpakkingPerStuk: input.verpakkingPerStuk,
  })
  const totalPrice = calcTotaal(basisprijs, input.quantity)

  const selectedOptionsJson = {
    shape: 'projectspiegel' as const,
    glasdikte: input.glasdikte,
    ophanging: input.ophanging,
    voormonteren: input.voormonteren,
    verpakkingPerStuk: input.verpakkingPerStuk,
    quantity: input.quantity,
    reference: input.reference,
    description: '',
    diameter: null,
    organicSizeKey: null,
    glasKleur: 'helder',
    directLight: { position: 'geen', type: null, control: null },
    indirectLight: { position: 'geen', type: null, control: null },
    extras: [],
    optionSubChoices: {},
    attachmentUrl: null,
  }

  const projectId = input.projectId && z.string().uuid().safeParse(input.projectId).success ? input.projectId : null
  const doel = await bepaalProjectDoel(supabase, { projectId, nieuwProject: input.nieuwProject === true, naam: input.projectName, referentie: input.reference })

  const { error } = await supabase.from('configurations').insert({
    user_id: user.id,
    product_id: DEFAULT_PRODUCT_ID,
    name: doel?.naam ?? input.projectName,
    width: input.lengte,
    height: input.hoogte,
    selected_options: doel ? { ...selectedOptionsJson, ...projectVelden(doel) } : selectedOptionsJson,
    total_price: totalPrice.toString(),
    status: 'saved',
    article_number: generateArticleNumber(),
    project_id: doel?.projectId ?? null,
  })

  if (error) throw new Error(error.message)

  revalidatePath('/configuraties')
  revalidatePath('/dashboard')
  if (doel) revalidatePath(`/projecten/${doel.projectId}`)
  return { projectId: doel?.projectId ?? null }
}
