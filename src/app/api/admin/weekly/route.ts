import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { denied } from '@/lib/guard';
import { expireStale, getSlots, loadConfig } from '@/lib/availability';
import { addDays, nowAR, weekdayOf } from '@/lib/dates';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/weekly?week=this|next
 * Devuelve los horarios de martes a domingo de esta semana (desde hoy) o de la próxima,
 * con cada horario marcado como libre u ocupado. Sólo para la dueña (sesión de admin).
 */
export async function GET(req: Request) {
  const no = await denied(); if (no) return no;
  try {
    const week = new URL(req.url).searchParams.get('week') === 'this' ? 'this' : 'next';
    const today = nowAR().date;
    const monday = addDays(today, -((weekdayOf(today) + 6) % 7) + (week === 'next' ? 7 : 0));
    const dates = [1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i)); // martes ... domingo

    await expireStale();
    const [{ result }, blocked, slots, sched] = await Promise.all([
      loadConfig().then((c) => getSlots(dates[0], dates[5], c)),
      db().from('blocked_days').select('day').gte('day', dates[0]).lte('day', dates[5]),
      db().from('blocked_slots').select('day').gte('day', dates[0]).lte('day', dates[5]),
      db().from('schedule').select('weekday'),
    ]);
    const blockedSet = new Set((blocked.data ?? []).map((b) => b.day as string));
    // Con todos sus horarios cerrados, es un día cerrado.
    for (const d of dates) {
      const total = (sched.data ?? []).filter((s) => s.weekday === weekdayOf(d)).length;
      if (total && (slots.data ?? []).filter((s) => s.day === d).length >= total) blockedSet.add(d);
    }
    const workdays = new Set((sched.data ?? []).map((s) => s.weekday as number));

    const days = dates
      .filter((d) => d >= today)
      .map((date) => ({
        date,
        weekday: weekdayOf(date),
        closed: blockedSet.has(date) && workdays.has(weekdayOf(date)),
        slots: result[date] ?? [],
      }))
      .filter((d) => d.closed || d.slots.length > 0); // se omiten los días en que no atiende
    return NextResponse.json({ days });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'No se pudieron cargar los turnos' }, { status: 500 });
  }
}
