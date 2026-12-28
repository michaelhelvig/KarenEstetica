import { createHash, randomUUID } from 'crypto';
import { cookies } from 'next/headers';
import { after } from 'next/server';
import { db } from './supabase';
import { formatDateAR, nowAR } from './dates';
import { isUuid } from './pets';
import { sendPush } from './push';

const COOKIE = 'device';

/** "iPhone (Safari)", "Windows (Chrome)"… */
export function deviceName(ua: string) {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  const browser = /Edg/.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return os && browser ? `${os} (${browser})` : os || browser || 'un dispositivo sin identificar';
}

/** El dispositivo se reconoce por un código al azar guardado en una cookie que el navegador no puede leer por código. */
async function deviceId() {
  const store = await cookies();
  const old = store.get(COOKIE)?.value;
  const id = isUuid(old) ? old : randomUUID();
  // Se renueva en cada ingreso; 400 días es lo máximo que aceptan los navegadores.
  store.set(COOKIE, id, { httpOnly: true, sameSite: 'lax', path: '/', secure: !!process.env.VERCEL, maxAge: 400 * 86400 });
  return { hash: createHash('sha256').update(id).digest('hex'), isNew: id !== old };
}

/** Guarda el dispositivo para esa cuenta. Devuelve true si no estaba. */
async function save(hash: string, email: string, ua: string) {
  const { data, error } = await db().from('known_devices')
    .upsert({ device_hash: hash, email, user_agent: ua.slice(0, 200) }, { onConflict: 'device_hash,email', ignoreDuplicates: true }).select('email');
  if (error) throw error;
  return data.length > 0;
}

/** Después de un ingreso correcto: si el dispositivo es nuevo para la cuenta, avisa a los que tienen notificaciones. Nunca traba el ingreso. */
export async function noticeLogin(email: string, ua: string) {
  const { hash } = await deviceId();
  after(async () => {
    try {
      if (!(await save(hash, email, ua))) return;
      const { date, minutes } = nowAR();
      const time = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
      await sendPush({
        title: 'Ingreso desde un dispositivo nuevo',
        body: `Entraron con tu cuenta desde ${deviceName(ua)} el ${formatDateAR(date).slice(0, 5)} a las ${time}. Si no fuiste vos, avisá enseguida.`,
      }, email);
    } catch (e) {
      console.error('[dispositivos] ¿ejecutaste sql/notificaciones.sql?', e);
    }
  });
}

/** Quien activa las notificaciones ya tenía la sesión abierta: se reconoce su dispositivo sin avisar. */
export async function trustDevice(email: string, ua: string) {
  const { hash, isNew } = await deviceId();
  if (isNew) await save(hash, email, ua);
}
