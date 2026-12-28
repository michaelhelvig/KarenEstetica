import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { APPT_FIELDS, expireStale, loadConfig } from '@/lib/availability';
import { isTime, nowAR } from '@/lib/dates';
import { isRealDate, isUuid, toAmount } from '@/lib/pets';

export const dynamic = 'force-dynamic';
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** POST /api/admin/appointments -> turno agendado a mano por la dueña. Queda confirmado, con o sin seña. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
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
    const { data, error } = await db().from('appointments').insert({
      pet_id: isUuid(b.petId) ? b.petId : null, pet_name: petName, owner_name: ownerName, phone, service: service || null,
      appt_date: date, appt_time: time, deposit_amount: deposit ?? config.deposit_amount,
      status: 'confirmed', paid_at: deposit ? new Date().toISOString() : null,
    }).select(APPT_FIELDS).single();
    if (error?.code === '23505') return bad('Ya hay un turno en ese horario. Elegí otro.', 409);
    if (error) throw error;
    return NextResponse.json({ appointment: data });
  } catch (e) {
    console.error('[admin appointments]', e);
    return bad('No se pudo agendar el turno. Probá de nuevo.', 500);
  }
}
