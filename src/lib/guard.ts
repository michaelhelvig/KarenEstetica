import { NextResponse } from 'next/server';
import { isAdmin } from './adminAuth';
import { isBlocked } from './subscription';

/**
 * Primera línea de toda ruta de /api/admin: 401 sin sesión, 402 si el abono está vencido, null si puede seguir.
 * `evenBlocked`: para lo poco que se puede seguir consultando con el abono vencido.
 */
export async function denied(evenBlocked = false) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  if (!evenBlocked && (await isBlocked())) return NextResponse.json({ error: 'El abono del sistema está vencido.' }, { status: 402 });
  return null;
}
