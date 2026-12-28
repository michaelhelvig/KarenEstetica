// Service worker del panel (código de navegador): hace falta para instalar la app y para las notificaciones.
export const PUSH_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';

function keyToBytes(b64: string) {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
export const subscribePush = (reg: ServiceWorkerRegistration) =>
  reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(PUSH_KEY) });

/** Cuando el panel estaba en /admin, el service worker y las notificaciones quedaron atados a esa dirección: se pasan a la raíz. */
async function moveFromAdmin(reg: ServiceWorkerRegistration) {
  const old = (await navigator.serviceWorker.getRegistrations()).find((r) => new URL(r.scope).pathname === '/admin');
  if (!old) return;
  const sub = await old.pushManager?.getSubscription();
  if (sub && Notification.permission === 'granted') {
    await navigator.serviceWorker.ready;
    if (!(await reg.pushManager.getSubscription())) await subscribePush(reg); // PushToggle la registra en la base
    await sub.unsubscribe(); // la base borra la vieja sola, la próxima vez que se le mande algo
  }
  await old.unregister();
}

let registration: Promise<ServiceWorkerRegistration | null> | null = null;

/** Registra el service worker una sola vez por carga. null si no se puede (sólo funciona en la versión publicada). */
export function registerSW() {
  return (registration ??= (async () => {
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return null;
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await moveFromAdmin(reg).catch((e) => console.error('[service worker]', e));
      return reg;
    } catch { return null; }
  })());
}
