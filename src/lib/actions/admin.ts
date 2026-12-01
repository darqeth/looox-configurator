'use server'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isAdmin, isAdminOrSubAdmin } from '@/lib/company-utils'
import { ensureCompanyMembership } from '@/lib/ensure-company'
import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache'
import { headers } from 'next/headers'
import { sendApprovalEmail, sendOrderStatusEmail, sendControleVereistEmail } from '@/lib/email'

export async function toggleInternational(userId: string, value: boolean): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdmin(supabase, user.id)) return
  await supabase.from('profiles').update({ is_international: value }).eq('id', userId)
  revalidatePath('/admin/gebruikers')
}

// Drie standen (epic EN/EN): de DB-trigger houdt is_groothandel gespiegeld.
// Bewust GEEN revalidatePath: dat laat de actie wachten op het hele
// opnieuw renderen van de gebruikerspagina (traag) en bevroor de modal.
// De client doet router.refresh() op de achtergrond.
export async function setConfiguratorAccess(userId: string, access: 'maatwerk' | 'beide' | 'project'): Promise<void> {
  if (!['maatwerk', 'beide', 'project'].includes(access)) throw new Error('Ongeldige stand')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdmin(supabase, user.id)) throw new Error('Geen toegang')
  const { error } = await supabase.from('profiles').update({ configurator_access: access }).eq('id', userId)
  if (error) throw new Error(error.message)
}

// Tailor-Made meubels per account (configurator 2.0). Geen revalidatePath, zie hierboven.
export async function setMeubelAccess(userId: string, value: boolean): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdmin(supabase, user.id)) throw new Error('Geen toegang')
  const { error } = await supabase.from('profiles').update({ meubel_access: value === true }).eq('id', userId)
  if (error) throw new Error(error.message)
}

export async function updateKorting(userId: string, korting: number): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdmin(supabase, user.id)) return
  await supabase.from('profiles').update({ korting: Math.min(100, Math.max(0, korting)) }).eq('id', userId)
  revalidatePath('/admin/gebruikers')
}

export async function updateApprovalStatus(userId: string, status: 'approved' | 'rejected'): Promise<void> {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  if (!await isAdmin(supabase, user.id)) return

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, email')
    .eq('id', userId)
    .single()

  await supabase
    .from('profiles')
    .update({ approval_status: status })
    .eq('id', userId)

  if (status === 'approved') {
    // Maak meteen het bedrijf + manager-lidmaatschap aan zodat de eerste/enige
    // persoon direct koppelbaar is en er rechten ingesteld kunnen worden
    // (voorheen gebeurde dit pas bij de eerste login).
    await ensureCompanyMembership(userId)
    if (profile?.email) {
      sendApprovalEmail({
        to: profile.email,
        name: profile.full_name ?? 'Gebruiker',
      }).catch(() => {})
    }
  }

  revalidatePath('/admin/gebruikers')
}

// Maakt handmatig het bedrijf + manager-lidmaatschap aan voor een reeds
// goedgekeurde gebruiker die wel een bedrijfsnaam heeft maar nog geen
// bedrijfskoppeling (bv. nog niet ingelogd). Geeft het company_id terug.
export async function createCompanyForUser(userId: string): Promise<{ success: boolean; companyId?: string; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdmin(supabase, user.id)) return { success: false, error: 'Geen toegang' }

  const companyId = await ensureCompanyMembership(userId)
  if (!companyId) return { success: false, error: 'Geen bedrijfsnaam op dit account om een bedrijf van te maken.' }

  revalidatePath('/admin/gebruikers')
  return { success: true, companyId }
}

export async function linkUserToCompany(
  userId: string,
  companyId: string,
  permissions?: {
    role?: 'manager' | 'member'
    can_order?: boolean
    can_configure?: boolean
    own_configs_only?: boolean
  }
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdmin(supabase, user.id)) return { success: false, error: 'Geen toegang' }

  const admin = createAdminClient()

  const perms = {
    role: permissions?.role ?? 'manager',
    can_order: permissions?.can_order ?? true,
    can_configure: permissions?.can_configure ?? true,
    own_configs_only: permissions?.own_configs_only ?? false,
  }

  // Haal bedrijfsnaam op om profiles.company synchroon te houden
  const { data: company } = await admin.from('companies').select('name').eq('id', companyId).single()
  const { error: profileError } = await admin
    .from('profiles')
    .update({ company_id: companyId, ...(company ? { company: company.name } : {}) })
    .eq('id', userId)
  if (profileError) return { success: false, error: profileError.message }

  const { data: existingMember } = await admin
    .from('company_members')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()

  if (existingMember) {
    const { error: updateError } = await admin
      .from('company_members')
      .update({ company_id: companyId, ...perms })
      .eq('user_id', userId)
    if (updateError) return { success: false, error: updateError.message }
  } else {
    const { error: insertError } = await admin
      .from('company_members')
      .insert({ company_id: companyId, user_id: userId, ...perms })
    if (insertError) return { success: false, error: insertError.message }
  }

  revalidatePath('/admin/gebruikers')
  return { success: true }
}

