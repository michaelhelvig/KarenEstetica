'use client';
import { useEffect, useRef, useState } from 'react';
import { api, btnGhost, btnPrimary, input, label, todayAR } from '@/lib/adminUi';
import type { Appt } from '@/lib/pets';
import DateField from './DateField';
import type { DayInfo } from './MonthCalendar';
import SlotField, { type Slot } from './SlotField';

/** Ventana para corregir el servicio, la fecha o el horario de un turno ya agendado. Si el día ya pasó, sólo el servicio. */
export default function EditAppointment({ appt, services, schedule, byDate, info, off, closed, onClose, onSaved }: {
  appt: Appt; services: string[]; schedule: Slot[][]; byDate: Record<string, Appt[]>;
  info: DayInfo; off: number[]; closed: Record<string, string[]>; onClose: () => void; onSaved: (a: Appt) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const oldTime = appt.appt_time.slice(0, 5);
  const [service, setService] = useState(appt.service ?? '');
  const [date, setDate] = useState(appt.appt_date);
  const [time, setTime] = useState(oldTime);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);

  const past = appt.appt_date < todayAR();
  const options = [...new Set([appt.service ?? '', ...services])]; // el que ya tenía, aunque no se ofrezca más
  const changed = service !== (appt.service ?? '') || date !== appt.appt_date || time !== oldTime;

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (!time) return setError('Elegí un horario.');
    setBusy(true);
    const r = await api<{ appointment: Appt }>('/api/admin/appointments', 'PATCH', { id: appt.id, service, date, time });
    setBusy(false);
    if (r.error !== null) return setError(r.error);
    onSaved(r.data.appointment);
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="ea-title"
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg rounded-3xl bg-white p-5 text-ink shadow-2xl backdrop:bg-ink/40 sm:p-7">
      <form onSubmit={save} className="space-y-5">
        <div>
          <h2 id="ea-title" className="font-display text-2xl font-semibold leading-tight">Editar turno</h2>
          <p className="break-words text-ink/70">{appt.owner_name} · {appt.pet_name}</p>
        </div>
        <div>
          <label className={label} htmlFor="ea-svc">Servicio</label>
          <select id="ea-svc" value={service} onChange={(e) => setService(e.target.value)} className={`${input} w-full`}>
            {options.map((s) => <option key={s} value={s}>{s || 'Sin indicar'}</option>)}
          </select>
        </div>
        {!past && (
          <>
            <DateField label="Fecha" value={date} min={todayAR()} info={info} off={off} onChange={(d) => { setError(''); setDate(d); setTime(d === appt.appt_date ? oldTime : ''); }} />
            <SlotField key={date} date={date} value={time} onChange={setTime} schedule={schedule} byDate={byDate} info={info} closed={closed} except={appt.id} />
          </>
        )}
        {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => dialog.current?.close()} className={btnGhost}>Volver</button>
          <button disabled={busy || !changed} className={btnPrimary}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </dialog>
  );
}
