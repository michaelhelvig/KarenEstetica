import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { nowAR } from '@/lib/dates';
import { cropOf, isPhoto, removePhotos, setProfilePhoto, uploadPhoto, visitFiles } from '@/lib/petPhotos';
import { isRealDate, isUuid, toAmount } from '@/lib/pets';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

const readFile = async (f: FormDataEntryValue | null | undefined) => (f instanceof Blob ? Buffer.from(await f.arrayBuffer()) : null);

/**
 * POST (formulario: date, amount, service, photo?, profile?) -> registra una visita.
 * photo: la foto completa, se ve al tocarla. profile: la misma ya encuadrada, para el historial y la foto de perfil.
 */
export async function POST(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  const f = await req.formData().catch(() => null);
  const date = f?.get('date');
  const amount = f?.get('amount') ? toAmount(Number(f.get('amount'))) : null;
  if (!isRealDate(date) || date > nowAR().date) return bad('Elegí una fecha de hoy o anterior.');
  if (amount === null) return bad('Completá cuánto se cobró.');
  const service = String(f?.get('service') ?? '').trim().slice(0, 1000) || null;
  const photo = await readFile(f?.get('photo')), profile = await readFile(f?.get('profile'));
  if ((photo && !isPhoto(photo)) || (profile && !isPhoto(profile))) return bad('La foto no es válida.');

  const pet = isUuid(id) ? (await db().from('pets').select('photo_path').eq('id', id).maybeSingle()).data : null;
  if (!pet) return bad('No encontramos esa ficha.', 404);

  // Primero la foto: si falla no se guarda nada, y se puede reintentar sin duplicar la visita.
  let path: string | null = null;
  try {
    if (photo) path = await uploadPhoto(photo);
    if (path && profile) await uploadPhoto(profile, cropOf(path));
    const { error } = await db().from('pet_visits').insert({ pet_id: id, visit_date: date, amount, service, photo_path: path });
    if (error) throw error;
  } catch (e) {
    console.error('[pet visits] ¿ejecutaste sql/resumen.sql?', e);
    await removePhotos(...visitFiles(path));
    return bad('No se pudo guardar la visita. Probá de nuevo.', 500);
  }

  // La foto de perfil es la de la última visita: si se carga una visita vieja, no pisa una más nueva.
  if (profile) {
    try {
      const { data: newer, error } = await db().from('pet_visits').select('id').eq('pet_id', id)
        .gt('visit_date', date).not('photo_path', 'is', null).limit(1);
      if (error) throw error;
      if (!newer.length) await setProfilePhoto(id, pet.photo_path, profile);
    } catch (e) {
      console.error('[pet visits] foto de perfil', e);
      return NextResponse.json({ ok: true, profileFailed: true });
    }
  }
  return NextResponse.json({ ok: true });
}

/** DELETE { visitId } -> borra una visita cargada por error, con su foto */
export async function DELETE(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  const b = await req.json().catch(() => null);
  if (!isUuid(id) || !isUuid(b?.visitId)) return bad('Visita inválida.');
  const { data, error } = await db().from('pet_visits').delete().eq('id', b.visitId).eq('pet_id', id).select('photo_path').maybeSingle();
  if (error) return bad('No se pudo borrar la visita.', 500);
  await removePhotos(...visitFiles(data?.photo_path));
  return NextResponse.json({ ok: true });
}
