import { db } from './supabase';

export const photos = () => db().storage.from('pet-photos');

/** Borra un archivo de foto. Si falla sólo lo registra: queda un archivo suelto, pero la ficha está bien. */
export async function removePhoto(path: string | null | undefined) {
  if (!path) return;
  const { error } = await photos().remove([path]);
  if (error) console.error('[pets] no se pudo borrar la foto', path, error);
}
