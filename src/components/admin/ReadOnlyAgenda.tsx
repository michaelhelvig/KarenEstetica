'use client';
import { useEffect, useState } from 'react';
import { api, dayTitle, todayAR, waLink } from '@/lib/adminUi';
import type { Appt } from '@/lib/pets';

/** Próximos turnos, sólo para consultar: es lo que queda a la vista con el abono vencido. */
export default function ReadOnlyAgenda() {
  const [list, setList] = useState<Appt[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<{ appointments: Appt[] }>('/api/admin').then((r) => (r.data ? setList(r.data.appointments) : setError(r.error)));
  }, []);

  const today = todayAR();
  const days = [...new Set((list ?? []).map((a) => a.appt_date))];
  return (
    <section className="space-y-4">
      <h2 className="font-display text-2xl font-semibold">Próximos turnos</h2>
      {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
      {!error && !list && <p>Cargando…</p>}
      {list?.length === 0 && <p className="text-ink/70">No hay turnos agendados.</p>}
      {days.map((d) => (
        <div key={d} className="space-y-2">
          <h3 className="font-display text-lg font-semibold text-ink/70">{dayTitle(d, today)}</h3>
          <ul className="divide-y divide-ink/10 rounded-2xl bg-white px-4 shadow-sm">
            {list!.filter((a) => a.appt_date === d).map((a) => (
              <li key={a.id} className="py-3">
                <p className="font-display text-lg font-semibold">{a.appt_time.slice(0, 5)} — {a.owner_name}</p>
                <p className="text-sm text-ink/70"><b className="font-semibold text-ink">{a.pet_name}</b>{a.phone && <> · <a className="underline" href={waLink(a.phone)}>{a.phone}</a></>}{a.service ? ` · ${a.service}` : ''}</p>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
