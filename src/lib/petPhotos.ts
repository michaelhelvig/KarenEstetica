import { randomUUID } from 'crypto';
import { after, NextResponse } from 'next/server';
import { db } from './supabase';

const MAX = 1024 * 1024; // el navegador las manda de 170 KB como mucho (ver src/lib/image.ts)
const photos = () => db().storage.from('pet-photos');

/** Comprueba que sea un JPEG de tamaño razonable (el navegador ya lo manda achicado). */
export const isPhoto = (f: Buffer) => f.length <= MAX && f[0] === 0xff && f[1] === 0xd8 && f[2] === 0xff;

/** Cada foto de visita tiene al lado su versión encuadrada, que es la que se ve en el historial. */
export const cropOf = (path: string) => path.replace(/\.jpg$/, '-recorte.jpg');
/** Los dos archivos de la foto de una visita, para borrarlos juntos. */
export const visitFiles = (path: string | null | undefined) => (path ? [path, cropOf(path)] : []);

/** Guarda una foto (con un nombre nuevo, si no se indica) y devuelve el nombre. Lanza error si no se pudo. */
export async function uploadPhoto(file: Buffer, path = `${randomUUID()}.jpg`) {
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

/** Borra después de responder, así quien usa el panel no espera la limpieza. */
export const removePhotosLater = (...paths: (string | null | undefined)[]) => after(() => removePhotos(...paths));

/** Las visitas cargadas antes de que existiera el recorte sólo tienen la foto completa. */
const fullOf = (path: string) => path.replace('-recorte.jpg', '.jpg');

/** Respuesta con una foto. El bucket es privado: quien llama tiene que haber comprobado isAdmin(). */
export async function photoResponse(path: string) {
  let { data } = await photos().download(path);
  if (!data && fullOf(path) !== path) ({ data } = await photos().download(fullOf(path)));
  if (!data) return NextResponse.json({ error: 'Sin foto' }, { status: 404 });
  return new Response(await data.arrayBuffer(), {
    headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=31536000, immutable' },
  });
}

/** Cambia la foto de perfil de una ficha por un archivo ya guardado (null = sin foto) y borra la anterior. */
export async function setProfilePath(petId: string, oldPath: string | null, path: string | null) {
  const { error } = await db().from('pets').update({ photo_path: path }).eq('id', petId);
  if (error) { await removePhotos(path); throw error; }
  removePhotosLater(oldPath);
}

/** Deja como foto de perfil la de una visita (null = sin foto de perfil) y devuelve el archivo nuevo. */
export async function profileFromVisit(petId: string, oldPath: string | null, visitPath: string | null) {
  let path: string | null = null;
  if (visitPath) {
    path = `${randomUUID()}.jpg`;
    // Copia dentro de Supabase: la foto no viaja hasta acá y de vuelta.
    let { error } = await photos().copy(cropOf(visitPath), path);
    if (error) ({ error } = await photos().copy(visitPath, path));
    if (error) throw error;
  }
  await setProfilePath(petId, oldPath, path);
  return path;
}
