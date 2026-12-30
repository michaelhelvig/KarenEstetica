import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { denied } from '@/lib/guard';
import { isUuid, parsePet, VISIT_FIELDS } from '@/lib/pets';
import { removePhotosLater, visitFiles } from '@/lib/petPhotos';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const fail = (e: unknown, msg: string) => { console.error('[pets] ¿ejecutaste sql/facturacion.sql?', e); return bad(msg, 500); };

/** GET -> ficha completa con sus visitas, de la más nueva a la más vieja, y quiénes pueden haberlo bañado */
export async function GET(_: Request, { params }: Ctx) {
  const no = await denied(); if (no) return no;
  const { id } = await params;
  if (!isUuid(id)) return bad('No encontramos esa ficha.', 404);
  const [pet, visits, workers] = await Promise.all([
    db().from('pets').select('id,name,owner_name,phone,extra_phones,address,transfer_fee,size,weight,breed,behavior,photo_path').eq('id', id).maybeSingle(),
    db().from('pet_visits').select(VISIT_FIELDS).eq('pet_id', id)
      .order('visit_date', { ascending: false }).order('created_at', { ascending: false }),
    db().from('workers').select('id,name,active').order('sort_order'),
  ]);
  const error = pet.error ?? visits.error ?? workers.error;
  if (error) return fail(error, 'No se pudo cargar la ficha.');
  if (!pet.data) return bad('No encontramos esa ficha.', 404);
  return NextResponse.json({ pet: pet.data, visits: visits.data, workers: workers.data });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const no = await denied(); if (no) return no;
  const { id } = await params;
  const p = parsePet(await req.json().catch(() => null));
  if ('error' in p) return bad(p.error);
  if (!isUuid(id)) return bad('No encontramos esa ficha.', 404);
  const { data, error } = await db().from('pets').update(p.fields).eq('id', id).select('id').maybeSingle();
  if (error) return fail(error, 'No se pudo guardar la ficha.');
  return data ? NextResponse.json({ id }) : bad('No encontramos esa ficha.', 404);
}

/** DELETE -> borra la ficha, sus visitas y todas sus fotos. De lo que ya sumó en el Resumen quedan sólo la fecha, los montos y quién lo bañó. */
export async function DELETE(_: Request, { params }: Ctx) {
  const no = await denied(); if (no) return no;
  const { id } = await params;
  if (!isUuid(id)) return bad('No encontramos esa ficha.', 404);
  const visits = await db().from('pet_visits').select('id,photo_path,counted').eq('pet_id', id);
  if (visits.error) return fail(visits.error, 'No se pudo borrar la ficha.');
  const { data, error } = await db().from('pets').delete().eq('id', id).select('photo_path').maybeSingle();
  if (error) return fail(error, 'No se pudo borrar la ficha.');
  if (data) { // la base ya las dejó sin ficha
    const ids = (counted: boolean) => visits.data.filter((v) => v.counted === counted).map((v) => v.id);
    const clean = await Promise.all([
      db().from('pet_visits').delete().in('id', ids(false)).is('pet_id', null),
      db().from('pet_visits').update({ service: null, photo_path: null }).in('id', ids(true)).is('pet_id', null),
    ]);
    for (const r of clean) if (r.error) console.error('[pets] visitas de una ficha borrada', r.error);
    removePhotosLater(data.photo_path, ...visits.data.flatMap((v) => visitFiles(v.photo_path)));
  }
  return NextResponse.json({ ok: true });
}
