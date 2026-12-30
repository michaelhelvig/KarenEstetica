import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { denied } from '@/lib/guard';
import { weekSchedule } from '@/lib/availability';
import { addDays, nowAR } from '@/lib/dates';
import { isRealDate } from '@/lib/pets';
import { EXTRAS, type Entry, type Who } from '@/lib/income';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** GET ?month=YYYY-MM -> lo facturado ese mes, y el anterior para comparar: lo que suman las visitas (auto) y lo cargado a mano (manual) */
export async function GET(req: Request) {
  const no = await denied(); if (no) return no;
  const month = new URL(req.url).searchParams.get('month') ?? '';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return bad('Mes inválido');
  const from = `${month}-01`, since = `${addDays(from, -1).slice(0, 7)}-01`, until = `${addDays(from, 31).slice(0, 7)}-01`;
  const [workers, visits, manual, extras, off] = await Promise.all([
    db().from('workers').select('id,name,active').order('sort_order'),
    db().from('visit_income').select('day,worker_id,amount,products,transport').gte('day', since).lt('day', until),
    db().from('daily_income').select('day,worker_id,amount').gte('day', since).lt('day', until),
    db().from('daily_extras').select('day,products,transport').gte('day', since).lt('day', until),
    weekSchedule(),
  ]);
  const error = workers.error ?? visits.error ?? manual.error ?? extras.error;
  if (error || !workers.data || !visits.data || !manual.data || !extras.data) {
    console.error('[summary] ¿ejecutaste sql/facturacion.sql?', error);
    return bad('No se pudo cargar el resumen.', 500);
  }
  const all = new Map<string, Entry>();
  const add = (day: string, who: Who, kind: 'auto' | 'manual', n: unknown) => {
    if (!Number(n)) return;
    const e = all.get(`${day}|${who}`) ?? { day, who, auto: 0, manual: 0 };
    e[kind] += Number(n);
    all.set(`${day}|${who}`, e);
  };
  for (const v of visits.data) {
    add(v.day, v.worker_id, 'auto', v.amount);
    for (const k of EXTRAS) add(v.day, k, 'auto', v[k]);
  }
  for (const m of manual.data) add(m.day, m.worker_id, 'manual', m.amount);
  for (const x of extras.data) for (const k of EXTRAS) add(x.day, k, 'manual', x[k]);
  const entries = [...all.values()].sort((a, b) => a.day.localeCompare(b.day));
  return NextResponse.json({
    workers: workers.data, offWeekdays: off.offWeekdays,
    entries: entries.filter((e) => e.day >= from),
    previous: entries.filter((e) => e.day < from),
  });
}

/**
 * PUT { day, manual: { [workerId | 'products' | 'transport']: monto } } -> guarda lo cargado a mano en un día, que se suma a las visitas.
 * Puede ser negativo, si se corrigió para abajo. Sólo cambia lo que llega; 0 = sin nada a mano.
 */
export async function PUT(req: Request) {
  const no = await denied(); if (no) return no;
  const b = await req.json().catch(() => null);
  if (!isRealDate(b?.day) || b.day > nowAR().date) return bad('Elegí una fecha de hoy o anterior.');
  const list = Object.entries((b.manual ?? {}) as Record<string, unknown>);
  const isExtra = (k: string) => (EXTRAS as readonly string[]).includes(k);
  if (!list.length || list.some(([k, v]) => !(isExtra(k) || /^\d{1,4}$/.test(k)) || typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) >= 1e9)) return bad('Revisá los montos.');

  const people = list.filter(([k]) => !isExtra(k)).map(([k, v]) => ({ day: b.day as string, worker_id: Number(k), amount: v as number }));
  const rows = people.filter((x) => x.amount), empty = people.filter((x) => !x.amount).map((x) => x.worker_id);
  const extras = Object.fromEntries(list.filter(([k]) => isExtra(k)));
  const done = await Promise.all([
    rows.length ? db().from('daily_income').upsert(rows, { onConflict: 'day,worker_id' }) : null,
    empty.length ? db().from('daily_income').delete().eq('day', b.day).in('worker_id', empty) : null,
    Object.keys(extras).length ? db().from('daily_extras').upsert({ day: b.day, ...extras }, { onConflict: 'day' }) : null,
  ]);
  const failed = done.find((r) => r?.error);
  if (failed) {
    console.error('[summary]', failed.error);
    return bad('No se pudo guardar. Probá de nuevo.', 500);
  }
  return NextResponse.json({ ok: true });
}
