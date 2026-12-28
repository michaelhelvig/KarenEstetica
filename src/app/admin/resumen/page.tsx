'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { useRouter } from 'next/navigation';
import DateField from '@/components/admin/DateField';
import DayAppointments from '@/components/admin/DayAppointments';
import MonthBars from '@/components/admin/MonthBars';
import { useConfirm } from '@/components/admin/useConfirm';
import { api, btnPrimary, digits, fmt, MESES, money, monthName, patchCache, peek, shiftMonth, summaryUrl, thousands, todayAR } from '@/lib/adminUi';

type Worker = { id: number; name: string; active: boolean };
type Entry = { day: string; worker_id: number; amount: number };
type Month = { workers: Worker[]; entries: Entry[]; previous: Entry[]; offWeekdays: number[] };

const sum = (list: Entry[]) => list.reduce((a, e) => a + Number(e.amount), 0);
const weekday = (d: string) => {
  const t = new Date(`${d}T00:00:00`).toLocaleDateString('es-AR', { weekday: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const byDay = (list: Entry[]) => {
  const m: Record<string, number> = {};
  for (const e of list) m[e.day] = (m[e.day] ?? 0) + Number(e.amount);
  return m;
};

export default function Resumen() {
  const router = useRouter();
  const today = todayAR();
  const thisMonth = today.slice(0, 7);
  const [months, setMonths] = useState<Record<string, Month>>(() => { // se trae cada mes al mirarlo
    const m = peek<Month>(summaryUrl(thisMonth));
    return m ? { [thisMonth]: m } : {};
  });
  const [ym, setYm] = useState(thisMonth); // mes del total y los gráficos
  const [day, setDay] = useState(today); // día que se está cargando
  const [draft, setDraft] = useState<Record<number, string>>({}); // montos escritos y todavía sin guardar
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false); // lista de días completa
  const [ask, confirmDialog] = useConfirm();
  const form = useRef<HTMLElement>(null);

  const load = useCallback(async (month: string) => {
    const r = await api<Month>(summaryUrl(month));
    if (r.error !== null) return setError(r.error);
    setMonths((m) => ({ ...m, [month]: r.data }));
  }, []);
  useEffect(() => { load(ym); setAll(false); }, [load, ym]);
  const dayMonth = day.slice(0, 7);
  useEffect(() => { if (dayMonth !== ym) load(dayMonth); }, [load, dayMonth, ym]);

  const marked = useMemo(() => new Set(Object.values(months).flatMap((m) => m.entries.map((e) => e.day))), [months]);

  // ----- día -----
  const dm = months[dayMonth];
  const stored = (id: number) => {
    const e = dm?.entries.find((x) => x.day === day && x.worker_id === id);
    return e ? String(Math.round(Number(e.amount))) : '';
  };
  const team = dm?.workers.filter((w) => w.active || stored(w.id)) ?? [];
  const value = (id: number) => draft[id] ?? stored(id);
  const dirty = team.some((w) => Number(value(w.id)) !== Number(stored(w.id))); // vacío y 0 son lo mismo: no facturó
  const dayTotal = team.reduce((a, w) => a + Number(value(w.id) || 0), 0);

  async function openDay(d: string) {
    if (d === day) return form.current?.scrollIntoView({ behavior: 'smooth' });
    if (dirty && !(await ask({ title: '¿Cambiar de día sin guardar?', text: `Se pierden los montos que escribiste para el ${fmt(day)}.`, yes: 'Sí, cambiar' }))) return;
    setDraft({}); setSaved(false); setError(''); setDay(d); setYm(d.slice(0, 7));
    form.current?.scrollIntoView({ behavior: 'smooth' });
  }
  async function openCalendar() {
    if (dirty && !(await ask({ title: '¿Salir sin guardar?', text: `Se pierden los montos que escribiste para el ${fmt(day)}.`, yes: 'Sí, salir' }))) return;
    router.push(`/admin?dia=${day}`);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    const amounts = Object.fromEntries(team.map((w) => [w.id, Number(value(w.id)) || null]));
    const r = await api('/api/admin/summary', 'PUT', { day, amounts });
    if (r.error !== null) { setBusy(false); return setError(r.error); }
    // Se refleja lo guardado sin volver a pedir el mes. El siguiente también cambia: se compara con éste.
    const update = (list: Entry[]) => [...list.filter((x) => x.day !== day),
      ...Object.entries(amounts).flatMap(([id, amount]) => (amount ? [{ day, worker_id: Number(id), amount }] : []))];
    const next = shiftMonth(dayMonth, 1);
    const patch = (month: string, fn: (m: Month) => Month) => {
      setMonths((x) => (x[month] ? { ...x, [month]: fn(x[month]) } : x));
      patchCache<Month>(summaryUrl(month), fn);
    };
    patch(dayMonth, (m) => ({ ...m, entries: update(m.entries) }));
    patch(next, (m) => ({ ...m, previous: update(m.previous) }));
    setDraft({}); setBusy(false); setSaved(true);
  }

  // ----- mes -----
  const mm = months[ym];
  const entries = mm?.entries ?? [];
  const totals = byDay(entries);
  const daysDone = Object.keys(totals).sort().reverse();
  const total = sum(entries);
  const best = daysDone.reduce<string | null>((a, d) => (a === null || totals[d] > totals[a] ? d : a), null);
  // El mes en curso se compara con el anterior hasta el mismo día, no contra el mes entero.
  const cut = ym === thisMonth && daysDone[0] ? daysDone[0].slice(8) : '31';
  const before = sum((mm?.previous ?? []).filter((e) => e.day.slice(8) <= cut));
  const diff = total && before ? Math.round((total / before - 1) * 100) : null;
  const prevName = MESES[Number(shiftMonth(ym, -1).slice(5)) - 1].toLowerCase();
  const people = (mm?.workers ?? []).map((w) => ({ ...w, total: sum(entries.filter((e) => e.worker_id === w.id)) })).filter((w) => w.active || w.total);
  const maxPerson = Math.max(1, ...people.map((p) => p.total));

  const arrow = 'grid h-11 w-11 place-items-center rounded-full bg-white/15 transition hover:bg-white/25 disabled:opacity-30';

  return (
    <div className="space-y-8">
      <h1 className="font-display text-3xl font-extrabold">Resumen</h1>
      {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}

      <section aria-label="Total del mes" className="rounded-3xl bg-rose-dark p-5 text-white shadow-sm sm:p-7">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Mes anterior" onClick={() => setYm(shiftMonth(ym, -1))} className={arrow}><Icon name="left" className="h-6 w-6" /></button>
          <h2 className="font-display text-xl font-semibold">{monthName(ym)}</h2>
          <button type="button" aria-label="Mes siguiente" disabled={ym >= thisMonth} onClick={() => setYm(shiftMonth(ym, 1))} className={arrow}><Icon name="right" className="h-6 w-6" /></button>
        </div>
        <div className="py-5 text-center">
          <p>{ym === thisMonth ? 'Facturado en lo que va del mes' : 'Facturado en el mes'}</p>
          <p className="font-display text-[clamp(2rem,11vw,3.75rem)] font-extrabold leading-tight tabular-nums">{mm ? money(total) : '…'}</p>
          {diff !== null && (
            <p className={`mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold sm:text-sm ${diff >= 0 ? 'text-green-800' : 'text-red-800'}`}>
              {diff !== 0 && <Icon name={diff > 0 ? 'up' : 'fall'} className="h-4 w-4" />}
              <span>{diff > 0 ? `${diff}% más` : diff < 0 ? `${-diff}% menos` : 'Igual'} que {cut === '31' ? `en ${prevName}` : `del 1 al ${Number(cut)} de ${prevName}`}</span>
            </p>
          )}
        </div>
        <dl className="grid grid-cols-3 gap-2 border-t border-white/25 pt-4 text-center">
          {[
            ['Días trabajados', daysDone.length || '–', ''],
            ['Promedio por día', daysDone.length ? money(Math.round(total / daysDone.length)) : '–', ''],
            ['Mejor día', best ? money(totals[best]) : '–', best ? `${weekday(best)} ${Number(best.slice(8))}` : ''],
          ].map(([k, v, extra]) => (
            <div key={k}>
              <dt className="flex min-h-8 items-center justify-center text-xs leading-4 sm:min-h-0 sm:text-sm">{k}</dt>
              <dd className="font-semibold tabular-nums sm:text-lg">{v}{extra && <span className="block text-xs font-normal sm:text-sm">{extra}</span>}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section ref={form} className="scroll-mt-20 rounded-3xl bg-white p-5 shadow-sm sm:p-6">
        <form onSubmit={save} className="space-y-5">
          <div className="flex items-end justify-between gap-3">
            <DateField label="Día" value={day} max={today} off={dm?.offWeekdays} marked={marked} onMonth={load} onChange={openDay} />
            <span className="pb-2.5 font-semibold text-ink/70">{day === today ? 'Hoy' : weekday(day)}</span>
          </div>
          <div className="space-y-3">
            <h2 className="font-display text-xl font-semibold">Facturado por cada una</h2>
            {!dm && <p className="text-ink/60">Cargando…</p>}
            {team.map((w) => (
              <label key={w.id} className="flex items-center gap-2.5 rounded-2xl border-2 border-rose/30 bg-blush py-3 pl-4 pr-3">
                <span className="min-w-0 flex-1 truncate font-semibold">{w.name}</span>
                <span className="flex w-32 items-center rounded-xl sm:w-40 border-2 border-ink/10 bg-white px-3 focus-within:border-rose">
                  <span aria-hidden className="text-ink/60">$</span>
                  <input inputMode="numeric" autoComplete="off" placeholder="0" value={thousands(value(w.id))}
                    onChange={(e) => { setSaved(false); setDraft((x) => ({ ...x, [w.id]: digits(e.target.value) })); }}
                    className="w-full min-w-0 bg-transparent py-2 text-right text-base font-semibold tabular-nums !outline-none" />
                </span>
              </label>
            ))}
          </div>
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-green-100 px-4 py-4 sm:px-5">
            <span className="whitespace-nowrap font-display text-lg font-semibold sm:text-xl">Total del día</span>
            <span className="font-display text-2xl font-extrabold tabular-nums text-green-800 sm:text-3xl">{money(dayTotal)}</span>
          </div>
          <button disabled={busy || !dirty} className={`${btnPrimary} flex w-full items-center justify-center gap-2`}>{busy ? 'Guardando…' : saved && !dirty ? <>Guardado<Icon name="check" /></> : 'Guardar'}</button>
        </form>
        <div className="mt-5"><DayAppointments day={day} onOpenCalendar={openCalendar} /></div>
      </section>

      {mm && daysDone.length > 0 && (
        <>
          <section className="space-y-6 rounded-3xl bg-white p-5 shadow-sm sm:p-6">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold">Día por día</h2>
              <MonthBars key={ym} ym={ym} totals={totals} onOpen={openDay} />
            </div>
            <div className="space-y-3">
              <h2 className="font-display text-xl font-semibold">Lo que facturó cada una en {MESES[Number(ym.slice(5)) - 1].toLowerCase()}</h2>
              {people.map((p) => (
                <div key={p.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold">{p.name}</span>
                    <span className="tabular-nums"><b>{money(p.total)}</b> <span className="text-sm text-ink/70">· {total ? Math.round((p.total / total) * 100) : 0}%</span></span>
                  </div>
                  <div aria-hidden className="mt-1 h-3 rounded-r bg-ink/5"><div className="h-full rounded-r bg-rose" style={{ width: `${(p.total / maxPerson) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl font-semibold">Días trabajados</h2>
            <ul className="space-y-3">
              {(all ? daysDone : daysDone.slice(0, 5)).map((d) => (
                <li key={d}>
                  <button type="button" onClick={() => openDay(d)} className="w-full rounded-2xl bg-white p-4 text-left shadow-sm transition hover:shadow-md">
                    <span className="flex items-center justify-between gap-3">
                      <span className="font-display text-lg font-semibold">{weekday(d)} {fmt(d)}</span>
                      <b className="text-lg tabular-nums text-green-700">{money(totals[d])}</b>
                    </span>
                    <span className="mt-2 grid grid-cols-3 gap-2 border-t border-ink/10 pt-2 text-sm">
                      {people.map((p) => {
                        const e = entries.find((x) => x.day === d && x.worker_id === p.id);
                        return <span key={p.id}><span className="block text-ink/70">{p.name}</span><span className="font-semibold tabular-nums">{e ? money(e.amount) : '–'}</span></span>;
                      })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {!all && daysDone.length > 5 && <button type="button" onClick={() => setAll(true)} className="py-2 font-semibold underline">Ver los {daysDone.length} días</button>}
          </section>
        </>
      )}
      {mm && !daysDone.length && <p className="text-ink/70">Todavía no hay nada cargado en {monthName(ym).toLowerCase()}.</p>}
      {confirmDialog}
    </div>
  );
}
