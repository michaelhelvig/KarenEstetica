// API de Galiopay (https://pay.galio.app/docs). Sólo en el servidor: usa la API Key.
const BASE = 'https://pay.galio.app/api';

export const galioReady = () => !!process.env.GALIOPAY_API_KEY && !!process.env.GALIOPAY_CLIENT_ID;

/** Devuelve null si Galiopay responde 404. Cualquier otro problema lanza error. */
async function call<T>(path: string, method = 'GET', body?: object): Promise<T | null> {
  const r = await fetch(BASE + path, {
    method, cache: 'no-store', signal: AbortSignal.timeout(8000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.GALIOPAY_API_KEY}`,
      'x-client-id': process.env.GALIOPAY_CLIENT_ID ?? '',
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Galiopay ${method} ${path.split('?')[0]}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

export type GalioLink = { id: string; url: string; proofToken: string };
export type GalioPayment = { id: string; amount: number; currency: string; status: string; referenceId: string };

export async function createLink(o: { items: { title: string; price: number }[]; reference: string; backUrl: string; notificationUrl?: string }) {
  const link = await call<GalioLink>('/payment-links', 'POST', {
    items: o.items.map((i) => ({ title: i.title, quantity: 1, unitPrice: i.price, currencyId: 'ARS' })),
    referenceId: o.reference,
    backUrl: { success: o.backUrl, failure: o.backUrl },
    ...(o.notificationUrl && { notificationUrl: o.notificationUrl }),
    ...(process.env.GALIOPAY_SANDBOX === 'true' && { sandbox: true }),
  });
  if (!link?.id || !link.proofToken || !link.url?.startsWith('https://')) throw new Error('Galiopay no devolvió el link de pago');
  return link;
}

export const getLink = (id: string, proof: string) =>
  call<{ status: string; paymentId: string | null }>(`/payment-links/${encodeURIComponent(id)}?proof=${encodeURIComponent(proof)}`);
export const cancelLink = (id: string) => call(`/payment-links/${encodeURIComponent(id)}/cancel`, 'POST');
export const getPayment = (id: string) => call<GalioPayment>(`/payments/${encodeURIComponent(id)}`);
