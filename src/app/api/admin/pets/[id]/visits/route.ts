import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { nowAR } from '@/lib/dates';
import { cropOf, isPhoto, profileFromVisit, removePhotos, removePhotosLater, setProfilePath, uploadPhoto, visitFiles } from '@/lib/petPhotos';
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

  if (!isUuid(id)) return bad('No encontramos esa ficha.', 404);
  const [pet, newer] = await Promise.all([
    db().from('pets').select('photo_path').eq('id', id).maybeSingle(),
    // La foto de perfil es la de la última visita: si se carga una visita vieja, no pisa una más nueva.
    db().from('pet_visits').select('id').eq('pet_id', id).gt('visit_date', date).not('photo_path', 'is', null).limit(1),
  ]);
  if (!pet.data) return bad('No encontramos esa ficha.', 404);

  // Primero las fotos, todas a la vez: si algo falla no se guarda nada, y se puede reintentar sin duplicar la visita.
  const path = photo ? `${randomUUID()}.jpg` : null;
  const profilePath = profile && newer.data?.length === 0 ? `${randomUUID()}.jpg` : null;
  let visit;
  try {
    const uploads = await Promise.allSettled([
      path && uploadPhoto(photo!, path), path && profile && uploadPhoto(profile, cropOf(path)), profilePath && uploadPhoto(profile!, profilePath),
    ]);
    for (const u of uploads) if (u.status === 'rejected') throw u.reason;
    const r = await db().from('pet_visits').insert({ pet_id: id, visit_date: date, amount, service, photo_path: path })
      .select('id,visit_date,amount,service,photo_path').single();
    if (r.error) throw r.error;
    visit = r.data;
  } catch (e) {
    console.error('[pet visits] ¿ejecutaste sql/resumen.sql?', e);
    await removePhotos(...visitFiles(path), profilePath);
    return bad('No se pudo guardar la visita. Probá de nuevo.', 500);
  }
  if (!profilePath) return NextResponse.json({ visit, photo_path: pet.data.photo_path });
  try {
    await setProfilePath(id, pet.data.photo_path, profilePath);
    return NextResponse.json({ visit, photo_path: profilePath });
  } catch (e) {
    console.error('[pet visits] foto de perfil', e);
    return NextResponse.json({ visit, photo_path: pet.data.photo_path, profileFailed: true });
  }
}

/**
 * DELETE { visitId } -> borra una visita cargada por error, con su foto.
 * Si era la última con foto, la de perfil pasa a ser la de la visita anterior; si no queda ninguna, se quita.
 */
export async function DELETE(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  const b = await req.json().catch(() => null);
  if (!isUuid(id) || !isUuid(b?.visitId)) return bad('Visita inválida.');
  const [pet, withPhoto] = await Promise.all([
    db().from('pets').select('photo_path').eq('id', id).maybeSingle(),
    db().from('pet_visits').select('id,photo_path').eq('pet_id', id).not('photo_path', 'is', null)
      .order('visit_date', { ascending: false }).order('created_at', { ascending: false }).limit(2),
  ]);
  if (pet.error || withPhoto.error) return bad('No se pudo borrar la visita.', 500);
  const { data, error } = await db().from('pet_visits').delete().eq('id', b.visitId).eq('pet_id', id).select('photo_path').maybeSingle();
  if (error) return bad('No se pudo borrar la visita.', 500);
  removePhotosLater(...visitFiles(data?.photo_path));
  const [last, previous] = withPhoto.data;
  let photo_path: string | null = pet.data?.photo_path ?? null;
  if (pet.data && data && last?.id === b.visitId) {
    try {
      photo_path = await profileFromVisit(id, pet.data.photo_path, previous?.photo_path ?? null);
    } catch (e) {
      console.error('[pet visits] foto de perfil', e);
      return NextResponse.json({ photo_path, profileFailed: true });
    }
  }
  return NextResponse.json({ photo_path });
}
