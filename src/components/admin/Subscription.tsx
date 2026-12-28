'use client';
import { useCallback, useEffect, useState } from 'react';
import ReadOnlyAgenda from '@/components/admin/ReadOnlyAgenda';
import { useConfirm } from '@/components/admin/useConfirm';
import { api, btnGhost, btnPrimary, fmt, money, monthName, PAYMENT_REQUIRED } from '@/lib/adminUi';
import type { Subscription } from '@/lib/subscription';

const URL = '/api/admin/subscription';
type Due = Exclude<Subscription, { status: 'ok' }>;

/** Estado del abono. Se vuelve a consultar al regresar a la app (después de pagar) y si el servidor frena un pedido. */
export function useSubscription(enabled: boolean) {
  const [sub, setSub] = useState<Subscription | null>(null);
  const refresh = useCallback(async () => {
    const { data } = await api<Subscription>(URL);
    if (data) setSub(data);
    return data;
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    window.addEventListener(PAYMENT_REQUIRED, refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.removeEventListener(PAYMENT_REQUIRED, refresh); document.removeEventListener('visibilitychange', onVisible); };
  }, [enabled, refresh]);
  return { sub, refresh };
}

function usePay(sub: Due, refresh: () => Promise<Subscription | null>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ask, reminder] = useConfirm();
  async function pay() {
    const text = <>Transferí el importe exacto: <b className="whitespace-nowrap">{money(sub.amount + sub.fee)}</b>. Si es otro monto, el pago no se acredita.</>;
    if (!(await ask({ title: 'Recordatorio', text, yes: 'Ir a pagar', no: 'Volver', warning: true }))) return;
    setBusy(true); setError('');
    const { data, error } = await api<{ url: string | null }>(URL, 'POST');
    if (data?.url) window.location.assign(data.url);
    else if (error) setError(error);
    else await refresh(); // ya estaba pago
    setBusy(false);
  }
  return { busy, error, pay, reminder };
}

const Detail = ({ sub }: { sub: Due }) => (
  <>
    <span className="block text-xl font-bold">{money(sub.amount + sub.fee)}</span>
    {sub.fee > 0 && <span className="block text-sm text-ink/70">{money(sub.amount)} + {money(sub.fee)} de comisiones</span>}
  </>
);
const ErrorText = ({ text }: { text: string }) => (text ? <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{text}</p> : null);

/** Aviso arriba de todas las secciones, desde 5 días antes del vencimiento. */
export function SubscriptionNotice({ sub, refresh }: { sub: Due; refresh: () => Promise<Subscription | null> }) {
  const { busy, error, pay, reminder } = usePay(sub, refresh);
  const late = sub.status === 'grace';
  return (
    <section aria-label="Abono del sistema" className={`mb-5 space-y-3 rounded-2xl border-2 p-4 ${late ? 'border-red-300 bg-red-50' : 'border-sun bg-sun/20'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{late ? `El abono del sistema venció el ${fmt(sub.due)}` : `El abono del sistema vence el ${fmt(sub.due)}`}</p>
          {late && <p className="text-sm">Podés usarlo hasta el {fmt(sub.lastDay)}. Después, hasta que pagues, sólo vas a poder ver los próximos turnos.</p>}
          <p className="mt-1"><Detail sub={sub} /></p>
        </div>
        <button type="button" disabled={busy} onClick={pay} className={btnPrimary}>{busy ? 'Abriendo…' : 'Pagar'}</button>
      </div>
      <ErrorText text={error} />
      {reminder}
    </section>
  );
}

/** Reemplaza al panel cuando el abono está vencido: pagar y consultar los próximos turnos, nada más. */
export function SubscriptionBlocked({ sub, refresh, onLogout }: { sub: Due; refresh: () => Promise<Subscription | null>; onLogout: () => void }) {
  const { busy, error, pay, reminder } = usePay(sub, refresh);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState('');
  async function check() {
    setChecking(true); setNote('');
    const s = await refresh();
    if (!s) setNote('No se pudo consultar. Probá de nuevo.');
    else if (s.status === 'blocked') setNote('Todavía no vemos el pago. Puede tardar unos minutos en acreditarse.');
    setChecking(false);
  }
  return (
    <main className="mx-auto max-w-lg space-y-8 p-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] sm:p-8">
      <div className="space-y-4 rounded-3xl bg-white p-6 shadow-sm sm:p-8">
        <h1 className="font-display text-3xl font-extrabold leading-tight">El abono está vencido</h1>
        <p>Para volver a usar todo el sistema, pagá el abono de {monthName(sub.period)}. Mientras tanto podés ver los próximos turnos, sin agendar ni cambiar nada. Tus datos están guardados.</p>
        <p className="rounded-2xl bg-blush p-4"><Detail sub={sub} /></p>
        <ErrorText text={error} />
        <button type="button" disabled={busy} onClick={pay} className={`${btnPrimary} w-full`}>{busy ? 'Abriendo…' : 'Pagar'}</button>
        <button type="button" disabled={checking} onClick={check} className={`${btnGhost} w-full`}>{checking ? 'Revisando…' : 'Ya pagué'}</button>
        <p role="status" className="text-sm text-ink/70">{note}</p>
        <button type="button" onClick={onLogout} className="block py-1 text-sm underline">Salir</button>
      </div>
      <ReadOnlyAgenda />
      {reminder}
    </main>
  );
}
