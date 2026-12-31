'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { useRouter } from 'next/navigation';
import AgendaMessage from '@/components/admin/AgendaMessage';
import DateField from '@/components/admin/DateField';
import DepositDialog from '@/components/admin/DepositDialog';
import EditAppointment from '@/components/admin/EditAppointment';
import ManualBooking from '@/components/admin/ManualBooking';
import MonthCalendar, { type DayInfo } from '@/components/admin/MonthCalendar';
import PetBadge from '@/components/admin/PetBadge';
import PetLinkDialog from '@/components/admin/PetLinkDialog';
import type { Slot } from '@/components/admin/SlotField';
import SlotsDialog from '@/components/admin/SlotsDialog';
import VisitCharge from '@/components/admin/VisitCharge';
import { useConfirm } from '@/components/admin/useConfirm';
import StatusImageMaker from '@/components/StatusImageMaker';
import { api, btnPrimary, dayTitle, fmt, money, patchCache, peek, petUrl, PETS_URL, preload, todayAR, waLink } from '@/lib/adminUi';
import { isRealDate, petOf, type Appt, type PetSummary, type VisitDay } from '@/lib/pets';

type Blocked = { day: string; reason: string | null };
type ClosedSlot = { day: string; time: string };
type Main = { appointments: Appt[]; blocked: Blocked[]; closedSlots: ClosedSlot[]; services: string[]; visits: VisitDay[]; schedule: Slot[][]; offWeekdays: number[]; firstDate: string | null };
type History = { appointments: Appt[]; visits: VisitDay[] };
const MAIN = '/api/admin';
const historyUrl = (month: string) => `${MAIN}?month=${month}`;

// Sólo los estados que piden hacer algo: que un turno está confirmado se da por hecho.
const STATUS: Record<string, string> = { pending: 'Esperando pago', refund_pending: 'Devolver seña' };

