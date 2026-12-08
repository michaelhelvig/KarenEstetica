import { db } from './supabase';
import { findApprovedPaymentId, getPayment } from './mercadopago';
import { notifyNewAppointment, notifyOwner } from './whatsapp';
import { formatDateAR } from './dates';

export type ConfirmResult = 'confirmed' | 'not_approved' | 'refund_pending' | 'not_found';

const when = (a: { appt_date: string; appt_time: string }) => `${formatDateAR(a.appt_date)} ${String(a.appt_time).slice(0, 5)}`;

/**
 * Verifica un pago contra la API de Mercado Pago y, si está aprobado, confirma el turno.
 * Se usa desde el webhook y desde la página de regreso, así que es idempotente:
 * sólo quien logra pasar el turno a "confirmed" envía los avisos (no hay duplicados).
 */
export async function confirmFromPayment(paymentId: string): Promise<{ result: ConfirmResult; appointmentId?: string }> {
  const payment = await getPayment(paymentId);
  const ref = payment.external_reference;
  if (!ref) return { result: 'not_found' };
  if (payment.status !== 'approved') return { result: 'not_approved', appointmentId: ref };

  const { data: current } = await db().from('appointments').select('*').eq('id', ref).maybeSingle();
  if (!current) return { result: 'not_found' };
  if (current.status === 'confirmed') return { result: 'confirmed', appointmentId: ref };
  if (current.status === 'refund_pending') return { result: 'refund_pending', appointmentId: ref };
  if (payment.transaction_amount != null && payment.transaction_amount < Number(current.deposit_amount)) {
    console.error(`[mp] el pago ${paymentId} es menor a la seña del turno ${ref}`);
    return { result: 'not_approved', appointmentId: ref };
  }

  // "pending" = pagó a tiempo | "expired" = pagó después de vencer la reserva pero el horario puede seguir libre
  const { data: appt, error } = await db().from('appointments')
    .update({ status: 'confirmed', mp_payment_id: paymentId, paid_at: new Date().toISOString() })
    .eq('id', ref).in('status', ['pending', 'expired'])
    .select('*').maybeSingle();

  if (appt) {
    await notifyNewAppointment(appt, true);
    return { result: 'confirmed', appointmentId: ref };
  }

  // No se pudo confirmar: el horario ya lo tomó otra persona (23505) o el turno estaba cancelado.
  const { data: now } = await db().from('appointments').select('*').eq('id', ref).maybeSingle();
  if (now?.status === 'confirmed') return { result: 'confirmed', appointmentId: ref }; // otro proceso lo confirmó justo antes
  if (error && error.code !== '23505') throw error;
  if (now) {
    await db().from('appointments').update({ status: 'refund_pending', mp_payment_id: paymentId }).eq('id', ref);
    await notifyOwner(`⚠️ Pago recibido pero el turno ${when(now)} ya no estaba disponible. Hay que devolver la seña de ${now.owner_name} (${now.phone}). Pago MP #${paymentId}.`);
    return { result: 'refund_pending', appointmentId: ref };
  }
  return { result: 'not_found' };
}

/**
 * Red de seguridad: si un aviso de Mercado Pago no llegó, revisa los turnos que siguen "esperando pago"
 * (de las últimas 6 horas) y confirma los que ya tienen un pago aprobado.
 */
export async function reconcilePending() {
  if (process.env.PAYMENTS_ENABLED !== 'true') return;
  const since = new Date(Date.now() - 6 * 3600_000).toISOString();
  const { data } = await db().from('appointments').select('id')
    .in('status', ['pending', 'expired']).not('mp_preference_id', 'is', null).is('mp_payment_id', null)
    .gte('created_at', since).limit(10);
  for (const a of data ?? []) {
    try {
      const paymentId = await findApprovedPaymentId(a.id);
      if (paymentId) console.log('[mp reconcile] pago aprobado encontrado para el turno', a.id, '→', (await confirmFromPayment(paymentId)).result);
    } catch (e) {
      console.error('[mp reconcile]', a.id, e);
    }
  }
}
