import * as webpush from 'web-push';
import { db } from './supabase';

let ready = false;
function setup() {
  if (ready) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? 'mailto:admin@example.com', pub, priv);
  ready = true;
  return true;
}

/**
 * Envía una notificación a los dispositivos que las activaron: los de una cuenta, o los de todas si no se pasa `email`.
 * Nunca lanza error: si falla, sólo lo registra. Devuelve a cuántos dispositivos se entregó.
 * `tag`: una notificación reemplaza a la anterior que tenga el mismo.
 */
export async function sendPush(payload: { title: string; body: string; url?: string; tag?: string }, email?: string): Promise<number> {
  let sent = 0;
  try {
    if (!setup()) { console.warn('[push] faltan NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY'); return 0; }
    const all = db().from('push_subscriptions').select('id,endpoint,p256dh,auth');
    const { data, error } = await (email ? all.eq('email', email) : all);
    if (error) throw error;
    const body = JSON.stringify(payload);
    await Promise.all(data.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 60 * 60 * 24, urgency: 'high' });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db().from('push_subscriptions').delete().eq('id', s.id); // dispositivo dado de baja
        else console.error('[push]', code ?? e);
      }
    }));
  } catch (e) {
    console.error('[push] ¿ejecutaste sql/notificaciones.sql?', e);
  }
  return sent;
}
