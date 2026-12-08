const API = 'https://api.mercadopago.com';
const token = () => {
  const t = process.env.MP_ACCESS_TOKEN;
  if (!t) throw new Error('Falta MP_ACCESS_TOKEN');
  return t;
};

export const siteUrl = () => {
  let u = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').trim().replace(/\/$/, '');
  // Un dominio público (Vercel, dominio propio) siempre es https. Sólo localhost y redes locales quedan en http.
  if (u.startsWith('http://') && !/^http:\/\/(localhost|127\.|192\.168\.|10\.)/.test(u)) u = u.replace('http://', 'https://');
  return u;
};

export async function createPreference(opts: { appointmentId: string; amount: number; expiresAt: Date }) {
  const site = siteUrl();
  const https = site.startsWith('https://'); // MP exige URL pública https para webhook y auto_return
  const res = await fetch(`${API}/checkout/preferences`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ id: opts.appointmentId, title: 'Seña de turno - Karen Estética Canina', quantity: 1, unit_price: opts.amount, currency_id: 'ARS' }],
      external_reference: opts.appointmentId,
      back_urls: {
        success: `${site}/turno/resultado?s=ok`,
        pending: `${site}/turno/resultado?s=pending`,
        failure: `${site}/turno/resultado?s=error`,
      },
      ...(https && { auto_return: 'approved', notification_url: `${site}/api/mp/webhook` }),
      // La reserva dura 15 minutos: se excluyen los pagos en efectivo (Rapipago, Pago Fácil), que tardan en acreditarse.
      payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }], installments: 1 },
      expires: true,
      expiration_date_to: opts.expiresAt.toISOString(),
      statement_descriptor: 'KAREN ESTETICA',
    }),
  });
  if (!res.ok) throw new Error(`MP preference ${res.status}: ${await res.text()}`);
  return (await res.json()) as { id: string; init_point: string };
}

export async function getPayment(id: string) {
  const res = await fetch(`${API}/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token()}` },
  });
  if (!res.ok) throw new Error(`MP payment ${res.status}`);
  return (await res.json()) as { status: string; external_reference?: string; transaction_amount?: number };
}

/** Busca un pago aprobado asociado a un turno (external_reference). Devuelve su id o null. */
export async function findApprovedPaymentId(externalReference: string): Promise<string | null> {
  const res = await fetch(`${API}/v1/payments/search?external_reference=${encodeURIComponent(externalReference)}&status=approved&limit=1`, {
    headers: { Authorization: `Bearer ${token()}` },
  });
  if (!res.ok) throw new Error(`MP search ${res.status}`);
  const data = (await res.json()) as { results?: { id: number | string }[] };
  return data.results?.[0] ? String(data.results[0].id) : null;
}
