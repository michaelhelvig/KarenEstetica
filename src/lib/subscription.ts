import { randomUUID } from 'crypto';
import { db } from './supabase';
import { money } from './adminUi';
import { addDays, formatDateAR, nowAR } from './dates';
import { cancelLink, createLink, galioReady, getLink, getPayment } from './galiopay';

/** Con cuántos días de anticipación se avisa. */
const NOTICE_DAYS = 5;

/** soon: por vencer o vence hoy | grace: vencido, todavía puede usarlo | blocked: sólo puede pagar */
export type SubStatus = 'ok' | 'soon' | 'grace' | 'blocked';
export type Subscription =
  | { status: 'ok' }
  | { status: Exclude<SubStatus, 'ok'>; period: string; due: string; lastDay: string; amount: number; fee: number };
type Config = { first_due: string; amount: number; fee: number; grace_days: number };

/** Busca el mes más viejo sin pagar que ya se pueda cobrar. */
export function statusOn(today: string, c: Config, paid: Set<string>): Subscription {
  let due = c.first_due;
  while (addDays(due, -NOTICE_DAYS) <= today) {
    const period = due.slice(0, 7);
    if (!paid.has(period)) {
      const lastDay = addDays(due, c.grace_days);
      return { status: today <= due ? 'soon' : today <= lastDay ? 'grace' : 'blocked', period, due, lastDay, amount: c.amount, fee: c.fee };
    }
    due = `${addDays(`${period}-01`, 31).slice(0, 7)}${due.slice(7)}`; // mismo día del mes siguiente
  }
  return { status: 'ok' };
}

/** Lanza error si no se puede leer la base. Sin claves de Galiopay cuenta como apagado: no habría cómo pagar. */
async function load(): Promise<Subscription> {
  if (!galioReady()) return { status: 'ok' };
  const [config, paid] = await Promise.all([
    db().from('subscription').select('active,first_due,amount,fee,grace_days').eq('id', 1).maybeSingle(),
    db().from('subscription_payments').select('period').not('paid_at', 'is', null),
  ]);
  if (config.error || paid.error) throw config.error ?? paid.error;
  if (!config.data?.active) return { status: 'ok' };
  return statusOn(nowAR().date, config.data, new Set(paid.data!.map((p) => p.period)));
}

/** Qué recordar ese día: cuando empieza el aviso, el día que vence y el último antes del bloqueo. */
export function reminderOn(today: string, s: Subscription) {
  if (s.status === 'ok') return null;
  const body = `Son ${money(s.amount + s.fee)}. Tocá para pagar.`;
  if (today === s.due) return { title: 'Hoy vence el abono del sistema', body };
  if (today === s.lastDay) return { title: 'Último día para pagar el abono', body: `Desde mañana el sistema queda bloqueado. ${body}` };
  if (today === addDays(s.due, -NOTICE_DAYS)) return { title: `El abono del sistema vence el ${formatDateAR(s.due).slice(0, 5)}`, body };
  return null;
}

let freeUntil = 0; // evita consultar la base en cada pedido; un bloqueo nunca se recuerda, para que pagar habilite al instante

/** ¿Hay que frenar el uso? Si algo falla al averiguarlo, no: un problema nuestro no puede dejar a Karen sin agenda. */
export async function isBlocked() {
  if (Date.now() < freeUntil) return false;
  try {
    if ((await load()).status === 'blocked') return true;
  } catch (e) {
    console.error('[abono] ¿ejecutaste sql/abono.sql?', e);
  }
  freeUntil = Date.now() + 60_000;
  return false;
}

const rowOf = async (period: string) => {
  const { data, error } = await db().from('subscription_payments').select('*').eq('period', period).maybeSingle();
  if (error) throw error;
  return data;
};

/** Estado actual. Si hay un link generado, le pregunta a Galiopay si ya se pagó, por si el aviso no llegó. */
export async function currentSubscription(): Promise<Subscription> {
  const s = await load();
  if (s.status === 'ok') return s;
  try {
    const row = await rowOf(s.period);
    if (!row?.link_id) return s;
    const link = await getLink(row.link_id, row.link_proof);
    if (link?.paymentId && (await confirmPayment(link.paymentId))) return load();
  } catch (e) {
    console.error('[abono] no se pudo consultar el pago', e);
  }
  return s;
}

/** Link para pagar el mes que corresponde. Reutiliza el anterior si sigue sirviendo. null = no hay nada para pagar. */
export async function paymentUrl(origin: string): Promise<string | null> {
  const s = await currentSubscription();
  if (s.status === 'ok') return null;
  const total = s.amount + s.fee;
  const row = await rowOf(s.period);
  if (row?.link_id) {
    const pending = (await getLink(row.link_id, row.link_proof))?.status === 'pending';
    if (pending && row.total === total) return row.link_url;
    if (pending) await cancelLink(row.link_id); // cambió el precio
  }
  const link = await createLink({
    items: [
      { title: `Abono mensual del sistema (${s.period.split('-').reverse().join('/')})`, price: s.amount },
      ...(s.fee ? [{ title: 'Comisiones', price: s.fee }] : []),
    ],
    reference: `abono-${s.period}-${randomUUID().slice(0, 8)}`,
    backUrl: `${origin}/pago`,
    // En localhost Galiopay no puede avisar: ahí el pago se detecta al volver al panel.
    notificationUrl: origin.startsWith('https://') ? `${origin}/api/galiopay` : undefined,
  });
  const { error } = await db().from('subscription_payments')
    .upsert({ period: s.period, total, link_id: link.id, link_proof: link.proofToken, link_url: link.url }, { onConflict: 'period' });
  if (error) throw error;
  return link.url;
}

/** Comprueba el pago contra Galiopay y, si está aprobado, marca el mes como pago. Se puede repetir sin problema. */
export async function confirmPayment(paymentId: string): Promise<boolean> {
  const p = await getPayment(paymentId);
  const period = /^abono-(\d{4}-\d{2})-/.exec(p?.referenceId ?? '')?.[1];
  if (!p || !period || p.status !== 'approved' || p.currency !== 'ARS') return false;
  const row = await rowOf(period);
  if (!row) return false;
  if (row.paid_at) {
    if (row.payment_id !== paymentId) console.error(`[abono] ${period} ya estaba pago y entró otro pago: ${paymentId}. Hay que devolverlo.`);
    return true;
  }
  if (!(Number(p.amount) >= row.total)) {
    console.error(`[abono] el pago ${paymentId} (${p.amount}) es menor a lo que corresponde (${row.total})`);
    return false;
  }
  const { error } = await db().from('subscription_payments')
    .update({ payment_id: paymentId, paid_at: new Date().toISOString() }).eq('period', period).is('paid_at', null);
  if (error) throw error;
  return true;
}
