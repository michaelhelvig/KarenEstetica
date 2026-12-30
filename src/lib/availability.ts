import { db } from './supabase';
import { addDays, nowAR, toMin, weekdayOf } from './dates';

export type Config = {
  deposit_amount: number;
  max_days_ahead: number;
  min_notice_minutes: number;
};
export type Slot = { time: string; free: boolean };

export async function loadConfig(): Promise<Config> {
  const { data, error } = await db().from('settings').select('*').eq('id', 1).single();
  if (error || !data) throw new Error('No se pudo leer la configuración (¿ejecutaste schema.sql?)');
  return { ...data, deposit_amount: Number(data.deposit_amount) };
}

/** Libera los turnos "pending" cuyo plazo de pago venció. */
export async function expireStale() {
  await db().from('appointments').update({ status: 'expired' })
    .eq('status', 'pending').lt('expires_at', new Date().toISOString());
}

/** Lo que el panel necesita de cada turno. */
export const APPT_FIELDS = 'id,pet_name,owner_name,phone,service,appt_date,appt_time,status,deposit_amount,paid_at,mp_payment_id,pet_id';

/** Turnos de un día, en orden. Cada fila de "schedule" es un turno (inicio y fin). */
export const dayGrid = (rows: { start_time: string; end_time: string }[]) =>
  rows.map((r) => ({ time: r.start_time.slice(0, 5), end: r.end_time.slice(0, 5) })).sort((a, b) => a.time.localeCompare(b.time));

/** Turnos de cada día de la semana y los días en que no se trabaja (0 = domingo ... 6 = sábado): los que no tienen turnos. */
export async function weekSchedule() {
  const { data } = await db().from('schedule').select('weekday,start_time,end_time');
  const schedule = [0, 1, 2, 3, 4, 5, 6].map((d) => dayGrid((data ?? []).filter((r) => r.weekday === d)));
  return { schedule, offWeekdays: data?.length ? schedule.flatMap((s, d) => (s.length ? [] : [d])) : [] };
}

/**
 * Devuelve, por fecha, la grilla de horarios con su disponibilidad.
 * Las fechas fuera de la ventana reservable (pasadas o muy lejanas) no aparecen en el resultado.
 */
export async function getSlots(from: string, to: string, config: Config) {
  const now = nowAR();
  const maxDate = addDays(now.date, config.max_days_ahead);
  const start = from < now.date ? now.date : from;
  const end = to > maxDate ? maxDate : to;
  const result: Record<string, Slot[]> = {};
  if (start > end) return { result, today: now.date, maxDate };

  const [sched, blocked, closed, taken] = await Promise.all([
    db().from('schedule').select('weekday,start_time,end_time'),
    db().from('blocked_days').select('day').gte('day', start).lte('day', end),
    db().from('blocked_slots').select('day,slot_time').gte('day', start).lte('day', end),
    db().from('appointments').select('appt_date,appt_time')
      .in('status', ['pending', 'confirmed']).gte('appt_date', start).lte('appt_date', end),
  ]);
  const error = sched.error ?? blocked.error ?? closed.error ?? taken.error;
  if (error) throw new Error(`Error leyendo disponibilidad (¿ejecutaste sql/horarios_cerrados.sql?): ${error.message}`);

  const blockedSet = new Set((blocked.data ?? []).map((b) => b.day as string));
  const closedSet = new Set((closed.data ?? []).map((c) => `${c.day}|${String(c.slot_time).slice(0, 5)}`));
  const takenBy: Record<string, string[]> = {};
  for (const t of taken.data ?? []) (takenBy[t.appt_date] ??= []).push(String(t.appt_time).slice(0, 5));

  for (let d = start; d <= end; d = addDays(d, 1)) {
    const slots: Slot[] = [];
    if (!blockedSet.has(d)) {
      const ranges = (sched.data ?? []).filter((r) => r.weekday === weekdayOf(d));
      for (const { time, end } of dayGrid(ranges)) {
        const tooSoon = d === now.date && toMin(time) < now.minutes + config.min_notice_minutes;
        const busy = (takenBy[d] ?? []).some((x) => x >= time && x < end); // un turno a mano a las 10:30 ocupa el de las 10:00
        slots.push({ time, free: !tooSoon && !busy && !closedSet.has(`${d}|${time}`) });
      }
    }
    result[d] = slots;
  }
  return { result, today: now.date, maxDate };
}