export async function updateMemberPermissions(
  userId: string,
  permissions: {
    role: 'manager' | 'member'
    can_order: boolean
    can_configure: boolean
    own_configs_only: boolean
  }
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdmin(supabase, user.id)) return { success: false, error: 'Geen toegang' }

  const admin = createAdminClient()
  const { error } = await admin.from('company_members').update(permissions).eq('user_id', userId)
  if (error) return { success: false, error: error.message }

  revalidatePath('/admin/gebruikers')
  return { success: true }
}

export async function deleteUser(userId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, error: 'Niet ingelogd.' }

  if (!await isAdmin(supabase, user.id)) return { success: false, error: 'Geen toegang.' }

  // Voorkom dat een admin zichzelf verwijdert
  if (userId === user.id) return { success: false, error: 'Je kunt jezelf niet verwijderen.' }

  const admin = createAdminClient()

  // Verwijder in volgorde (FK-afhankelijkheden)
  // Cascades vanuit profiles: user_milestones, login_streaks, company_members, company_invites.invited_by
  // Niet-cascaderende tabellen eerst handmatig verwijderen
  await admin.from('discount_code_uses').delete().eq('user_id', userId)
  await admin.from('configurations').delete().eq('user_id', userId)
  await admin.from('orders').delete().eq('user_id', userId)

  // Verwijder profile (cascades de rest)
  const { error: profileError } = await admin.from('profiles').delete().eq('id', userId)
  if (profileError) return { success: false, error: 'Verwijderen mislukt: ' + profileError.message }

  // Verwijder auth-gebruiker
  const { error: authError } = await admin.auth.admin.deleteUser(userId)
  if (authError) return { success: false, error: 'Auth verwijderen mislukt: ' + authError.message }

  revalidatePath('/admin/gebruikers')
  return { success: true }
}

async function getAppUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL
  const h = await headers()
  const host = h.get('host')
  const proto = h.get('x-forwarded-proto') ?? 'http'
  if (host) return `${proto}://${host}`
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3000'
}

export async function generatePasswordResetLink(email: string): Promise<{ link?: string; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Niet ingelogd.' }

  if (!await isAdmin(supabase, user.id)) return { error: 'Geen toegang.' }

  const appUrl = await getAppUrl()
  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.generateLink({
    type: 'recovery',
    email,
    options: { redirectTo: appUrl },
  })

  if (error || !data) return { error: error?.message ?? 'Link genereren mislukt.' }

  // Link naar onze eigen pagina; de code wordt pas verzilverd bij het opslaan van het nieuwe
  // wachtwoord, zodat een mailscanner of linkvoorbeeld hem niet opmaakt.
  return { link: `${appUrl}/login?reset=${encodeURIComponent(data.properties.hashed_token)}` }
}

export type OrderStatus = 'pending' | 'confirmed' | 'controle_vereist' | 'goedgekeurd' | 'afgekeurd' | 'in_production' | 'shipped' | 'delivered' | 'cancelled'

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdminOrSubAdmin(supabase, user.id)) return { success: false, error: 'Geen toegang' }

  // Lezen via de service-role client: een tussenbeheerder mag via RLS de order en het
  // profiel van een ander bedrijf niet zien, en dan bleef de statusmail achterwege.
  const admin = createAdminClient()

  // Haal order op voor e-mail (voor de update, zodat we user_id hebben)
  const { data: order } = await admin
    .from('orders')
    .select('order_number, user_id')
    .eq('id', orderId)
    .single()

  const { error } = await admin.from('orders').update({ status }).eq('id', orderId)
  if (error) return { success: false, error: error.message }

  revalidatePath('/admin/configuraties')
  revalidatePath('/bestellingen')

  // Status e-mail naar dealer (niet bij pending — dat is de initiële status)
  if (status !== 'pending' && order?.user_id) {
    const { data: profile } = await admin
      .from('profiles')
      .select('full_name, email')
      .eq('id', order.user_id)
      .single()

    if (profile?.email) {
      sendOrderStatusEmail({
        to: profile.email,
        name: profile.full_name ?? 'Gebruiker',
        orderNumber: order.order_number,
        status,
      }).catch(() => {})
    }
  }

  return { success: true }
}

