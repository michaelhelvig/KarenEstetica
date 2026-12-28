import { after, NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { denied } from '@/lib/guard';
import { addDays, isDate, nowAR } from '@/lib/dates';
import { isRealDate, isUuid, toAmount } from '@/lib/pets';
import { APPT_FIELDS as FIELDS, expireStale, weekSchedule } from '@/lib/availability';

export const dynamic = 'force-dynamic';

/**
 * GET                -> turnos de hoy en adelante, visitas de hoy, días cerrados, horarios, servicios y `firstDate` (el turno más viejo)
 * GET ?day=YYYY-MM-DD -> todos los turnos de ese día
 * GET ?month=YYYY-MM -> historial: turnos ya pasados de ese mes, y las visitas cargadas en las fichas
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  // Con el abono vencido se siguen viendo los próximos turnos (ReadOnlyAgenda), pero no el historial.
  const no = await denied(!params.has('day') && !params.has('month')); if (no) return no;
  if (params.has('day')) return ofDay(params.get('day'));
  const month = params.get('month');
  if (month !== null) return history(month);
  after(expireStale); // reservas de la vieja página pública que quedaron sin pagar
  const today = nowAR().date;
  const [appts, blocked, services, first, week, visits] = await Promise.all([
    db().from('appointments').select(FIELDS)
      .gte('appt_date', today).in('status', ['confirmed', 'pending', 'refund_pending'])
      .order('appt_date').order('appt_time'),
    db().from('blocked_days').select('day,reason').gte('day', today).order('day'),
    db().from('services').select('name').eq('active', true).order('sort_order'),
    db().from('appointments').select('appt_date').in('status', ['confirmed', 'refund_pending']).order('appt_date').limit(1),
    weekSchedule(),
    db().from('pet_visits').select('pet_id,visit_date').gte('visit_date', today),
  ]);
  if (appts.error) {
    console.error('[admin] ¿ejecutaste sql/turnos_fichas.sql?', appts.error);
    return NextResponse.json({ error: 'No se pudieron cargar los turnos.' }, { status: 500 });
  }
  return NextResponse.json({
    appointments: appts.data, blocked: blocked.data ?? [], services: (services.data ?? []).map((s) => s.name),
    visits: visits.data ?? [], ...week, firstDate: first.data?.[0]?.appt_date ?? null,
  });
}

async function ofDay(day: string | null) {
  if (!isRealDate(day)) return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 });
  const { data, error } = await db().from('appointments').select(FIELDS)
    .eq('appt_date', day).in('status', ['confirmed', 'pending', 'refund_pending']).order('appt_time');
  if (error) {
    console.error('[admin day]', error);
    return NextResponse.json({ error: 'No se pudieron cargar los turnos de este día.' }, { status: 500 });
  }
  return NextResponse.json({ appointments: data });
}

async function history(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json({ error: 'Mes inválido' }, { status: 400 });
  const from = `${month}-01`;
  const next = `${addDays(from, 31).slice(0, 7)}-01`; // primer día del mes siguiente
  const today = nowAR().date;
  const until = next < today ? next : today;
  const [{ data, error }, visits] = await Promise.all([
    db().from('appointments').select(FIELDS)
      .gte('appt_date', from).lt('appt_date', until).in('status', ['confirmed', 'refund_pending'])
      .order('appt_date').order('appt_time'),
    db().from('pet_visits').select('pet_id,visit_date').gte('visit_date', from).lt('visit_date', until),
  ]);
  if (error) {
    console.error('[history]', error);
    return NextResponse.json({ error: 'No se pudo cargar el historial de turnos.' }, { status: 500 });
  }
  return NextResponse.json({ appointments: data, visits: visits.data ?? [] });
}

export async function POST(req: Request) {
  const no = await denied(); if (no) return no;
  const b = await req.json().catch(() => ({}));
  let error: unknown = null;
  if (b.action === 'cancel' && typeof b.id === 'string') {
    ({ error } = await db().from('appointments').update({ status: 'cancelled' }).eq('id', b.id));
  } else if (b.action === 'deposit' && typeof b.id === 'string' && (b.amount === null || toAmount(b.amount))) {
    // amount: cuánto dejó de seña, o null si no dejó. deposit_amount sólo vale como pagado si hay paid_at.
    // Sólo turnos sin pago de Mercado Pago: a esos la seña la marca el propio pago.
    ({ error } = await db().from('appointments')
      .update(b.amount === null ? { paid_at: null } : { deposit_amount: b.amount, paid_at: new Date().toISOString() })
      .eq('id', b.id).eq('status', 'confirmed').is('mp_payment_id', null));
  } else if (b.action === 'link' && isUuid(b.id) && isUuid(b.petId)) {
    ({ error } = await db().from('appointments').update({ pet_id: b.petId }).eq('id', b.id));
  } else if (b.action === 'block' && isDate(b.date)) {
    ({ error } = await db().from('blocked_days').upsert({ day: b.date, reason: String(b.reason ?? '').slice(0, 100) || null }));
  } else if (b.action === 'unblock' && isDate(b.date)) {
    ({ error } = await db().from('blocked_days').delete().eq('day', b.date));
  } else {
    return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });
  }
  if (error) {
    console.error('[admin]', b.action, error);
    return NextResponse.json({ error: 'No se pudo guardar el cambio. Probá de nuevo.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
