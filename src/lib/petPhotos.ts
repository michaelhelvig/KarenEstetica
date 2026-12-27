import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { db } from './supabase';

const MAX = 3 * 1024 * 1024;
const photos = () => db().storage.from('pet-photos');

/** Comprueba que sea un JPEG de tamaño razonable (el navegador ya lo manda achicado). */
export const isPhoto = (f: Buffer) => f.length <= MAX && f[0] === 0xff && f[1] === 0xd8 && f[2] === 0xff;

/** Guarda una foto con un nombre nuevo y lo devuelve. Lanza error si no se pudo. */
export async function uploadPhoto(file: Buffer) {
  const path = `${randomUUID()}.jpg`;
  const { error } = await photos().upload(path, file, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}

/** Borra archivos de fotos. Si falla sólo lo registra: queda un archivo suelto, pero los datos están bien. */
export async function removePhotos(...paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => !!p);
  if (!list.length) return;
  const { error } = await photos().remove(list);
  if (error) console.error('[fotos] no se pudieron borrar', list, error);
}

/** Respuesta con la foto. El bucket es privado: quien llama tiene que haber comprobado isAdmin(). */
export async function photoResponse(path: string | null | undefined) {
  const { data } = path ? await photos().download(path) : { data: null };
  if (!data) return NextResponse.json({ error: 'Sin foto' }, { status: 404 });
  return new Response(await data.arrayBuffer(), {
    headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=31536000, immutable' },
  });
}

/** Reemplaza la foto de perfil de una ficha y borra la anterior. */
export async function setProfilePhoto(petId: string, oldPath: string | null, file: Buffer) {
  const path = await uploadPhoto(file);
  const { error } = await db().from('pets').update({ photo_path: path }).eq('id', petId);
  if (error) { await removePhotos(path); throw error; }
  await removePhotos(oldPath);
}
