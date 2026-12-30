import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { denied } from '@/lib/guard';
import { nowAR } from '@/lib/dates';
import { cropOf, isPhoto, profileFromVisit, removePhotos, removePhotosLater, setProfilePath, uploadPhoto, visitFiles } from '@/lib/petPhotos';
import { isRealDate, isUuid, toAmount, VISIT_FIELDS } from '@/lib/pets';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

const readFile = async (f: FormDataEntryValue | null | undefined) => (f instanceof Blob ? Buffer.from(await f.arrayBuffer()) : null);

/** Valida lo que llega del formulario de una visita. */
async function parseVisit(f: FormData | null) {
  const date = f?.get('date');
  const amount = f?.get('amount') ? toAmount(Number(f.get('amount'))) : null;
  if (!isRealDate(date) || date > nowAR().date) return { error: 'Elegí una fecha de hoy o anterior.' };
  if (amount === null) return { error: 'Completá el precio del servicio.' };
  const products = toAmount(Number(f?.get('products') || 0)), transport = toAmount(Number(f?.get('transport') || 0));
  if (products === null || transport === null) return { error: 'Revisá los precios de productos y traslado.' };
  const worker_id = Number(f?.get('worker')) || null; // quién lo bañó
  const service = String(f?.get('service') ?? '').trim().slice(0, 1000) || null;
  const photo = await readFile(f?.get('photo')), profile = await readFile(f?.get('profile'));
  if ((photo && !isPhoto(photo)) || (profile && !isPhoto(profile))) return { error: 'La foto no es válida.' };
  return { fields: { visit_date: date, amount, products, transport, worker_id, service }, photo, profile };
}

/** Las últimas visitas con foto, de la más nueva a la más vieja: la primera es la que da la foto de perfil. */
const withPhotos = (id: string) => db().from('pet_visits').select('id,photo_path').eq('pet_id', id).not('photo_path', 'is', null)
  .order('visit_date', { ascending: false }).order('created_at', { ascending: false }).limit(2);

/**
 * POST (formulario: date, amount, products, transport, worker, service, photo?, profile?) -> registra una visita.
 * photo: la foto completa, se ve al tocarla. profile: la misma ya encuadrada, para el historial y la foto de perfil.
 */
export async function POST(req: Request, { params }: Ctx) {
  const no = await denied(); if (no) return no;
  const { id } = await params;
  const f = await req.formData().catch(() => null);
  const v = await parseVisit(f);
  if ('error' in v) return bad(v.error!);
  const { fields, photo, profile } = v, date = fields.visit_date;
  if (!fields.worker_id) return bad('Elegí quién lo bañó.');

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
    const r = await db().from('pet_visits').insert({ pet_id: id, ...fields, photo_path: path })
      .select(VISIT_FIELDS).single();
    if (r.error) throw r.error;
    visit = r.data;
  } catch (e) {
    console.error('[pet visits] ¿ejecutaste sql/facturacion.sql?', e);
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
 * PATCH (formulario: visitId, los mismos datos y removePhoto?) -> corrige una visita.
 * La de perfil cambia sólo si, con la corrección, la última visita con foto pasa a ser otra o tiene otra foto.
 */
export async function PATCH(req: Request, { params }: Ctx) {
  const no = await denied(); if (no) return no;
  const { id } = await params;
  const f = await req.formData().catch(() => null);
  const visitId = f?.get('visitId');
  if (!isUuid(id) || !isUuid(visitId)) return bad('Visita inválida.');
  const v = await parseVisit(f);
  if ('error' in v) return bad(v.error!);
  const { fields, photo, profile } = v;
  const [pet, old, before] = await Promise.all([
    db().from('pets').select('photo_path').eq('id', id).maybeSingle(),
    db().from('pet_visits').select('photo_path,counted').eq('id', visitId).eq('pet_id', id).maybeSingle(),
    withPhotos(id),
  ]);
  if (pet.error || old.error || before.error) return bad('No se pudo guardar la visita. Probá de nuevo.', 500);
  if (!pet.data || !old.data) return bad('No encontramos esa visita. Puede que ya se haya borrado.', 404);
  if (old.data.counted && !fields.worker_id) return bad('Elegí quién lo bañó.');

  const newPhoto = photo ? `${randomUUID()}.jpg` : null;
  const path = newPhoto ?? (f!.get('removePhoto') ? null : old.data.photo_path);
  let visit;
  try {
    const uploads = await Promise.allSettled([newPhoto && uploadPhoto(photo!, newPhoto), newPhoto && profile && uploadPhoto(profile, cropOf(newPhoto))]);
    for (const u of uploads) if (u.status === 'rejected') throw u.reason;
    const r = await db().from('pet_visits').update({ ...fields, photo_path: path }).eq('id', visitId).eq('pet_id', id)
      .select(VISIT_FIELDS).single();
    if (r.error) throw r.error;
    visit = r.data;
  } catch (e) {
    console.error('[pet visits] corregir', e);
    await removePhotos(...visitFiles(newPhoto));
    return bad('No se pudo guardar la visita. Probá de nuevo.', 500);
  }
  if (path !== old.data.photo_path) removePhotosLater(...visitFiles(old.data.photo_path));
  let photo_path: string | null = pet.data.photo_path;
  try {
    const now = await withPhotos(id);
    if (now.error) throw now.error;
    const last = now.data[0]?.photo_path ?? null;
    if (last !== (before.data[0]?.photo_path ?? null)) photo_path = await profileFromVisit(id, photo_path, last);
    return NextResponse.json({ visit, photo_path });
  } catch (e) {
    console.error('[pet visits] foto de perfil', e);
    return NextResponse.json({ visit, photo_path, profileFailed: true });
  }
}

/**
 * DELETE { visitId } -> borra una visita cargada por error, con su foto.
 * Si era la última con foto, la de perfil pasa a ser la de la visita anterior; si no queda ninguna, se quita.
 */
export async function DELETE(req: Request, { params }: Ctx) {
  const no = await denied(); if (no) return no;
  const { id } = await params;
  const b = await req.json().catch(() => null);
  if (!isUuid(id) || !isUuid(b?.visitId)) return bad('Visita inválida.');
  const [pet, withPhoto] = await Promise.all([
    db().from('pets').select('photo_path').eq('id', id).maybeSingle(),
    withPhotos(id),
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
