import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { addDays, isDate, nowAR } from '@/lib/dates';
import { toAmount } from '@/lib/pets';
import { expireStale } from '@/lib/availability';

export const dynamic = 'force-dynamic';
const deny = () => NextResponse.json({ error: 'No autorizado' }, { status: 401 });

const FIELDS = 'id,pet_name,owner_name,phone,service,appt_date,appt_time,status,deposit_amount,paid_at,mp_payment_id';

/**
 * GET                -> turnos de hoy en adelante, días cerrados, servicios y `firstDate` (el turno más viejo)
 * GET ?month=YYYY-MM -> historial: turnos ya pasados de ese mes
 */
export async function GET(req: Request) {
  if (!(await isAdmin())) return deny();
  const month = new URL(req.url).searchParams.get('month');
  if (month !== null) return history(month);
  await expireStale(); // reservas de la vieja página pública que quedaron sin pagar
  const today = nowAR().date;
  const [appts, blocked, services, first] = await Promise.all([
    db().from('appointments').select(FIELDS)
      .gte('appt_date', today).in('status', ['confirmed', 'pending', 'refund_pending'])
      .order('appt_date').order('appt_time'),
    db().from('blocked_days').select('day,reason').gte('day', today).order('day'),
    db().from('services').select('name').eq('active', true).order('sort_order'),
    db().from('appointments').select('appt_date').in('status', ['confirmed', 'refund_pending']).order('appt_date').limit(1),
  ]);
  return NextResponse.json({
    appointments: appts.data ?? [], blocked: blocked.data ?? [], services: (services.data ?? []).map((s) => s.name),
    firstDate: first.data?.[0]?.appt_date ?? null,
  });
}

async function history(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json({ error: 'Mes inválido' }, { status: 400 });
  const from = `${month}-01`;
  const next = `${addDays(from, 31).slice(0, 7)}-01`; // primer día del mes siguiente
  const today = nowAR().date;
  const { data, error } = await db().from('appointments').select(FIELDS)
    .gte('appt_date', from).lt('appt_date', next < today ? next : today).in('status', ['confirmed', 'refund_pending'])
    .order('appt_date').order('appt_time');
  if (error) {
    console.error('[history]', error);
    return NextResponse.json({ error: 'No se pudo cargar el historial de turnos.' }, { status: 500 });
  }
  return NextResponse.json({ appointments: data });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return deny();
  const b = await req.json().catch(() => ({}));
  if (b.action === 'cancel' && typeof b.id === 'string') {
    await db().from('appointments').update({ status: 'cancelled' }).eq('id', b.id);
  } else if (b.action === 'deposit' && typeof b.id === 'string' && (b.amount === null || toAmount(b.amount))) {
    // amount: cuánto dejó de seña, o null si no dejó. deposit_amount sólo vale como pagado si hay paid_at.
    // Sólo turnos sin pago de Mercado Pago: a esos la seña la marca el propio pago.
    const { error } = await db().from('appointments')
      .update(b.amount === null ? { paid_at: null } : { deposit_amount: b.amount, paid_at: new Date().toISOString() })
      .eq('id', b.id).eq('status', 'confirmed').is('mp_payment_id', null);
    if (error) {
      console.error('[deposit]', error);
      return NextResponse.json({ error: 'No se pudo guardar la seña. Probá de nuevo.' }, { status: 500 });
    }
  } else if (b.action === 'block' && isDate(b.date)) {
    await db().from('blocked_days').upsert({ day: b.date, reason: String(b.reason ?? '').slice(0, 100) || null });
  } else if (b.action === 'unblock' && isDate(b.date)) {
    await db().from('blocked_days').delete().eq('day', b.date);
  } else {
    return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
