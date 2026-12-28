import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/adminAuth';
import { currentSubscription, paymentUrl } from '@/lib/subscription';

export const dynamic = 'force-dynamic';
const bad = (error: string, status: number) => NextResponse.json({ error }, { status });

// Usa isAdmin() y no denied(): con el abono vencido, esto es lo único que tiene que seguir andando.

/** GET -> estado del abono */
export async function GET() {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  try {
    return NextResponse.json(await currentSubscription());
  } catch (e) {
    console.error('[abono] ¿ejecutaste sql/abono.sql?', e);
    return bad('No se pudo consultar el abono.', 500);
  }
}

/** POST -> { url } para pagar en Galiopay (url null = ya está al día) */
export async function POST(req: Request) {
  if (!(await isAdmin())) return bad('No autorizado', 401);
  try {
    return NextResponse.json({ url: await paymentUrl(new URL(req.url).origin) });
  } catch (e) {
    console.error('[abono] no se pudo generar el pago', e);
    return bad('No se pudo abrir el pago. Probá de nuevo en un rato.', 500);
  }
}
