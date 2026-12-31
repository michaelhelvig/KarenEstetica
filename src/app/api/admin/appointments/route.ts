import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { denied } from '@/lib/guard';
import { APPT_FIELDS, expireStale, loadConfig } from '@/lib/availability';
import { isTime, nowAR } from '@/lib/dates';
import { findPet, isRealDate, isUuid, MAX_SEATS, norm, parsePet, toAmount, type PetFields } from '@/lib/pets';

export const dynamic = 'force-dynamic';
/** Lo que se puede corregir de una ficha existente al agendar. El nombre del perrito se cambia sólo desde su ficha. */
const EDITABLE: (keyof PetFields)[] = ['phone', 'extra_phones', 'address', 'transfer_fee', 'size', 'weight', 'breed', 'behavior'];
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Vincula el turno, ya guardado, con su ficha: actualiza lo que se cambió en la elegida, o crea una nueva si el perrito no tenía.
 * Devuelve un aviso para mostrar, o null si salió todo bien.
 */
async function savePet(apptId: string, petId: string | null, pet: PetFields, changed: unknown, isNew: boolean): Promise<{ petId: string | null; warning: string | null }> {
  try {
    if (petId) {
      const keys = EDITABLE.filter((k) => Array.isArray(changed) && changed.includes(k));
      if (keys.length) {
        const { error } = await db().from('pets').update(Object.fromEntries(keys.map((k) => [k, pet[k]]))).eq('id', petId);
        if (error) throw error;
      }
      if (Array.isArray(changed) && changed.includes('owner_name')) { // sólo si la ficha no tenía dueño
        const { error } = await db().from('pets').update({ owner_name: pet.owner_name }).eq('id', petId).is('owner_name', null);
        if (error) throw error;
      }
      return { petId, warning: null };
    }
    let id: string | null = null;
    if (!isNew) { // se vuelve a buscar acá: la pantalla pudo quedar con una lista vieja
      const { data, error } = await db().from('pets').select('id,name,owner_name,phone,extra_phones');
      if (error) throw error;
      id = findPet({ pet_name: pet.name, owner_name: pet.owner_name ?? '', phone: pet.phone ?? '' }, data);
    }
    const warning = id ? `${pet.name} ya tenía ficha, así que el turno quedó vinculado a esa. Revisá que sus datos estén al día.` : null;
    if (!id) {
      const { data, error } = await db().from('pets').insert(pet).select('id').single();
      if (error) throw error;
      id = data.id as string;
    }
    const { error } = await db().from('appointments').update({ pet_id: id }).eq('id', apptId);
    if (error) throw error;
    return { petId: id, warning };
  } catch (e) {
    console.error('[admin appointments] ficha', e);
    return { petId, warning: `El turno de ${pet.name} quedó agendado, pero no se pudieron guardar los datos de su ficha. Revisala desde el turno.` };
  }
}

