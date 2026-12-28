import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { isUuid, parsePet } from '@/lib/pets';
import { removePhotosLater, visitFiles } from '@/lib/petPhotos';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const fail = (e: unknown, msg: string) => { console.error('[pets]', e); return bad(msg, 500); };

/** GET -> ficha completa con sus visitas, de la más nueva a la más vieja */
export async function GET(_: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  if (!isUuid(id)) return bad('No encontramos esa ficha.', 404);
  const [pet, visits] = await Promise.all([
    db().from('pets').select('id,name,owner_name,phone,address,transfer_fee,size,behavior,photo_path').eq('id', id).maybeSingle(),
    db().from('pet_visits').select('id,visit_date,amount,service,photo_path').eq('pet_id', id)
      .order('visit_date', { ascending: false }).order('created_at', { ascending: false }),
  ]);
  if (pet.error || visits.error) return fail(pet.error ?? visits.error, 'No se pudo cargar la ficha.');
  if (!pet.data) return bad('No encontramos esa ficha.', 404);
  return NextResponse.json({ pet: pet.data, visits: visits.data });
}

export async function PATCH(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  const p = parsePet(await req.json().catch(() => null));
  if ('error' in p) return bad(p.error);
  if (!isUuid(id)) return bad('No encontramos esa ficha.', 404);
  const { data, error } = await db().from('pets').update(p.fields).eq('id', id).select('id').maybeSingle();
  if (error) return fail(error, 'No se pudo guardar la ficha.');
  return data ? NextResponse.json({ id }) : bad('No encontramos esa ficha.', 404);
}

/** DELETE -> borra la ficha, sus visitas (en cascada) y todas sus fotos */
export async function DELETE(_: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  if (!isUuid(id)) return bad('No encontramos esa ficha.', 404);
  const visits = await db().from('pet_visits').select('photo_path').eq('pet_id', id).not('photo_path', 'is', null);
  const { data, error } = await db().from('pets').delete().eq('id', id).select('photo_path').maybeSingle();
  if (error) return fail(error, 'No se pudo borrar la ficha.');
  removePhotosLater(data?.photo_path, ...(visits.data ?? []).flatMap((v) => visitFiles(v.photo_path)));
  return NextResponse.json({ ok: true });
}
