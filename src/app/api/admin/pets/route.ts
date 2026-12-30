import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { denied } from '@/lib/guard';
import { nowAR } from '@/lib/dates';
import { parsePet, petOf } from '@/lib/pets';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** GET -> todas las fichas (resumen para la grilla), con su primera y última visita y su próximo turno */
export async function GET() {
  const no = await denied(); if (no) return no;
  const [{ data, error }, appts] = await Promise.all([
    db().from('pets').select('id,name,owner_name,phone,extra_phones,photo_path,address,size,weight,behavior,breed,transfer_fee,first:pet_visits(visit_date),last:pet_visits(visit_date)').order('name')
      .order('visit_date', { referencedTable: 'first' }).limit(1, { referencedTable: 'first' })
      .order('visit_date', { referencedTable: 'last', ascending: false }).limit(1, { referencedTable: 'last' }),
    db().from('appointments').select('pet_id,pet_name,owner_name,phone,appt_date').gte('appt_date', nowAR().date)
      .in('status', ['pending', 'confirmed']).order('appt_date'),
  ]);
  if (error) {
    console.error('[pets] ¿ejecutaste sql/peso.sql?', error);
    return bad('No se pudieron cargar las fichas.', 500);
  }
  if (appts.error) {
    console.error('[pets] turnos', appts.error);
    return bad('No se pudieron cargar las fichas.', 500);
  }
  const next = new Map<string, string>(); // de cada ficha, el turno más cercano
  for (const a of appts.data) {
    const id = petOf(a, data);
    if (id && !next.has(id)) next.set(id, a.appt_date);
  }
  return NextResponse.json({ pets: data.map(({ first, last, ...p }) => ({
    ...p, first_visit: first[0]?.visit_date ?? null, last_visit: last[0]?.visit_date ?? null, next_appt: next.get(p.id) ?? null,
  })) });
}

/** POST -> crea una ficha (la foto se sube aparte, en /photo) */
export async function POST(req: Request) {
  const no = await denied(); if (no) return no;
  const p = parsePet(await req.json().catch(() => null));
  if ('error' in p) return bad(p.error);
  const { data, error } = await db().from('pets').insert(p.fields).select('id').single();
  if (error) {
    console.error('[pets] ¿ejecutaste sql/peso.sql?', error);
    return bad('No se pudo guardar la ficha.', 500);
  }
  return NextResponse.json({ id: data.id });
}