/** POST /api/admin/appointments -> turno agendado a mano por la dueña. Queda confirmado, con o sin seña. Entran hasta MAX_SEATS por horario. */
export async function POST(req: Request) {
  const no = await denied(); if (no) return no;
  const b = await req.json().catch(() => null);
  const petName = String(b?.petName ?? '').trim().slice(0, 60);
  const ownerName = String(b?.ownerName ?? '').trim().slice(0, 80);
  const phone = String(b?.phone ?? '').replace(/[^\d+]/g, '').slice(0, 20);
  const service = String(b?.service ?? '').trim().slice(0, 80);
  const { date, time } = b ?? {};
  const deposit = b?.deposit === null ? null : toAmount(b?.deposit) || undefined; // null = no dejó seña

  if (!petName || !ownerName) return bad('Completá el nombre del perrito y del dueño.');
  if (!isRealDate(date) || date < nowAR().date) return bad('Elegí una fecha de hoy en adelante.');
  if (!isTime(time) || time > '23:59' || time.slice(3) > '59') return bad('Elegí un horario.');
  if (deposit === undefined) return bad('Indicá si abonó la seña y cuánto dejó.');
  const p = parsePet({ phone: b.phone, ...b.pet, name: petName, owner_name: ownerName });
  if ('error' in p) return bad(p.error);
  const petId = isUuid(b.petId) ? b.petId : null;

  try {
    const [config] = await Promise.all([loadConfig(), expireStale()]);
    const add = (seat: number) => db().from('appointments').insert({
      pet_id: petId, pet_name: petName, owner_name: ownerName, phone, service: service || null,
      appt_date: date, appt_time: time, deposit_amount: deposit ?? config.deposit_amount,
      status: 'confirmed', paid_at: deposit ? new Date().toISOString() : null, seat,
    }).select(APPT_FIELDS).single();
    let { data, error } = await add(1);
    if (error?.code === '23505') { // el primer lugar está ocupado: va en el que siga libre, salvo que sea este mismo turno repetido (por ejemplo, un reintento sin señal)
      const { data: there } = await db().from('appointments').select('pet_name,owner_name')
        .eq('appt_date', date).eq('appt_time', time).in('status', ['pending', 'confirmed']);
      if (there?.some((a) => norm(a.pet_name) === norm(petName) && norm(a.owner_name) === norm(ownerName))) return bad(`${petName} ya tiene turno en ese horario.`, 409);
      for (let seat = 2; seat <= MAX_SEATS && error?.code === '23505'; seat++) ({ data, error } = await add(seat));
    }
    if (error?.code === '23505') return bad(`Ya hay ${MAX_SEATS} turnos en ese horario. Elegí otro.`, 409);
    if (error) throw error;
    const saved = await savePet(data!.id, petId, p.fields, b.changed, b.newPet === true);
    return NextResponse.json({ appointment: { ...data, pet_id: saved.petId }, warning: saved.warning });
  } catch (e) {
    console.error('[admin appointments] ¿ejecutaste sql/tres_turnos.sql?', e);
    return bad('No se pudo agendar el turno. Probá de nuevo.', 500);
  }
}

/** PATCH { id, service, date, time } -> corrige un turno ya agendado, sin tocar la seña ni la ficha. Si el día ya pasó, sólo cambia el servicio. */
export async function PATCH(req: Request) {
  const no = await denied(); if (no) return no;
  const b = await req.json().catch(() => null);
  const service = String(b?.service ?? '').trim().slice(0, 80) || null;
  const { id, date, time } = b ?? {};
  if (!isUuid(id)) return bad('Turno inválido.');
  if (!isRealDate(date)) return bad('Elegí una fecha.');
  if (!isTime(time) || time > '23:59' || time.slice(3) > '59') return bad('Elegí un horario.');

  try {
    const gone = () => bad('Ese turno ya no está agendado. Puede que se haya cancelado.', 404);
    const { data: old, error: failed } = await db().from('appointments').select('pet_name,owner_name,appt_date,appt_time').eq('id', id).eq('status', 'confirmed').maybeSingle();
    if (failed) throw failed;
    if (!old) return gone();
    const save = (fields: object) => db().from('appointments').update({ service, ...fields }).eq('id', id).eq('status', 'confirmed').select(APPT_FIELDS).maybeSingle();

    let result;
    if (date === old.appt_date && time === old.appt_time.slice(0, 5)) result = await save({});
    else {
      const today = nowAR().date;
      if (old.appt_date < today) return bad('Ese turno ya pasó: sólo se puede cambiar el servicio.');
      if (date < today) return bad('Elegí una fecha de hoy en adelante.');
      await expireStale();
      const { data: there, error } = await db().from('appointments').select('pet_name,owner_name')
        .eq('appt_date', date).eq('appt_time', time).in('status', ['pending', 'confirmed']);
      if (error) throw error;
      if (there.some((a) => norm(a.pet_name) === norm(old.pet_name) && norm(a.owner_name) === norm(old.owner_name))) return bad(`${old.pet_name} ya tiene turno en ese horario.`, 409);
      // Va en el primer lugar libre de ese horario: la base no deja repetirlo.
      for (let seat = 1; seat <= MAX_SEATS; seat++) {
        result = await save({ appt_date: date, appt_time: time, seat });
        if (result.error?.code !== '23505') break;
      }
      if (result?.error?.code === '23505') return bad(`Ya hay ${MAX_SEATS} turnos en ese horario. Elegí otro.`, 409);
    }
    if (result?.error) throw result.error;
    return result?.data ? NextResponse.json({ appointment: result.data }) : gone();
  } catch (e) {
    console.error('[admin appointments] editar', e);
    return bad('No se pudo guardar el cambio. Probá de nuevo.', 500);
  }
}
