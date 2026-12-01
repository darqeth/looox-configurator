import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isAdminOrSubAdmin } from '@/lib/company-utils'
import { buildOrderPDFResponse } from '../../_shared'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new NextResponse('Unauthorized', { status: 401 })

  // Beheerders van LoooX (admin en tussenbeheerder) mogen de order van elke klant
  // ophalen; voor alle anderen regelt RLS de toegang (eigen orders + bedrijfscollega's)
  const staff = await isAdminOrSubAdmin(supabase, user.id)
  const db = staff ? createAdminClient() : supabase

  const { data: order, error } = await db
    .from('orders')
    .select(`
      id,
      user_id,
      order_number,
      quantity,
      unit_price,
      total_price,
      status,
      notes,
      created_at,
      configurations (
        id,
        name,
        article_number,
        width,
        height,
        selected_options
      )
    `)
    .eq('configuration_id', id)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  if (error || !order) return new NextResponse('Not found', { status: 404 })

  // Kijkt een beheerder mee bij een klant, dan staan de gegevens en de korting van
  // de klant op de order en niet die van de beheerder
  if (staff && order.user_id && order.user_id !== user.id) {
    const { data: klant } = await db.from('profiles').select('email').eq('id', order.user_id).single()
    return buildOrderPDFResponse(db, order.user_id, klant?.email ?? '', order)
  }

  return buildOrderPDFResponse(supabase, user.id, user.email ?? '', order)
}
