import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { isUuid } from '@/lib/pets';
import { isPhoto, photoResponse, removePhotos, setProfilePhoto } from '@/lib/petPhotos';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

const current = async (id: string) =>
  isUuid(id) ? (await db().from('pets').select('photo_path').eq('id', id).maybeSingle()).data : null;

/** GET -> la foto de perfil */
export async function GET(_: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  return photoResponse((await current((await params).id))?.photo_path);
}

/** PUT (cuerpo: JPEG ya achicado por el navegador) -> guarda o reemplaza la foto */
export async function PUT(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  const pet = await current(id);
  if (!pet) return bad('No encontramos esa ficha.', 404);
  const file = Buffer.from(await req.arrayBuffer());
  if (!isPhoto(file)) return bad('La foto no es válida.');
  try {
    await setProfilePhoto(id, pet.photo_path, file);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[pets photo] ¿ejecutaste sql/fichas.sql?', e);
    return bad('No se pudo guardar la foto.', 500);
  }
}

export async function DELETE(_: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  const pet = await current(id);
  if (!pet) return bad('No encontramos esa ficha.', 404);
  const { error } = await db().from('pets').update({ photo_path: null }).eq('id', id);
  if (error) return bad('No se pudo quitar la foto.', 500);
  await removePhotos(pet.photo_path);
  return NextResponse.json({ ok: true });
}
