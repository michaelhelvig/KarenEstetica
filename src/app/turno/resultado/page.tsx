import Link from 'next/link';
import { db } from '@/lib/supabase';
import { formatDateAR } from '@/lib/dates';
import { confirmFromPayment } from '@/lib/confirmPayment';
import RefreshWhilePending from '@/components/RefreshWhilePending';

export const dynamic = 'force-dynamic';

async function loadAppt(id: string) {
  const { data } = await db().from('appointments').select('pet_name,appt_date,appt_time,status').eq('id', id).maybeSingle();
  return data;
}

export default async function Resultado({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const uuid = /^[0-9a-f-]{36}$/i.test(sp.external_reference ?? '') ? sp.external_reference! : null;
  const paymentId = sp.payment_id ?? sp.collection_id; // Mercado Pago lo agrega al volver al sitio
  const failed = sp.s === 'error';

  let appt = uuid ? await loadAppt(uuid) : null;

  // Si la persona vuelve de Mercado Pago con un pago, lo verificamos acá mismo:
  // así el turno se confirma aunque el webhook demore o no pueda llegar (por ejemplo, en localhost).
  if (uuid && paymentId && /^\d+$/.test(paymentId) && !failed && appt?.status !== 'confirmed') {
    try {
      await confirmFromPayment(paymentId);
      appt = await loadAppt(uuid);
    } catch (e) {
      console.error('[resultado]', e);
    }
  }

  const confirmed = appt?.status === 'confirmed';
  const refund = appt?.status === 'refund_pending';

  const title = failed ? 'No se pudo procesar el pago'
    : confirmed ? '¡Turno confirmado!'
      : refund ? 'Recibimos tu pago, pero el horario ya no está disponible'
        : 'Estamos confirmando tu pago';
  const text = failed
    ? 'No se cobró nada. Podés volver a intentarlo, pero el horario se libera a los 15 minutos.'
    : confirmed
      ? `Esperamos a ${appt!.pet_name} el ${formatDateAR(appt!.appt_date)} a las ${String(appt!.appt_time).slice(0, 5)}.`
      : refund
        ? 'Nos vamos a comunicar con vos para devolverte la seña o reprogramar el turno.'
        : 'Apenas Mercado Pago acredite la seña, el turno queda asignado. Si el pago está pendiente, puede demorar unos minutos.';

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
      {!failed && !confirmed && !refund && <RefreshWhilePending />}
      <h1 className="font-display text-4xl font-extrabold">{title}</h1>
      <p className="mt-3 text-lg text-ink/70">{text}</p>
      <Link href="/" className="mt-8 rounded-xl bg-aqua px-6 py-3 font-display text-lg font-semibold text-white hover:bg-aqua-dark">
        {failed ? 'Volver a intentar' : 'Volver al inicio'}
      </Link>
    </main>
  );
}
