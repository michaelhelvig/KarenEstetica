import { db } from './supabase';
import { addDays, fromMin, nowAR, toMin, weekdayOf } from './dates';

export type Config = {
  slot_minutes: number;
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

/** Horarios en que se divide un día según sus rangos de atención. */
export function dayGrid(ranges: { start_time: string; end_time: string }[], slotMinutes: number) {
  const times: string[] = [];
  for (const r of ranges)
    for (let t = toMin(r.start_time); t + slotMinutes <= toMin(r.end_time); t += slotMinutes) times.push(fromMin(t));
  return times.sort();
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

  const [sched, blocked, taken] = await Promise.all([
    db().from('schedule').select('weekday,start_time,end_time'),
    db().from('blocked_days').select('day').gte('day', start).lte('day', end),
    db().from('appointments').select('appt_date,appt_time')
      .in('status', ['pending', 'confirmed']).gte('appt_date', start).lte('appt_date', end),
  ]);
  if (sched.error || blocked.error || taken.error) throw new Error('Error leyendo disponibilidad');

  const blockedSet = new Set((blocked.data ?? []).map((b) => b.day as string));
  const takenBy: Record<string, number[]> = {};
  for (const t of taken.data ?? []) (takenBy[t.appt_date] ??= []).push(toMin(t.appt_time));

  for (let d = start; d <= end; d = addDays(d, 1)) {
    const slots: Slot[] = [];
    if (!blockedSet.has(d)) {
      const ranges = (sched.data ?? []).filter((r) => r.weekday === weekdayOf(d));
      for (const time of dayGrid(ranges, config.slot_minutes)) {
        const t = toMin(time);
        const tooSoon = d === now.date && t < now.minutes + config.min_notice_minutes;
        // Se compara por superposición: un turno agendado a mano a las 10:30 también ocupa el de las 10:00 y el de las 11:00.
        const busy = (takenBy[d] ?? []).some((x) => Math.abs(x - t) < config.slot_minutes);
        slots.push({ time, free: !tooSoon && !busy });
      }
    }
    result[d] = slots;
  }
  return { result, today: now.date, maxDate };
}
