import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { dayGrid, expireStale, loadConfig } from '@/lib/availability';
import { weekdayOf } from '@/lib/dates';
import { isRealDate } from '@/lib/pets';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/slots?date=YYYY-MM-DD
 * Horarios de un día para agendar a mano: sin anticipación mínima ni límite de días, a diferencia de la página pública.
 */
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const date = new URL(req.url).searchParams.get('date');
  if (!isRealDate(date)) return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 });
  try {
    await expireStale();
    const [config, sched, blocked, taken] = await Promise.all([
      loadConfig(),
      db().from('schedule').select('start_time,end_time').eq('weekday', weekdayOf(date)),
      db().from('blocked_days').select('day').eq('day', date),
      db().from('appointments').select('appt_time,pet_name').eq('appt_date', date).in('status', ['pending', 'confirmed']).order('appt_time'),
    ]);
    if (sched.error || blocked.error || taken.error) throw sched.error ?? blocked.error ?? taken.error;
    return NextResponse.json({
      times: dayGrid(sched.data ?? [], config.slot_minutes),
      taken: (taken.data ?? []).map((t) => ({ time: String(t.appt_time).slice(0, 5), pet: t.pet_name })),
      closed: !!blocked.data?.length,
      minutes: config.slot_minutes,
    });
  } catch (e) {
    console.error('[admin slots]', e);
    return NextResponse.json({ error: 'No se pudieron cargar los horarios' }, { status: 500 });
  }
}
