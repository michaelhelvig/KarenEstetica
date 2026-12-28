import { NextResponse } from 'next/server';
import { nowAR } from '@/lib/dates';
import { sendPush } from '@/lib/push';
import { currentSubscription, reminderOn } from '@/lib/subscription';

export const dynamic = 'force-dynamic';

/** La llama Vercel una vez por día (vercel.json), entre las 10 y las 11 de Argentina, con CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  try {
    const reminder = reminderOn(nowAR().date, await currentSubscription());
    const sent = reminder ? await sendPush({ ...reminder, tag: 'abono' }) : 0;
    console.log('[cron abono]', reminder?.title ?? 'nada para avisar', '→', sent);
    return NextResponse.json({ reminder: reminder?.title ?? null, sent });
  } catch (e) {
    console.error('[cron abono]', e);
    return NextResponse.json({ error: 'No se pudo revisar el abono' }, { status: 500 });
  }
}
