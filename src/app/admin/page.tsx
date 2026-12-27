'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import DateField from '@/components/admin/DateField';
import DepositDialog from '@/components/admin/DepositDialog';
import ManualBooking from '@/components/admin/ManualBooking';
import MonthCalendar, { type DayInfo } from '@/components/admin/MonthCalendar';
import PetLinkDialog from '@/components/admin/PetLinkDialog';
import { useConfirm } from '@/components/admin/useConfirm';
import StatusImageMaker from '@/components/StatusImageMaker';
import { api, btnPrimary, fmt, money, todayAR, waLink } from '@/lib/adminUi';
import { isRealDate, petOf, type PetSummary } from '@/lib/pets';

type Appt = { id: string; pet_name: string; owner_name: string; phone: string; service: string | null; appt_date: string; appt_time: string; status: string; deposit_amount: number; paid_at: string | null; mp_payment_id: string | null; pet_id: string | null };
type VisitDay = { pet_id: string; visit_date: string };
type Blocked = { day: string; reason: string | null };

// Sólo los estados que piden hacer algo: que un turno está confirmado se da por hecho.
const STATUS: Record<string, string> = { pending: 'Esperando pago', refund_pending: 'Devolver seña' };

const addDay = (d: string, n: number) => {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
function dayTitle(date: string, today: string) {
  if (date === today) return `Hoy · ${fmt(date)}`;
  if (date === addDay(today, 1)) return `Mañana · ${fmt(date)}`;
  const t = new Date(date + 'T00:00:00').toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export default function Calendario() {
  const router = useRouter();
  const dayList = useRef<HTMLElement>(null);
  const scrollToDay = useRef(false);
  const [pets, setPets] = useState<PetSummary[] | null>(null);
  const [linking, setLinking] = useState<Appt | null>(null); // turno al que se le está buscando la ficha
  const [appts, setAppts] = useState<Appt[]>([]); // de hoy en adelante
  const [past, setPast] = useState<Record<string, Appt[]>>({}); // historial, por mes (YYYY-MM): se trae al abrir cada mes
  const [visits, setVisits] = useState<Record<string, VisitDay[]>>({}); // visitas cargadas en las fichas: las de hoy y las de cada mes abierto
  const [firstDate, setFirstDate] = useState<string | null>(null); // turno más viejo
  const [blocked, setBlocked] = useState<Blocked[]>([]);
  const [off, setOff] = useState<number[]>([]); // días de la semana que no se trabaja (0 = domingo)
  const [services, setServices] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [booking, setBooking] = useState(false); // ventana "Agendar turno"
  const [day, setDay] = useState('');
  const [depositOf, setDepositOf] = useState<Appt | null>(null); // turno al que se le está cargando la seña
  const [ask, confirmDialog] = useConfirm();
  const [ym, setYm] = useState(() => todayAR().slice(0, 7));
  const [sel, setSel] = useState<string | null>(null); // día elegido en el calendario (null = ver todos)

  const today = todayAR();

  // El día elegido queda en la dirección (/admin?dia=2026-12-22): así se puede llegar desde Resumen y volver desde una ficha.
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get('dia');
    if (isRealDate(d)) { setSel(d); setYm(d.slice(0, 7)); scrollToDay.current = true; }
  }, []);
  useEffect(() => { window.history.replaceState(null, '', sel ? `/admin?dia=${sel}` : '/admin'); }, [sel]);
  useEffect(() => { if (ready && scrollToDay.current) { scrollToDay.current = false; dayList.current?.scrollIntoView(); } }, [ready, sel]);
  useEffect(() => { api<{ pets: PetSummary[] }>('/api/admin/pets').then((r) => setPets(r.data?.pets ?? null)); }, []);

  const load = useCallback(async () => {
    const r = await api<{ appointments: Appt[]; blocked: Blocked[]; services: string[]; visits: VisitDay[]; offWeekdays: number[]; firstDate: string | null }>('/api/admin');
    if (r.error !== null) return setError(r.error);
    setAppts(r.data.appointments); setVisits((v) => ({ ...v, hoy: r.data.visits })); setBlocked(r.data.blocked); setServices(r.data.services); setOff(r.data.offWeekdays); setFirstDate(r.data.firstDate); setReady(true); setError('');
  }, []);
  useEffect(() => { load(); }, [load]);

  const loadPast = useCallback(async (month: string) => {
    if (month > todayAR().slice(0, 7)) return;
    const r = await api<{ appointments: Appt[]; visits: VisitDay[] }>(`/api/admin?month=${month}`);
    if (r.error !== null) return setError(r.error);
    setPast((p) => ({ ...p, [month]: r.data.appointments }));
    setVisits((v) => ({ ...v, [month]: r.data.visits }));
  }, []);
  useEffect(() => { loadPast(ym); }, [loadPast, ym]);
  // Al volver a la app (por ejemplo tocando una notificación) se refrescan los turnos.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  const act = async (body: object) => {
    setError('');
    const r = await api('/api/admin', 'POST', body);
    if (r.error !== null) return setError(r.error);
    load(); loadPast(ym);
  };

  const byDate = useMemo(() => {
    const m: Record<string, Appt[]> = {};
    for (const a of [...Object.values(past).flat(), ...appts]) (m[a.appt_date] ??= []).push(a);
    return m;
  }, [appts, past]);
  const visited = useMemo(() => new Set(Object.values(visits).flat().map((v) => `${v.pet_id}|${v.visit_date}`)), [visits]);
  const blockedSet = useMemo(() => new Set(blocked.map((b) => b.day)), [blocked]);

  const info: DayInfo = useMemo(() => ({
    counts: Object.fromEntries(Object.entries(byDate).map(([d, list]) => [d, list.length])),
    refunds: new Set(Object.values(byDate).flat().filter((a) => a.status === 'refund_pending').map((a) => a.appt_date)),
    blocked: blockedSet,
  }), [byDate, blockedSet]);

  if (!ready) return <p>{error || 'Cargando…'}</p>;

  const dates = sel ? [sel] : Object.keys(byDate).filter((d) => d >= today).sort();
  const selOff = !!sel && off.includes(new Date(`${sel}T00:00:00Z`).getUTCDay());
  const selPast = !!sel && sel < today;
  const thisMonth = today.slice(0, 7);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold">Calendario</h1>
        <button type="button" onClick={() => setBooking(true)} className={btnPrimary}>+ Agendar turno</button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}

      <section className="rounded-3xl bg-white p-4 shadow-sm sm:p-6">
        <MonthCalendar ym={ym} onYm={setYm} value={sel} onSelect={(d) => setSel(sel === d ? null : d)} info={info} off={off} firstMonth={firstDate && firstDate.slice(0, 7) < thisMonth ? firstDate.slice(0, 7) : thisMonth} />
      </section>

      <section ref={dayList} className="scroll-mt-20 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold">{sel ? dayTitle(sel, today) : 'Próximos turnos'}</h2>
          {sel && (
            <div className="flex gap-2 text-sm">
              {!selPast && (!selOff || blockedSet.has(sel)) && (
                <button onClick={() => act({ action: blockedSet.has(sel) ? 'unblock' : 'block', date: sel })} className="rounded-lg border-2 border-ink/15 px-3 py-1.5 font-semibold">
                  {blockedSet.has(sel) ? 'Reabrir este día' : 'Cerrar este día'}
                </button>
              )}
              <button onClick={() => setSel(null)} className="rounded-lg px-3 py-1.5 underline">{selPast ? 'Ver próximos turnos' : 'Ver todos'}</button>
            </div>
          )}
        </div>

        {dates.length === 0 && <p className="text-ink/60">Todavía no hay turnos cargados.</p>}
        {sel && !byDate[sel] && <p className="text-ink/60">{selPast ? (past[sel.slice(0, 7)] ? 'No hubo turnos este día.' : 'Cargando…') : blockedSet.has(sel) ? 'Día cerrado.' : selOff ? 'No se trabaja este día. Si hace falta, igual podés agendar un turno.' : 'No hay turnos este día.'}</p>}

        {dates.filter((d) => byDate[d]).map((d) => (
          <div key={d} className="space-y-2">
            {!sel && <h3 className="font-display text-lg font-semibold text-ink/70">{dayTitle(d, today)}</h3>}
            {byDate[d].map((a) => {
              const petId = petOf(a, pets ?? []);
              return (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-4 shadow-sm">
                <div>
                  <p className="font-display text-lg font-semibold">{a.appt_time.slice(0, 5)} — {a.pet_name}</p>
                  <p className="text-sm text-ink/70">{a.owner_name}{a.phone && <> · <a className="underline" href={waLink(a.phone)}>{a.phone}</a></>}{a.service ? ` · ${a.service}` : ''}</p>
                  {STATUS[a.status] && <p className="text-sm font-semibold text-amber-700">{STATUS[a.status]}</p>}
                  {a.status === 'confirmed' && (
                    <p className="text-sm">
                      {a.paid_at ? <>Seña: <b className="text-base text-green-700">{money(a.deposit_amount)}</b></> : <b className="text-amber-700">Sin seña</b>}
                      {a.mp_payment_id ? ' · Mercado Pago' : (
                        <button type="button" onClick={() => setDepositOf(a)} className="ml-2 py-1 underline">{a.paid_at ? 'Editar' : 'Cargar seña'}</button>
                      )}
                    </p>
                  )}
                  {petId && visited.has(`${petId}|${a.appt_date}`) && <p className="mt-1 w-fit rounded-full bg-green-100 px-2.5 py-0.5 text-sm font-semibold text-green-800">Visita cargada ✅</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                {(petId || pets) && (
                  <button type="button" onClick={() => (petId ? router.push(`/admin/fichas/${petId}`) : setLinking(a))}
                    className="rounded-lg border-2 border-transparent bg-rose-soft px-3 py-1.5 text-sm font-semibold transition hover:bg-rose/30">🐶 {petId ? 'Ver ficha' : 'Buscar ficha'}</button>
                )}
                {a.appt_date >= today && <button onClick={async () => { if (await ask({ title: `¿Cancelar el turno de ${a.pet_name}?`, text: `Es el ${fmt(a.appt_date)} a las ${a.appt_time.slice(0, 5)}.`, yes: 'Sí, cancelar' })) act({ action: 'cancel', id: a.id }); }}
                  className="rounded-lg border-2 border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700">Cancelar</button>}
                </div>
              </div>
              );
            })}
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-semibold">Días cerrados</h2>
        <form onSubmit={(e) => { e.preventDefault(); if (day) { act({ action: 'block', date: day }); setDay(''); } }} className="flex flex-wrap items-end gap-2">
          <DateField label="Día a cerrar" value={day} min={today} info={info} off={off} onChange={setDay} />
          <button disabled={!day} className="rounded-xl bg-ink px-4 py-2.5 font-semibold text-white disabled:opacity-50">Cerrar día</button>
        </form>
        <div className="flex flex-wrap gap-2">
          {blocked.map((b) => (
            <button key={b.day} onClick={() => act({ action: 'unblock', date: b.day })} title="Tocar para reabrir"
              className="rounded-full bg-ink/10 px-3 py-1 text-sm font-semibold text-ink/70">{fmt(b.day)} ✕</button>
          ))}
        </div>
      </section>

      <StatusImageMaker />
      {confirmDialog}
      {depositOf && (
        <DepositDialog petName={depositOf.pet_name} amount={depositOf.paid_at ? Number(depositOf.deposit_amount) : null}
          onClose={() => setDepositOf(null)} onSave={(amount) => act({ action: 'deposit', id: depositOf.id, amount })} />
      )}

      {linking && <PetLinkDialog appt={linking} pets={pets ?? []} onClose={() => setLinking(null)} onLinked={(id) => router.push(`/admin/fichas/${id}`)} />}

      {booking && (
        <ManualBooking initialDate={sel && sel >= today ? sel : today} services={services} info={info} off={off} onClose={() => setBooking(false)}
          onSaved={(d) => { setBooking(false); setSel(d); setYm(d.slice(0, 7)); load(); }} />
      )}
    </div>
  );
}