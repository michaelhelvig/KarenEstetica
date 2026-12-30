'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { useRouter } from 'next/navigation';
import DateField from '@/components/admin/DateField';
import DayAppointments from '@/components/admin/DayAppointments';
import MonthBars from '@/components/admin/MonthBars';
import { useConfirm } from '@/components/admin/useConfirm';
import { api, btnPrimary, digits, fmt, MESES, money, monthName, patchCache, peek, shiftMonth, summaryUrl, thousands, todayAR } from '@/lib/adminUi';
import { EXTRAS, totalOf, type Entry, type Who } from '@/lib/income';
import type { Worker } from '@/lib/pets';

type Month = { workers: Worker[]; entries: Entry[]; previous: Entry[]; offWeekdays: number[] };

const EXTRA_NAMES = { products: 'Productos', transport: 'Traslados' };

const sum = (list: Entry[]) => list.reduce((a, e) => a + totalOf(e), 0);
const weekday = (d: string) => {
  const t = new Date(`${d}T00:00:00`).toLocaleDateString('es-AR', { weekday: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const byDay = (list: Entry[]) => {
  const m: Record<string, number> = {};
  for (const e of list) m[e.day] = (m[e.day] ?? 0) + totalOf(e);
  return Object.fromEntries(Object.entries(m).filter(([, n]) => n > 0));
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
  const [draft, setDraft] = useState<Partial<Record<Who, string>>>({}); // montos escritos y todavía sin guardar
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

  const marked = useMemo(() => new Set(Object.values(months).flatMap((m) => m.entries.filter((e) => totalOf(e) > 0).map((e) => e.day))), [months]);

  // ----- día -----
  const dm = months[dayMonth];
  const entry = (who: Who): Entry => dm?.entries.find((x) => x.day === day && x.who === who) ?? { day, who, auto: 0, manual: 0 };
  const text = (n: number) => (n ? String(Math.round(n)) : '');
  const stored = (who: Who) => text(totalOf(entry(who)));
  const value = (who: Who) => draft[who] ?? stored(who);
  const changed = (who: Who) => Number(value(who)) !== Number(stored(who)); // vacío y 0 son lo mismo: no facturó
  const team = (dm?.workers ?? []).map((w) => ({ ...w, who: w.id as Who })).filter((w) => w.active || stored(w.who));
  const extras = EXTRAS.map((k) => ({ who: k as Who, name: EXTRA_NAMES[k] }));
  const lines = dm ? [...team, ...extras] : [];
  const dirty = lines.some((l) => changed(l.who));
  const dayTotal = lines.reduce((a, l) => a + Number(value(l.who) || 0), 0);

  async function openDay(d: string) {
    if (d === day) return form.current?.scrollIntoView({ behavior: 'smooth' });
    if (dirty && !(await ask({ title: '¿Cambiar de día sin guardar?', text: `Se pierden los montos que escribiste para el ${fmt(day)}.`, yes: 'Sí, cambiar' }))) return;
    setDraft({}); setSaved(false); setError(''); setDay(d); setYm(d.slice(0, 7));
    form.current?.scrollIntoView({ behavior: 'smooth' });
  }
  async function openCalendar() {
    if (dirty && !(await ask({ title: '¿Salir sin guardar?', text: `Se pierden los montos que escribiste para el ${fmt(day)}.`, yes: 'Sí, salir' }))) return;
    router.push(`/?dia=${day}`);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    // Se guarda sólo la diferencia con lo que suman las visitas: las que se carguen después se siguen sumando arriba.
    const edited = lines.filter((l) => changed(l.who)).map((l) => ({ ...entry(l.who), manual: Number(value(l.who)) - entry(l.who).auto }));
    const r = await api('/api/admin/summary', 'PUT', { day, manual: Object.fromEntries(edited.map((e) => [e.who, e.manual])) });
    if (r.error !== null) { setBusy(false); return setError(r.error); }
    // Se refleja lo guardado sin volver a pedir el mes. El siguiente también cambia: se compara con éste.
    const update = (list: Entry[]) => [...list.filter((x) => x.day !== day || !edited.some((e) => e.who === x.who)), ...edited];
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
  const totalFor = (who: Who) => sum(entries.filter((e) => e.who === who));
  const people = (mm?.workers ?? []).map((w) => ({ who: w.id as Who, name: w.name, active: w.active, total: totalFor(w.id) })).filter((w) => w.active || w.total);
  const others = EXTRAS.map((k) => ({ who: k as Who, name: EXTRA_NAMES[k], total: totalFor(k) }));
  const maxLine = Math.max(1, ...[...people, ...others].map((p) => p.total));
  const monthLabel = MESES[Number(ym.slice(5)) - 1].toLowerCase();

  /** Monto de una persona, o de productos o traslados, en el día elegido. */
  const line = (l: { who: Who; name: string }) => {
    const e = entry(l.who), extra = Number(value(l.who)) - e.auto; // lo que queda a mano, con lo que se está escribiendo
    return (
      <div key={l.who} className="rounded-2xl border-2 border-rose/30 bg-blush py-3 pl-4 pr-3">
        <label className="flex items-center gap-2.5">
          <span className="min-w-0 flex-1 truncate font-semibold">{l.name}</span>
          <span className="flex w-32 items-center rounded-xl sm:w-40 border-2 border-ink/10 bg-white px-3 focus-within:border-rose">
            <span aria-hidden className="text-ink/60">$</span>
            <input inputMode="numeric" autoComplete="off" placeholder="0" value={thousands(value(l.who))}
              onChange={(ev) => { setSaved(false); setDraft((x) => ({ ...x, [l.who]: digits(ev.target.value) })); }}
              className="w-full min-w-0 bg-transparent py-2 text-right text-base font-semibold tabular-nums !outline-none" />
          </span>
        </label>
        {e.auto > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 text-sm text-ink/70">
            <span className="tabular-nums">De las visitas: {money(e.auto)}{Math.round(extra) !== 0 && <> · A mano: {extra > 0 ? '+' : '−'}{money(Math.abs(extra))}</>}</span>
            {Math.round(extra) !== 0 && <button type="button" onClick={() => { setSaved(false); setDraft((x) => ({ ...x, [l.who]: text(e.auto) })); }} className="py-1 underline">Dejar sólo las visitas</button>}
          </div>
        )}
      </div>
    );
  };
  /** Total del mes de una persona, o de productos o traslados, con su barra. */
  const bar = (p: { who: Who; name: string; total: number }) => (
    <div key={p.who}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{p.name}</span>
        <span className="tabular-nums"><b>{money(p.total)}</b> <span className="text-sm text-ink/70">· {total ? Math.round((p.total / total) * 100) : 0}%</span></span>
      </div>
      <div aria-hidden className="mt-1 h-3 rounded-r bg-ink/5"><div className="h-full rounded-r bg-rose" style={{ width: `${(p.total / maxLine) * 100}%` }} /></div>
    </div>
  );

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
            {team.map(line)}
          </div>
          {dm && (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-semibold">Productos y traslados</h2>
              {extras.map(line)}
            </div>
          )}
          <p className="text-sm text-ink/70">Las visitas que se guardan en las fichas se suman solas. Si hace falta, podés cambiar cualquier monto.</p>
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
              <h2 className="font-display text-xl font-semibold">Lo que facturó cada una en {monthLabel}</h2>
              {people.map(bar)}
            </div>
            <div className="space-y-3">
              <h2 className="font-display text-xl font-semibold">Productos y traslados en {monthLabel}</h2>
              {others.map(bar)}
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
                      {[...people, ...others].map((p) => {
                        const e = entries.find((x) => x.day === d && x.who === p.who);
                        return <span key={p.who}><span className="block text-ink/70">{p.name}</span><span className="font-semibold tabular-nums">{e && totalOf(e) ? money(totalOf(e)) : '–'}</span></span>;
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
