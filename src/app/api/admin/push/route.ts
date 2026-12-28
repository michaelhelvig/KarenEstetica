import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { sessionEmail } from '@/lib/adminAuth';
import { trustDevice } from '@/lib/devices';
import { denied } from '@/lib/guard';
import { sendPush } from '@/lib/push';

export const dynamic = 'force-dynamic';

/** POST { subscription } -> registra este dispositivo | POST { test: true } -> envía una notificación de prueba */
export async function POST(req: Request) {
  const no = await denied(); if (no) return no;
  const email = await sessionEmail();
  if (!email) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const b = await req.json().catch(() => ({}));

  if (b.test) {
    const sent = await sendPush({ title: 'Notificación de prueba', body: 'Así te van a llegar los avisos.' }, email);
    return sent ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'No se pudo enviar' }, { status: 502 });
  }

  const s = b.subscription;
  if (typeof s?.endpoint !== 'string' || !s.endpoint.startsWith('https://') || typeof s?.keys?.p256dh !== 'string' || typeof s?.keys?.auth !== 'string')
    return NextResponse.json({ error: 'Suscripción inválida' }, { status: 400 });

  const ua = req.headers.get('user-agent') ?? '';
  const { error } = await db().from('push_subscriptions').upsert(
    { email, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, user_agent: ua.slice(0, 200) },
    { onConflict: 'endpoint' },
  );
  if (error) {
    console.error('[push subscribe] ¿ejecutaste sql/notificaciones.sql?', error);
    return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 });
  }
  await trustDevice(email, ua).catch((e) => console.error('[dispositivos]', e));
  return NextResponse.json({ ok: true });
}

/** DELETE { endpoint } -> da de baja este dispositivo */
export async function DELETE(req: Request) {
  const no = await denied(); if (no) return no;
  const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (typeof endpoint === 'string') await db().from('push_subscriptions').delete().eq('endpoint', endpoint);
  return NextResponse.json({ ok: true });
}
