import { NextResponse } from 'next/server';
import { confirmFromPayment } from '@/lib/confirmPayment';

export const dynamic = 'force-dynamic';

/**
 * Webhook de Mercado Pago. No confiamos en el cuerpo: sólo tomamos el id del pago
 * y lo consultamos a la API de MP con nuestro token (ver confirmFromPayment).
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const body = await req.json().catch(() => ({}));
  const type = url.searchParams.get('type') ?? url.searchParams.get('topic') ?? body?.type;
  const paymentId = url.searchParams.get('data.id') ?? body?.data?.id ?? (type === 'payment' ? url.searchParams.get('id') : null);
  console.log('[mp webhook] recibido', { type, paymentId });
  if (type !== 'payment' || !paymentId) return NextResponse.json({ ok: true });

  try {
    const r = await confirmFromPayment(String(paymentId));
    console.log('[mp webhook] pago', paymentId, '→', r.result);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[mp webhook]', e);
    return NextResponse.json({ error: 'retry' }, { status: 500 }); // MP reintenta
  }
}
