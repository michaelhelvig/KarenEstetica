'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import { api, money, peek } from '@/lib/adminUi';

type Appt = { id: string; pet_name: string; owner_name: string; service: string | null; appt_time: string; status: string; deposit_amount: number; paid_at: string | null };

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
            <li key={a.id} className="flex items-baseline gap-3 py-2">
              <span className="font-semibold tabular-nums">{a.appt_time.slice(0, 5)}</span>
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{a.pet_name}</span><span className="block truncate text-sm text-ink/70">{a.owner_name}{a.service ? ` · ${a.service}` : ''}</span></span>
              <span className="text-right text-sm">{a.status === 'refund_pending' ? 'Devolver seña' : a.paid_at ? <>Seña <b className="text-green-700">{money(a.deposit_amount)}</b></> : <span className="text-ink/70">Sin seña</span>}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onOpenCalendar} className="mt-2 py-1 text-sm font-semibold underline">Abrir este día en el calendario</button>
      </div>
    </details>
  );
}