export async function setControleVereist(
  orderId: string,
  drawings: { file_url: string; file_name: string }[],
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdminOrSubAdmin(supabase, user.id)) return { success: false, error: 'Geen toegang' }

  const adminClient = createAdminClient()

  const { data: order } = await adminClient
    .from('orders')
    .select('order_number, user_id')
    .eq('id', orderId)
    .single()

  if (!order) return { success: false, error: 'Bestelling niet gevonden' }

  // Fetch existing drawing IDs before inserting new ones
  const { data: existingDrawings } = await adminClient
    .from('order_drawings')
    .select('id')
    .eq('order_id', orderId)
  const existingIds = (existingDrawings ?? []).map(d => d.id)

  // Insert new drawings first — only delete old ones after all writes succeed
  if (drawings.length > 0) {
    const { error: insertError } = await adminClient.from('order_drawings').insert(
      drawings.map(d => ({ order_id: orderId, file_url: d.file_url, file_name: d.file_name }))
    )
    if (insertError) return { success: false, error: insertError.message }
  }

  const { error } = await adminClient
    .from('orders')
    .update({ status: 'controle_vereist', afkeur_reden: null })
    .eq('id', orderId)
  if (error) return { success: false, error: error.message }

  // Safe to delete old drawings now that new ones and status update are committed
  if (existingIds.length > 0) {
    await adminClient.from('order_drawings').delete().in('id', existingIds)
  }

  revalidatePath('/admin/configuraties')
  revalidatePath('/bestellingen')

  // Ook via de service-role client, zie updateOrderStatus
  const { data: profile } = await adminClient
    .from('profiles')
    .select('full_name, email')
    .eq('id', order.user_id)
    .single()

  if (profile?.email) {
    sendControleVereistEmail({
      to: profile.email,
      name: profile.full_name ?? 'Gebruiker',
      orderNumber: order.order_number,
      drawings,
    }).catch(() => {})
  }

  return { success: true }
}

export async function updateSubAdmin(
  userId: string,
  value: boolean,
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdmin(supabase, user.id)) return { success: false, error: 'Geen toegang' }
  if (userId === user.id) return { success: false, error: 'Kan jezelf niet wijzigen' }

  const admin = createAdminClient()
  const { error } = await admin.from('profiles').update({ is_sub_admin: value }).eq('id', userId)
  if (error) return { success: false, error: error.message }

  revalidatePath('/admin/gebruikers')
  return { success: true }
}

export async function updateSuperAdmin(
  userId: string,
  value: boolean,
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdmin(supabase, user.id)) return { success: false, error: 'Geen toegang' }
  if (userId === user.id) return { success: false, error: 'Kan jezelf niet wijzigen' }

  const admin = createAdminClient()
  const { error } = await admin.from('profiles').update({ is_admin: value }).eq('id', userId)
  if (error) return { success: false, error: error.message }

  revalidatePath('/admin/gebruikers')
  return { success: true }
}

export async function uploadDrawingFile(
  formData: FormData,
  orderId: string,
): Promise<{ url: string; fileName: string } | { error: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !await isAdminOrSubAdmin(supabase, user.id)) return { error: 'Geen toegang' }

  const file = formData.get('file') as File | null
  if (!file) return { error: 'Geen bestand' }

  const path = `${orderId}/${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`
  const adminClient = createAdminClient()
  const { error: uploadError } = await adminClient.storage
    .from('drawings')
    .upload(path, await file.arrayBuffer(), { contentType: 'application/pdf', upsert: false })

  if (uploadError) return { error: uploadError.message }

  const { data: { publicUrl } } = adminClient.storage.from('drawings').getPublicUrl(path)
  return { url: publicUrl, fileName: file.name }
}

// Tooltips wijzigen vrijwel nooit — cache ze 1 uur i.p.v. 2 queries per
// configurator-load. Save-actions invalideren via revalidateTag('tooltips').
// Admin-client: unstable_cache mag geen cookies lezen en de data is globaal.
const getExtraOptionTooltipsCached = unstable_cache(
  async (): Promise<Record<string, string>> => {
    const supabase = createAdminClient()
    const { data } = await supabase.from('extra_option_tooltips').select('id, tooltip_text')
    const result: Record<string, string> = {}
    for (const row of data ?? []) result[row.id] = row.tooltip_text
    return result
  },
  ['extra-option-tooltips'],
  { revalidate: 3600, tags: ['tooltips'] }
)

const getControlTooltipsCached = unstable_cache(
  async (): Promise<Record<string, string>> => {
    const supabase = createAdminClient()
    const { data } = await supabase.from('control_tooltips').select('id, tooltip_text')
    const result: Record<string, string> = {}
    for (const row of data ?? []) result[row.id] = row.tooltip_text
    return result
  },
  ['control-tooltips'],
  { revalidate: 3600, tags: ['tooltips'] }
)

export async function getExtraOptionTooltips(): Promise<Record<string, string>> {
  return getExtraOptionTooltipsCached()
}

export async function saveExtraOptionTooltip(id: string, text: string): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Niet ingelogd')
  if (!await isAdmin(supabase, user.id)) throw new Error('Geen toegang')
  await supabase.from('extra_option_tooltips').upsert({ id, tooltip_text: text.slice(0, 500), updated_at: new Date().toISOString() })
  revalidateTag('tooltips')
}

export async function getControlTooltips(): Promise<Record<string, string>> {
  return getControlTooltipsCached()
}

export async function saveControlTooltip(id: string, text: string): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Niet ingelogd')
  if (!await isAdmin(supabase, user.id)) throw new Error('Geen toegang')
  await supabase.from('control_tooltips').upsert({ id, tooltip_text: text.slice(0, 500), updated_at: new Date().toISOString() })
  revalidateTag('tooltips')
}
