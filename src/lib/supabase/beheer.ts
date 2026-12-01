import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from './admin'
import { isAdminOrSubAdmin } from '@/lib/company-utils'

/**
 * Client om gegevens van klanten te lezen. Beheerders van LoooX (admin en
 * tussenbeheerder) kijken bij alle klanten mee; RLS geeft een tussenbeheerder
 * alleen zijn eigen bedrijf, dus zij lezen via de service-role client. Voor alle
 * anderen blijft het de eigen client en regelt RLS de toegang.
 */
export async function leesClientVoor(supabase: SupabaseClient, userId: string): Promise<SupabaseClient> {
  return await isAdminOrSubAdmin(supabase, userId) ? createAdminClient() : supabase
}
