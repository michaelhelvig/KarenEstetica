import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { weekSchedule } from '@/lib/availability';
import { addDays, nowAR } from '@/lib/dates';
import { isRealDate, toAmount } from '@/lib/pets';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** GET ?month=YYYY-MM -> lo facturado ese mes, y el anterior para comparar */
export async function GET(req: Request) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const month = new URL(req.url).searchParams.get('month') ?? '';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return bad('Mes inválido');
  const from = `${month}-01`;
  const [workers, entries, off] = await Promise.all([
    db().from('workers').select('id,name,active').order('sort_order'),
    db().from('daily_income').select('day,worker_id,amount')
      .gte('day', `${addDays(from, -1).slice(0, 7)}-01`).lt('day', `${addDays(from, 31).slice(0, 7)}-01`).gt('amount', 0).order('day'),
    weekSchedule(),
  ]);
  if (workers.error || entries.error) {
    console.error('[summary] ¿ejecutaste sql/resumen.sql?', workers.error ?? entries.error);
    return bad('No se pudo cargar el resumen.', 500);
  }
  return NextResponse.json({
    workers: workers.data, offWeekdays: off.offWeekdays,
    entries: entries.data.filter((e) => e.day >= from),
    previous: entries.data.filter((e) => e.day < from),
  });
}

/** PUT { day, amounts: { [workerId]: monto | null } } -> guarda un día (null o 0 = no facturó, no se guarda) */
export async function PUT(req: Request) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const b = await req.json().catch(() => null);
  if (!isRealDate(b?.day) || b.day > nowAR().date) return bad('Elegí una fecha de hoy o anterior.');
  const list = Object.entries((b.amounts ?? {}) as Record<string, unknown>).map(([id, v]) => ({ id: Number(id), v }));
  if (!list.length || list.some((x) => !Number.isInteger(x.id) || (x.v !== null && toAmount(x.v) === null))) return bad('Revisá los montos.');

  const rows = list.filter((x) => x.v).map((x) => ({ day: b.day, worker_id: x.id, amount: x.v }));
  const empty = list.filter((x) => !x.v).map((x) => x.id);
  const [saved, cleared] = await Promise.all([
    rows.length ? db().from('daily_income').upsert(rows, { onConflict: 'day,worker_id' }) : null,
    empty.length ? db().from('daily_income').delete().eq('day', b.day).in('worker_id', empty) : null,
  ]);
  if (saved?.error || cleared?.error) {
    console.error('[summary]', saved?.error ?? cleared?.error);
    return bad('No se pudo guardar. Probá de nuevo.', 500);
  }
  return NextResponse.json({ ok: true });
}
