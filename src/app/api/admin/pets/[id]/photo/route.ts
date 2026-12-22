import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { isUuid } from '@/lib/pets';
import { photos, removePhoto } from '@/lib/petPhotos';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const MAX = 3 * 1024 * 1024;

const current = async (id: string) =>
  isUuid(id) ? (await db().from('pets').select('photo_path').eq('id', id).maybeSingle()).data : null;

/** GET -> la foto. El bucket es privado, así que sólo se ve con la sesión del panel. */
export async function GET(_: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const pet = await current((await params).id);
  if (!pet?.photo_path) return bad('Sin foto', 404);
  const { data, error } = await photos().download(pet.photo_path);
  if (error || !data) return bad('Sin foto', 404);
  return new Response(await data.arrayBuffer(), {
    headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=31536000, immutable' },
  });
}

/** PUT (cuerpo: JPEG ya achicado por el navegador) -> guarda o reemplaza la foto */
export async function PUT(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  const pet = await current(id);
  if (!pet) return bad('No encontramos esa ficha.', 404);
  const file = Buffer.from(await req.arrayBuffer());
  if (file.length > MAX || file[0] !== 0xff || file[1] !== 0xd8 || file[2] !== 0xff) return bad('La foto no es válida.');

  const path = `${randomUUID()}.jpg`;
  const up = await photos().upload(path, file, { contentType: 'image/jpeg' });
  if (up.error) {
    console.error('[pets photo] ¿ejecutaste sql/fichas.sql?', up.error);
    return bad('No se pudo subir la foto.', 500);
  }
  const { error } = await db().from('pets').update({ photo_path: path }).eq('id', id);
  if (error) {
    console.error('[pets photo]', error);
    await removePhoto(path);
    return bad('No se pudo guardar la foto.', 500);
  }
  await removePhoto(pet.photo_path);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  const pet = await current(id);
  if (!pet) return bad('No encontramos esa ficha.', 404);
  const { error } = await db().from('pets').update({ photo_path: null }).eq('id', id);
  if (error) return bad('No se pudo quitar la foto.', 500);
  await removePhoto(pet.photo_path);
  return NextResponse.json({ ok: true });
}
