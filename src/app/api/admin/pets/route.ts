import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { denied } from '@/lib/guard';
import { parsePet } from '@/lib/pets';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** GET -> todas las fichas (resumen para la grilla) */
export async function GET() {
  const no = await denied(); if (no) return no;
  const { data, error } = await db().from('pets').select('id,name,owner_name,phone,extra_phones,photo_path,address,size,behavior,breed,transfer_fee,pet_visits(visit_date)').order('name')
    .order('visit_date', { referencedTable: 'pet_visits' }).limit(1, { referencedTable: 'pet_visits' }); // de cada una, sólo la primera visita
  if (error) {
    console.error('[pets] ¿ejecutaste sql/telefonos_extra.sql?', error);
    return bad('No se pudieron cargar las fichas.', 500);
  }
  return NextResponse.json({ pets: data.map(({ pet_visits, ...p }) => ({ ...p, first_visit: pet_visits[0]?.visit_date ?? null })) });
}

/** POST -> crea una ficha (la foto se sube aparte, en /photo) */
export async function POST(req: Request) {
  const no = await denied(); if (no) return no;
  const p = parsePet(await req.json().catch(() => null));
  if ('error' in p) return bad(p.error);
  const { data, error } = await db().from('pets').insert(p.fields).select('id').single();
  if (error) {
    console.error('[pets] ¿ejecutaste sql/comportamiento_cinco.sql?', error);
    return bad('No se pudo guardar la ficha.', 500);
  }
  return NextResponse.json({ id: data.id });
}
