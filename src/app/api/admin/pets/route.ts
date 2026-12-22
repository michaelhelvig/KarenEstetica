import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { parsePet } from '@/lib/pets';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** GET -> todas las fichas (resumen para la grilla) */
export async function GET() {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { data, error } = await db().from('pets').select('id,name,owner_name,phone,photo_path').order('name');
  if (error) {
    console.error('[pets] ¿ejecutaste sql/fichas.sql?', error);
    return bad('No se pudieron cargar las fichas.', 500);
  }
  return NextResponse.json({ pets: data });
}

/** POST -> crea una ficha (la foto se sube aparte, en /photo) */
export async function POST(req: Request) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const p = parsePet(await req.json().catch(() => null));
  if ('error' in p) return bad(p.error);
  const { data, error } = await db().from('pets').insert(p.fields).select('id').single();
  if (error) {
    console.error('[pets] ¿ejecutaste sql/fichas.sql?', error);
    return bad('No se pudo guardar la ficha.', 500);
  }
  return NextResponse.json({ id: data.id });
}
