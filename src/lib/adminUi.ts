// Utilidades compartidas por las pantallas del panel (código de navegador).
import { addDays } from './dates';

export const input = 'rounded-xl border-2 border-ink/10 bg-white px-3 py-2 text-base focus:border-rose focus:outline-none';
export const label = 'mb-1 block text-sm font-semibold';
export const btnPrimary = 'rounded-xl bg-rose px-4 py-2.5 font-semibold text-white transition hover:bg-rose-dark disabled:opacity-50';
export const btnGhost = 'rounded-xl border-2 border-ink/15 px-4 py-2 font-semibold transition hover:border-ink/30 disabled:opacity-50';

export const fmt = (d: string) => d.split('-').reverse().join('/');
export const todayAR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
/** "Hoy · 28/12/2026", "Mañana · …" o "Martes, 5 de enero" */
export function dayTitle(date: string, today: string) {
  if (date === today) return `Hoy · ${fmt(date)}`;
  if (date === addDays(today, 1)) return `Mañana · ${fmt(date)}`;
  const t = new Date(date + 'T00:00:00').toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
/** "Próximo turno: 14/1", "Última visita: 20/11" (con el año, si no es el actual) o "Sin visitas". */
export function lastSeen(p: { next_appt: string | null; last_visit: string | null }) {
  const [y, m, d] = (p.next_appt ?? p.last_visit ?? '').split('-').map(Number);
  if (!y) return 'Sin visitas';
  return p.next_appt ? `Próximo turno: ${d}/${m}` : `Última visita: ${d}/${m}${y === Number(todayAR().slice(0, 4)) ? '' : `/${y}`}`;
}
export const money = (n: number) => `$${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;

export const kilos = (n: number) => `${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg`;

/** "15.000" / "$ 15.000,50" -> "15000" (pesos enteros). */
export const digits = (s: string) => s.split(',')[0].replace(/\D/g, '').slice(0, 8);
/** Peso mientras se escribe, con coma y hasta dos decimales: "12.5" -> "12,5" */
export const decimal = (s: string) => /^\d{0,3}(,\d{0,2})?/.exec(s.replace('.', ',').replace(/[^\d,]/g, ''))![0];
/** "15000" -> "15.000" mientras se escribe. */
export const thousands = (d: string) => (d ? Number(d).toLocaleString('es-AR', { useGrouping: true }) : '');

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
/** "2026-12" -> "Diciembre 2026" */
export const monthName = (ym: string) => `${MESES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
/** Mes a `n` meses de distancia: ("2026-12", 1) -> "2027-01" */
export const shiftMonth = (ym: string, n: number) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);

/** Link de WhatsApp. A los celulares argentinos de 10 dígitos (11 2345 6789) les agrega el 549. */
export function waLink(phone: string) {
  const d = phone.replace(/\D/g, '').replace(/^0(?=\d{10}$)/, '');
  return `https://wa.me/${d.length === 10 ? `549${d}` : d}`;
}

/**
 * Última respuesta de cada GET. Al volver a una sección se muestra al instante lo último que se vio,
 * y mientras tanto se pide de nuevo. Vive en memoria: se vacía al recargar la página o cerrar sesión.
 */
const cache = new Map<string, unknown>();
export const peek = <T,>(url: string) => cache.get(url) as T | undefined;
export const patchCache = <T,>(url: string, fn: (old: T) => T) => { if (cache.has(url)) cache.set(url, fn(cache.get(url) as T)); };
/** Pide algo por adelantado, si todavía no se tiene. */
export const preload = (url: string) => { if (!cache.has(url)) api(url); };

export const PETS_URL = '/api/admin/pets';
export const petUrl = (id: string) => `${PETS_URL}/${id}`;
export const summaryUrl = (month: string) => `/api/admin/summary?month=${month}`;

export const UNAUTHORIZED = 'admin-unauthorized';
export const PAYMENT_REQUIRED = 'admin-payment-required';

/** fetch para el panel: nunca lanza error. Si la sesión venció, avisa para que se muestre el login. */
export async function api<T = unknown>(url: string, method = 'GET', body?: object | Blob | FormData): Promise<{ data: T; error: null } | { data: null; error: string }> {
  try {
    const r = await fetch(url, body instanceof FormData ? { method, body } : body instanceof Blob
      ? { method, headers: { 'Content-Type': body.type }, body }
      : { method, ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    if (r.status === 401) window.dispatchEvent(new Event(UNAUTHORIZED));
    if (r.status === 402) window.dispatchEvent(new Event(PAYMENT_REQUIRED)); // abono vencido
    const d = await r.json().catch(() => null);
    if (!r.ok) return { data: null, error: d?.error ?? 'Algo salió mal. Probá de nuevo.' };
    if (method === 'GET') cache.set(url, d);
    return { data: d as T, error: null };
  } catch {
    return { data: null, error: 'Sin conexión. Probá de nuevo.' };
  }
}
