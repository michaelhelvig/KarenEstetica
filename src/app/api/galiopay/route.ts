import { NextResponse } from 'next/server';
import { confirmPayment } from '@/lib/subscription';

export const dynamic = 'force-dynamic';

/**
 * Aviso de Galiopay (sin sesión: lo llama su servidor). No confiamos en el cuerpo:
 * sólo tomamos el id del pago y lo consultamos a su API con nuestra clave.
 */
export async function POST(req: Request) {
  const id = (await req.json().catch(() => null))?.id;
  if (typeof id !== 'string' || !/^[\w-]{8,64}$/.test(id)) return NextResponse.json({ ok: true });
  try {
    console.log('[galiopay] pago', id, '→', (await confirmPayment(id)) ? 'confirmado' : 'ignorado');
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[galiopay]', e);
    return NextResponse.json({ error: 'retry' }, { status: 500 });
  }
}
