'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import { api, money, peek } from '@/lib/adminUi';
import { visitTotal, type VisitDay } from '@/lib/pets';

type Appt = { id: string; pet_name: string; owner_name: string; service: string | null; appt_time: string; status: string; deposit_amount: number; paid_at: string | null; visits: VisitDay[] };

/** Lo cobrado en la visita, siempre en las mismas columnas: si algo no se cobró o no se anotó, se ve que falta. */
function Charge({ visit: v }: { visit: VisitDay }) {
  const price = (n: number) => (Number(n) > 0 ? money(n) : <span className="text-ink/60">—</span>);
  const cells = [
    { k: 'Servicio', value: price(v.amount) },
    { k: 'Productos', value: price(v.products) },
    { k: 'Traslado', value: price(v.transport) },
    { k: 'Lo bañó', value: v.worker?.name ?? <span className="font-normal text-ink/60">Sin anotar</span>, cls: 'col-span-2 sm:col-span-1' },
    { k: 'Total', value: <span className="text-base text-green-700">{money(visitTotal(v))}</span> },
  ];
  return (
    <dl className="mt-2 grid grid-cols-3 items-end gap-x-3 gap-y-2 rounded-xl bg-white px-3 py-2 sm:grid-cols-5">
      {cells.map((c) => (
        <div key={c.k} className={`min-w-0 ${c.cls ?? ''}`}>
          <dt className="text-xs text-ink/70">{c.k}</dt>
          <dd className="break-words text-sm font-semibold leading-6">{c.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Turnos de un día, plegados, para consultarlos sin salir de Resumen. */
export default function DayAppointments({ day, onOpenCalendar }: { day: string; onOpenCalendar: () => void }) {
  const [list, setList] = useState<Appt[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const url = `/api/admin?day=${day}`;
    setList(peek<{ appointments: Appt[] }>(url)?.appointments ?? null); setError('');
    api<{ appointments: Appt[] }>(url).then((r) => {
      if (!alive) return;
      if (r.data) setList(r.data.appointments); else setError(r.error);
    });
    return () => { alive = false; };
  }, [day]);

  if (error) return <p role="alert" className="text-sm text-red-700">{error}</p>;
  if (!list) return <p className="px-4 py-3 text-ink/60">Buscando los turnos de este día…</p>;
  if (!list.length) return <p className="rounded-2xl bg-blush px-4 py-3 text-ink/70">No hay turnos este día.</p>;

  return (
    <details className="group rounded-2xl bg-blush">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden">
        <Icon name="paw" className="h-5 w-5 text-rose-dark" />Ver {list.length === 1 ? 'el turno' : `los ${list.length} turnos`} de este día
        <Icon name="down" className="ml-auto h-5 w-5 text-ink/60 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-4 pb-4">
        <ul className="divide-y divide-ink/10">
          {list.map((a) => (
            <li key={a.id} className="py-3">
              <div className="flex items-baseline gap-3">
                <span className="w-12 shrink-0 font-semibold tabular-nums">{a.appt_time.slice(0, 5)}</span>
                <span className="min-w-0 flex-1 break-words font-semibold">{a.owner_name}</span>
                <span className="shrink-0 text-right text-sm">{a.status === 'refund_pending' ? 'Devolver seña' : a.paid_at ? <>Seña <b className="text-green-700">{money(a.deposit_amount)}</b></> : <span className="text-ink/70">Sin seña</span>}</span>
              </div>
              <p className="break-words pl-[3.75rem] text-sm text-ink/70">{a.pet_name}{a.service ? ` · ${a.service}` : ''}</p>
              {a.visits.map((v, i) => <Charge key={i} visit={v} />)}
            </li>
          ))}
        </ul>
        <button type="button" onClick={onOpenCalendar} className="mt-2 py-1 text-sm font-semibold underline">Abrir este día en el calendario</button>
      </div>
    </details>
  );
}