export default function Calendario() {
  const router = useRouter();
  const dayList = useRef<HTMLElement>(null);
  const scrollToDay = useRef(false);
  // Arranca con lo último que se vio de esta pantalla, si se vuelve desde otra sección.
  const [main, setMain] = useState(() => peek<Main>(MAIN));
  const [history, setHistory] = useState<Record<string, History>>(() => { // turnos ya pasados, por mes (YYYY-MM): se traen al abrir cada mes
    const month = todayAR().slice(0, 7), h = peek<History>(historyUrl(month));
    return h ? { [month]: h } : {};
  });
  const [pets, setPets] = useState(() => peek<{ pets: PetSummary[] }>(PETS_URL)?.pets ?? null);
  const [linking, setLinking] = useState<Appt | null>(null); // turno al que se le está buscando la ficha
  const version = useRef(0); // sube con cada cambio propio: descarta respuestas pedidas antes de ese cambio
  const pending = useRef(0); // cambios que todavía se están guardando
  const [error, setError] = useState('');
  const [booking, setBooking] = useState(false); // ventana "Agendar turno"
  const [day, setDay] = useState('');
  const [closing, setClosing] = useState<string | null>(null); // día al que se le están cerrando horarios
  const [depositOf, setDepositOf] = useState<Appt | null>(null); // turno al que se le está cargando la seña
  const [editing, setEditing] = useState<Appt | null>(null); // turno que se está corrigiendo
  const [ask, confirmDialog] = useConfirm();
  const [ym, setYm] = useState(() => todayAR().slice(0, 7));
  const [sel, setSel] = useState<string | null>(null); // día elegido en el calendario (null = ver todos)

  const today = todayAR();

  // El día elegido queda en la dirección (/?dia=2026-12-22): así se puede llegar desde Resumen y volver desde una ficha.
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get('dia');
    if (isRealDate(d)) { setSel(d); setYm(d.slice(0, 7)); scrollToDay.current = true; }
  }, []);
  // Sólo al elegir, nunca al cargar: antes de que Next termine de arrancar, tocar el historial borra lo que usa para volver atrás.
  const choose = (d: string | null) => { setSel(d); window.history.replaceState(null, '', d ? `/?dia=${d}` : '/'); };
  const ready = !!main;
  useEffect(() => { if (ready && scrollToDay.current) { scrollToDay.current = false; dayList.current?.scrollIntoView(); } }, [ready, sel]);
  const loadPets = useCallback(() => api<{ pets: PetSummary[] }>(PETS_URL).then((r) => (r.data ? setPets(r.data.pets) : setError(r.error))), []);
  useEffect(() => { loadPets(); }, [loadPets]);

  const load = useCallback(async () => {
    const v = version.current;
    const r = await api<Main>(MAIN);
    if (r.error !== null) return setError(r.error);
    if (v === version.current && !pending.current) setMain(r.data);
  }, []);
  useEffect(() => { load(); }, [load]);

  const loadPast = useCallback(async (month: string) => {
    if (month > todayAR().slice(0, 7)) return;
    const v = version.current;
    const r = await api<History>(historyUrl(month));
    if (r.error !== null) return setError(r.error);
    if (v === version.current && !pending.current) setHistory((h) => ({ ...h, [month]: r.data }));
  }, []);
  useEffect(() => { loadPast(ym); }, [loadPast, ym]);
  // Al volver a la app (por ejemplo tocando una notificación) se refrescan los turnos.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') { setError(''); load(); } };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  // Lo recordado sigue a lo que se ve: al volver de otra sección no reaparece, por ejemplo, un turno recién cancelado.
  useEffect(() => { if (main) patchCache<Main>(MAIN, () => main); }, [main]);
  useEffect(() => { for (const [m, h] of Object.entries(history)) patchCache<History>(historyUrl(m), () => h); }, [history]);

  /** Muestra el cambio al instante y lo guarda por detrás. Si falla, vuelve a lo que dice la base y avisa. */
  const act = async (body: object, show: () => void) => {
    setError(''); show();
    version.current++; pending.current++;
    const r = await api(MAIN, 'POST', body);
    pending.current--;
    if (pending.current && r.error === null) return; // recarga el último
    await Promise.all([load(), loadPast(ym)]);
    if (r.error !== null) setError(r.error);
  };
  const setAppts = (fn: (list: Appt[]) => Appt[]) => {
    setMain((m) => m && { ...m, appointments: fn(m.appointments) });
    setHistory((h) => Object.fromEntries(Object.entries(h).map(([k, x]) => [k, { ...x, appointments: fn(x.appointments) }])));
  };
  const setBlocked = (fn: (list: Blocked[]) => Blocked[]) => setMain((m) => m && { ...m, blocked: fn(m.blocked) });

  const cancel = (a: Appt) => act({ action: 'cancel', id: a.id }, () => setAppts((l) => l.filter((x) => x.id !== a.id)));
  const saveDeposit = (a: Appt, amount: number | null) => act({ action: 'deposit', id: a.id, amount }, () => setAppts((l) => l.map((x) => (x.id !== a.id ? x
    : { ...x, deposit_amount: amount ?? x.deposit_amount, paid_at: amount === null ? null : new Date().toISOString() }))));
  const reopen = (date: string) => act({ action: 'unblock', date }, () => setBlocked((l) => l.filter((b) => b.day !== date)));
  const closeDay = (date: string) => act({ action: 'block', date }, () => setBlocked((l) => [...l.filter((b) => b.day !== date), { day: date, reason: null }].sort((a, b) => a.day.localeCompare(b.day))));
  const closeSlots = (date: string, times: string[]) => act({ action: 'slots', date, times }, () => setMain((m) => m && {
    ...m, closedSlots: [...m.closedSlots.filter((s) => s.day !== date), ...times.map((time) => ({ day: date, time }))].sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time)),
  }));

  const byDate = useMemo(() => {
    const m: Record<string, Appt[]> = {};
    for (const a of [...Object.values(history).flatMap((h) => h.appointments), ...(main?.appointments ?? [])]) (m[a.appt_date] ??= []).push(a);
    return m;
  }, [main, history]);
  const visited = useMemo(() => { // visitas cargadas, por ficha y día
    const m: Record<string, VisitDay[]> = {};
    for (const v of [...Object.values(history).flatMap((h) => h.visits), ...(main?.visits ?? [])]) (m[`${v.pet_id}|${v.visit_date}`] ??= []).push(v);
    return m;
  }, [main, history]);
  const closed = useMemo(() => { // horarios sueltos cerrados, por día
    const m: Record<string, string[]> = {};
    for (const s of main?.closedSlots ?? []) (m[s.day] ??= []).push(s.time);
    return m;
  }, [main]);
  const blockedSet = useMemo(() => new Set(main?.blocked.map((b) => b.day)), [main]);

  const info: DayInfo = useMemo(() => ({
    counts: Object.fromEntries(Object.entries(byDate).map(([d, list]) => [d, list.length])),
    refunds: new Set(Object.values(byDate).flat().filter((a) => a.status === 'refund_pending').map((a) => a.appt_date)),
    blocked: blockedSet,
  }), [byDate, blockedSet]);

  if (!main) return <p>{error || 'Cargando…'}</p>;
  const { blocked, services, schedule, offWeekdays: off, firstDate } = main;

  const slotsOf = (d: string) => schedule[new Date(`${d}T00:00:00Z`).getUTCDay()] ?? [];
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
        <MonthCalendar ym={ym} onYm={setYm} value={sel} onSelect={(d) => choose(sel === d ? null : d)} info={info} off={off} firstMonth={firstDate && firstDate.slice(0, 7) < thisMonth ? firstDate.slice(0, 7) : thisMonth} />
      </section>

      <section ref={dayList} className="scroll-mt-20 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold">{sel ? dayTitle(sel, today) : 'Próximos turnos'}</h2>
          {sel && (
            <div className="flex flex-wrap gap-2 text-sm">
              {!selPast && (!selOff || blockedSet.has(sel)) && (
                <button onClick={() => (blockedSet.has(sel) ? reopen(sel) : closeDay(sel))} className="rounded-lg border-2 border-ink/15 px-3 py-1.5 font-semibold">
                  {blockedSet.has(sel) ? 'Reabrir este día' : 'Cerrar este día'}
                </button>
              )}
              {!selPast && !blockedSet.has(sel) && slotsOf(sel).length > 0 && <button onClick={() => setClosing(sel)} className="rounded-lg border-2 border-ink/15 px-3 py-1.5 font-semibold">Cerrar horarios</button>}
              <button onClick={() => choose(null)} className="rounded-lg px-3 py-1.5 underline">{selPast ? 'Ver próximos turnos' : 'Ver todos'}</button>
            </div>
          )}
        </div>

        {sel && !selPast && !blockedSet.has(sel) && closed[sel] && <p className="rounded-xl bg-ink/5 px-3 py-2 text-sm"><b className="font-semibold">Horarios cerrados:</b> {closed[sel].join(' · ')}</p>}
        {dates.length === 0 && <p className="text-ink/60">Todavía no hay turnos cargados.</p>}
        {sel && !byDate[sel] && <p className="text-ink/60">{selPast ? (history[sel.slice(0, 7)] ? 'No hubo turnos este día.' : 'Cargando…') : blockedSet.has(sel) ? 'Día cerrado.' : selOff ? 'No se trabaja este día. Si hace falta, igual podés agendar un turno.' : 'No hay turnos este día.'}</p>}

        {dates.filter((d) => byDate[d]).map((d) => (
          <div key={d} className="space-y-2">
            {!sel && <h3 className="font-display text-lg font-semibold text-ink/70">{dayTitle(d, today)}</h3>}
            {byDate[d].map((a) => {
              const petId = petOf(a, pets ?? []);
              const pet = pets?.find((p) => p.id === petId);
              const visits = (petId && visited[`${petId}|${a.appt_date}`]) || [];
              return (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-4 shadow-sm">
                <div className="min-w-0 grow basis-full break-words sm:basis-0">
                  <p className="font-display text-lg font-semibold">{a.appt_time.slice(0, 5)} — {a.owner_name}</p>
                  <p className="text-sm text-ink/70"><b className="font-semibold text-ink">{a.pet_name}</b>{a.phone && <> · <a className="underline" href={waLink(a.phone)}>{a.phone}</a></>}{a.service ? ` · ${a.service}` : ''}</p>
                  {STATUS[a.status] && <p className="text-sm font-semibold text-amber-700">{STATUS[a.status]}</p>}
                  {a.status === 'confirmed' && (
                    <p className="text-sm">
                      {a.paid_at ? <>Seña: <b className="text-base text-green-700">{money(a.deposit_amount)}</b></> : <b className="text-amber-700">Sin seña</b>}
                      {a.mp_payment_id ? ' · Mercado Pago' : (
                        <button type="button" onClick={() => setDepositOf(a)} className="ml-2 py-1 underline">{a.paid_at ? 'Editar' : 'Cargar seña'}</button>
                      )}
                    </p>
                  )}
                  {visits.length > 0 && <p className="mt-1 flex w-fit items-center gap-1.5 rounded-full bg-green-100 px-2.5 py-0.5 text-sm font-semibold text-green-800">Visita cargada<Icon name="done" className="h-4 w-4" /></p>}
                  {visits.map((v, i) => <VisitCharge key={i} visit={v} />)}
                </div>
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                {pet && <PetBadge behavior={pet.behavior} size={pet.size} />}
                {(petId || pets) && (
                  <button type="button" onPointerDown={() => petId && preload(petUrl(petId))} onClick={() => (petId ? router.push(`/fichas/${petId}`) : setLinking(a))}
                    className="inline-flex items-center gap-1.5 rounded-lg border-2 border-transparent bg-rose-soft px-3 py-1.5 text-sm font-semibold transition hover:bg-rose/30"><Icon name="paw" className="h-4 w-4" />{petId ? 'Ver ficha' : 'Buscar ficha'}</button>
                )}
                {a.status === 'confirmed' && (
                  <button type="button" onClick={() => setEditing(a)} aria-label={`Editar el turno de ${a.owner_name}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border-2 border-ink/15 px-3 py-1.5 text-sm font-semibold"><Icon name="edit" className="h-4 w-4" />Editar turno</button>
                )}
                {a.appt_date >= today && <button onClick={async () => { if (await ask({ title: `¿Cancelar el turno de ${a.owner_name}?`, text: `Es para ${a.pet_name}, el ${fmt(a.appt_date)} a las ${a.appt_time.slice(0, 5)}.`, yes: 'Sí, cancelar' })) cancel(a); }}
                  className="rounded-lg border-2 border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700">Cancelar</button>}
                </div>
              </div>
              );
            })}
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-semibold">Días y horarios cerrados</h2>
        <form onSubmit={(e) => { e.preventDefault(); if (day) { closeDay(day); setDay(''); } }} className="flex flex-wrap items-end gap-2">
          <DateField label="Día" value={day} min={today} info={info} off={off} onChange={setDay} />
          <button disabled={!day} className="rounded-xl bg-ink px-4 py-2.5 font-semibold text-white disabled:opacity-50">Cerrar día</button>
          <button type="button" disabled={!day || blockedSet.has(day) || !slotsOf(day).length} onClick={() => setClosing(day)} className="rounded-xl border-2 border-ink/15 px-4 py-2 font-semibold disabled:opacity-50">Cerrar horarios</button>
        </form>
        <div className="flex flex-wrap gap-2">
          {blocked.map((b) => (
            <button key={b.day} onClick={() => reopen(b.day)} title="Tocar para reabrir"
              className="inline-flex items-center gap-1.5 rounded-full bg-ink/10 px-3 py-1 text-sm font-semibold text-ink/70">{fmt(b.day)}<Icon name="close" className="h-4 w-4" /></button>
          ))}
        </div>
        {Object.keys(closed).filter((d) => !blockedSet.has(d)).map((d) => (
          <button key={d} type="button" onClick={() => setClosing(d)} aria-label={`Cambiar los horarios cerrados del ${fmt(d)}`}
            className="flex w-full items-center gap-3 rounded-xl bg-white px-4 py-2.5 text-left text-sm shadow-sm sm:w-fit"><span className="min-w-0"><b className="font-semibold">{fmt(d)}</b> · {closed[d].join(' · ')}</span><Icon name="edit" className="ml-auto h-4 w-4 text-ink/60" /></button>
        ))}
      </section>

      <AgendaMessage byDate={byDate} pets={pets} today={today} info={info} off={off} />
      <StatusImageMaker />
      {confirmDialog}
      {closing && (
        <SlotsDialog title={dayTitle(closing, today)} slots={slotsOf(closing)} closed={closed[closing] ?? []}
          count={(s) => (byDate[closing] ?? []).filter((a) => a.status !== 'refund_pending' && a.appt_time.slice(0, 5) >= s.time && a.appt_time.slice(0, 5) < s.end).length}
          onClose={() => setClosing(null)} onSave={(times) => { closeSlots(closing, times); setDay(''); }} />
      )}
      {depositOf && (
        <DepositDialog name={`${depositOf.owner_name} (${depositOf.pet_name})`} amount={depositOf.paid_at ? Number(depositOf.deposit_amount) : null}
          onClose={() => setDepositOf(null)} onSave={(amount) => saveDeposit(depositOf, amount)} />
      )}

      {editing && (
        <EditAppointment appt={editing} services={services} schedule={schedule} byDate={byDate} info={info} off={off} closed={closed} onClose={() => setEditing(null)}
          onSaved={(a) => {
            setEditing(null); setError('');
            if (sel && a.appt_date !== sel) { choose(a.appt_date); setYm(a.appt_date.slice(0, 7)); } // se movió de día: se muestra dónde quedó
            version.current++;
            setAppts((l) => l.map((x) => (x.id === a.id ? a : x)).sort((x, y) => (x.appt_date + x.appt_time).localeCompare(y.appt_date + y.appt_time)));
            load(); loadPast(ym);
          }} />
      )}
      {linking && <PetLinkDialog appt={linking} pets={pets ?? []} onClose={() => setLinking(null)} onLinked={(id) => router.push(`/fichas/${id}`)} />}

      {booking && (
        <ManualBooking initialDate={sel && sel >= today ? sel : today} services={services} schedule={schedule} byDate={byDate} pets={pets} info={info} off={off} closed={closed} onClose={() => setBooking(false)}
          onSaved={(a, warning) => {
            setBooking(false); setError(warning ?? ''); choose(a.appt_date); setYm(a.appt_date.slice(0, 7));
            version.current++;
            setMain((m) => m && { ...m, appointments: [...m.appointments, a].sort((x, y) => (x.appt_date + x.appt_time).localeCompare(y.appt_date + y.appt_time)) });
            load(); loadPets(); // la ficha nueva, o con datos nuevos
          }} />
      )}
    </div>
  );
}