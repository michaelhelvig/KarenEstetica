import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { denied } from '@/lib/guard';
import { APPT_FIELDS, expireStale, loadConfig } from '@/lib/availability';
import { isTime, nowAR } from '@/lib/dates';
import { isRealDate, isUuid, norm, toAmount } from '@/lib/pets';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** POST /api/admin/appointments -> turno agendado a mano por la dueña. Queda confirmado, con o sin seña. Entran hasta dos por horario. */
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

  try {
    const [config] = await Promise.all([loadConfig(), expireStale()]);
    const add = (seat: number) => db().from('appointments').insert({
      pet_id: isUuid(b.petId) ? b.petId : null, pet_name: petName, owner_name: ownerName, phone, service: service || null,
      appt_date: date, appt_time: time, deposit_amount: deposit ?? config.deposit_amount,
      status: 'confirmed', paid_at: deposit ? new Date().toISOString() : null, seat,
    }).select(APPT_FIELDS).single();
    let { data, error } = await add(1);
    if (error?.code === '23505') { // el primer lugar está ocupado: va en el segundo, salvo que sea este mismo turno repetido (por ejemplo, un reintento sin señal)
      const { data: there } = await db().from('appointments').select('pet_name,owner_name')
        .eq('appt_date', date).eq('appt_time', time).in('status', ['pending', 'confirmed']);
      if (there?.some((a) => norm(a.pet_name) === norm(petName) && norm(a.owner_name) === norm(ownerName))) return bad(`${petName} ya tiene turno en ese horario.`, 409);
      ({ data, error } = await add(2));
    }
    if (error?.code === '23505') return bad('Ya hay dos turnos en ese horario. Elegí otro.', 409);
    if (error) throw error;
    return NextResponse.json({ appointment: data });
  } catch (e) {
    console.error('[admin appointments] ¿ejecutaste sql/raza_dos_turnos_abono15.sql?', e);
    return bad('No se pudo agendar el turno. Probá de nuevo.', 500);
  }
}
