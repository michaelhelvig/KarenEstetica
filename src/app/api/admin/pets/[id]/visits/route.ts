import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { nowAR } from '@/lib/dates';
import { isRealDate, isUuid, toAmount } from '@/lib/pets';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** POST { date, amount, service } -> registra una visita */
export async function POST(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  const b = await req.json().catch(() => null);
  const amount = toAmount(b?.amount);
  if (!isUuid(id)) return bad('No encontramos esa ficha.', 404);
  if (!isRealDate(b?.date) || b.date > nowAR().date) return bad('Elegí una fecha de hoy o anterior.');
  if (amount === null) return bad('Completá cuánto se cobró.');
  const service = String(b.service ?? '').trim().slice(0, 1000) || null;
  const { error } = await db().from('pet_visits').insert({ pet_id: id, visit_date: b.date, amount, service });
  if (error) {
    console.error('[pet visits]', error);
    return bad('No se pudo guardar la visita.', 500);
  }
  return NextResponse.json({ ok: true });
}

/** DELETE { visitId } -> borra una visita cargada por error */
export async function DELETE(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  const { id } = await params;
  const b = await req.json().catch(() => null);
  if (!isUuid(id) || !isUuid(b?.visitId)) return bad('Visita inválida.');
  const { error } = await db().from('pet_visits').delete().eq('id', b.visitId).eq('pet_id', id);
  if (error) return bad('No se pudo borrar la visita.', 500);
  return NextResponse.json({ ok: true });
}
