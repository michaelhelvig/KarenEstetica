import { after, NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { denied } from '@/lib/guard';
import { addDays, isDate, isTime, nowAR } from '@/lib/dates';
import { isRealDate, isUuid, petOf, toAmount } from '@/lib/pets';
import { APPT_FIELDS as FIELDS, expireStale, weekSchedule } from '@/lib/availability';

export const dynamic = 'force-dynamic';
const VISITS = 'pet_id,visit_date,amount,products,transport,worker:workers(name)'; // para mostrar en cada turno cuánto se cobró y quién lo bañó

/**
 * GET                -> turnos de hoy en adelante, visitas de hoy, días y horarios cerrados, horarios, servicios y `firstDate` (el turno más viejo)
 * GET ?day=YYYY-MM-DD -> todos los turnos de ese día, cada uno con lo que se cobró en su visita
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
  const [appts, blocked, slots, services, first, week, visits] = await Promise.all([
    db().from('appointments').select(FIELDS)
      .gte('appt_date', today).in('status', ['confirmed', 'pending', 'refund_pending'])
      .order('appt_date').order('appt_time'),
    db().from('blocked_days').select('day,reason').gte('day', today).order('day'),
    db().from('blocked_slots').select('day,slot_time').gte('day', today).order('day').order('slot_time'),
    db().from('services').select('name').eq('active', true).order('sort_order'),
    db().from('appointments').select('appt_date').in('status', ['confirmed', 'refund_pending']).order('appt_date').limit(1),
    weekSchedule(),
    db().from('pet_visits').select(VISITS).gte('visit_date', today).not('pet_id', 'is', null),
  ]);
  if (appts.error) {
    console.error('[admin] ¿ejecutaste sql/turnos_fichas.sql?', appts.error);
    return NextResponse.json({ error: 'No se pudieron cargar los turnos.' }, { status: 500 });
  }
  if (slots.error) console.error('[admin] ¿ejecutaste sql/horarios_cerrados.sql?', slots.error);
  return NextResponse.json({
    appointments: appts.data, blocked: blocked.data ?? [], closedSlots: (slots.data ?? []).map((s) => ({ day: s.day, time: String(s.slot_time).slice(0, 5) })), services: (services.data ?? []).map((s) => s.name),
    visits: visits.data ?? [], ...week, firstDate: first.data?.[0]?.appt_date ?? null,
  });
}

async function ofDay(day: string | null) {
  if (!isRealDate(day)) return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 });
  const [appts, visits, pets] = await Promise.all([
    db().from('appointments').select(FIELDS).eq('appt_date', day).in('status', ['confirmed', 'pending', 'refund_pending']).order('appt_time'),
    db().from('pet_visits').select(VISITS).eq('visit_date', day).not('pet_id', 'is', null),
    db().from('pets').select('id,name,owner_name,phone,extra_phones'), // para los turnos que no están vinculados a su ficha
  ]);
  const error = appts.error ?? visits.error ?? pets.error;
  if (error || !appts.data || !visits.data || !pets.data) {
    console.error('[admin day]', error);
    return NextResponse.json({ error: 'No se pudieron cargar los turnos de este día.' }, { status: 500 });
  }
  return NextResponse.json({ appointments: appts.data.map((a) => {
    const id = petOf(a, pets.data);
    return { ...a, visits: id ? visits.data.filter((v) => v.pet_id === id) : [] };
  }) });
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
    db().from('pet_visits').select(VISITS).gte('visit_date', from).lt('visit_date', until).not('pet_id', 'is', null),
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
  } else if (b.action === 'slots' && isRealDate(b.date) && Array.isArray(b.times) && b.times.length <= 48 && b.times.every(isTime)) {
    // times: todos los horarios cerrados de ese día. Los que no están se reabren.
    const times = b.times as string[];
    if (times.length) ({ error } = await db().from('blocked_slots').upsert(times.map((t) => ({ day: b.date, slot_time: t }))));
    if (!error) {
      const rest = db().from('blocked_slots').delete().eq('day', b.date);
      ({ error } = await (times.length ? rest.not('slot_time', 'in', `(${times.join(',')})`) : rest));
    }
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
