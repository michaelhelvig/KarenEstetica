'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { api, btnGhost, btnPrimary, digits, fmt, input, label, thousands, todayAR } from '@/lib/adminUi';
import DateField from './DateField';
import type { DayInfo } from './MonthCalendar';
import TimeField from './TimeField';
import { norm, type Appt, type PetSummary } from '@/lib/pets';

export type Slot = { time: string; end: string };
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const field = `${input} w-full`;

/** Ventana para agendar un turno a mano (los que Karen arregla por WhatsApp, teléfono o en el local). */
export default function ManualBooking({ initialDate, services, schedule, byDate, pets, info, off, onClose, onSaved }: {
  initialDate: string; services: string[]; schedule: Slot[][]; byDate: Record<string, Appt[]>; pets: PetSummary[];
  info: DayInfo; off: number[]; onClose: () => void; onSaved: (a: Appt) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [petName, setPetName] = useState('');
  const [petId, setPetId] = useState<string | null>(null); // ficha elegida: el turno queda vinculado y no se sugieren más
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [service, setService] = useState(services[0] ?? '');
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState('');
  const [custom, setCustom] = useState(false);
  const [deposit, setDeposit] = useState<boolean | null>(null);
  const [depositAmount, setDepositAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { dialog.current?.showModal(); }, []);

  // Los horarios salen de lo que el calendario ya tiene cargado. Si justo se ocupó desde otro dispositivo, avisa al guardar.
  const day = {
    slots: schedule[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? [],
    taken: (byDate[date] ?? []).filter((a) => a.status !== 'refund_pending').map((a) => ({ time: a.appt_time.slice(0, 5), pet: a.pet_name, owner: a.owner_name })),
    closed: info.blocked.has(date),
  };

  // Sugiere fichas con lo que se va escribiendo del dueño, del perrito o de los dos.
  const matches = (ownerName.trim() || petName.trim()) && !petId
    ? pets.filter((p) => norm(p.owner_name ?? '').includes(norm(ownerName)) && norm(p.name).includes(norm(petName))).slice(0, 6) : [];
  const inSlot = (t: string, s?: Slot) => !!s && t >= s.time && t < s.end;
  const takenIn = (s: Slot) => day.taken.filter((x) => inSlot(x.time, s));
  const noGrid = day.closed || day.slots.length === 0;
  const showCustom = custom || noGrid;
  const first = !showCustom && time ? takenIn(day.slots.find((s) => s.time === time)!)[0] : undefined; // con quién comparte el horario elegido
  // Con hora a mano se avisa si cae en el mismo turno que otro perrito, o a menos de media hora.
  const clash = showCustom && time
    ? day.taken.find((x) => inSlot(x.time, day.slots.find((s) => inSlot(time, s))) || Math.abs(mins(x.time) - mins(time)) < 30) : undefined;

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (!time) return setError('Elegí un horario.');
    if (deposit === null) return setError('Indicá si abonó la seña: SI o NO.');
    if (deposit && !Number(depositAmount)) return setError('Completá cuánto dejó de seña.');
    setBusy(true);
    const r = await api<{ appointment: Appt }>('/api/admin/appointments', 'POST', { petId, petName, ownerName, phone, service, date, time, deposit: deposit ? Number(depositAmount) : null });
    setBusy(false);
    if (r.error !== null) return setError(r.error);
    onSaved(r.data.appointment);
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="mb-title"
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg rounded-3xl bg-white p-5 text-ink shadow-2xl backdrop:bg-ink/40 sm:p-7">
      <form onSubmit={save} className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 id="mb-title" className="font-display text-2xl font-semibold">Agendar turno</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Cerrar" className="grid h-11 w-11 place-items-center rounded-xl"><Icon name="close" className="h-6 w-6" /></button>
        </div>

        <div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="mb-owner">Nombre del dueño</label>
              {/* Cambiar el nombre desvincula la ficha elegida, salvo que se esté completando el de una ficha sin dueño. */}
              <input id="mb-owner" required maxLength={80} autoComplete="off" value={ownerName} onChange={(e) => { setOwnerName(e.target.value); if (pets.find((p) => p.id === petId)?.owner_name) setPetId(null); }} className={field} />
            </div>
            <div>
              <label className={label} htmlFor="mb-pet">Nombre del perrito</label>
              <input id="mb-pet" required maxLength={60} autoComplete="off" value={petName} onChange={(e) => { setPetName(e.target.value); setPetId(null); }} className={field} />
            </div>
          </div>
          {matches.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-ink/60">Usar ficha:</span>
              {matches.map((p) => (
                <button key={p.id} type="button" onClick={() => { setPetName(p.name); setOwnerName(p.owner_name ?? ''); setPhone(p.phone ?? ''); setPetId(p.id); }}
                  className="rounded-full bg-rose-soft px-3 py-1.5 font-semibold">{p.owner_name ? `${p.owner_name} · ` : ''}{p.name}</button>
              ))}
            </div>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="mb-phone">Celular <span className="font-normal text-ink/60">(opcional)</span></label>
            <input id="mb-phone" type="tel" autoComplete="off" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} className={field} />
          </div>
          {services.length > 0 && (
            <div>
              <label className={label} htmlFor="mb-svc">Servicio</label>
              <select id="mb-svc" value={service} onChange={(e) => setService(e.target.value)} className={field}>
                {services.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          )}
          <div className="sm:col-span-2">
            <DateField label="Fecha" value={date} min={todayAR()} info={info} off={off} onChange={(d) => { setError(''); setTime(''); setDate(d); }} />
          </div>
        </div>

        <fieldset>
          <legend className={label}>Horario</legend>
          {noGrid && <p className="mb-2 text-sm text-ink/70">El {fmt(date)} {day.closed ? 'está marcado como cerrado' : 'no hay horario de atención'}. Si igual lo querés agendar, elegí la hora.</p>}
          {!showCustom && (
            <div className="grid grid-cols-4 gap-2">
              {day.slots.map((s) => {
                const t = s.time, who = takenIn(s), full = who.length > 1; // entran dos por horario
                return (
                  <button key={t} type="button" disabled={full} aria-pressed={time === t} title={who.length ? `Agendado: ${who.map((x) => `${x.owner} (${x.pet})`).join(' y ')}` : undefined} onClick={() => setTime(t)}
                    className={`rounded-xl border-2 py-2.5 font-semibold transition ${time === t ? 'border-rose bg-rose text-white' : full ? 'border-transparent bg-ink/5 text-ink/40' : who.length ? 'border-yellow-200 bg-yellow-200 hover:border-rose' : 'border-rose/30 hover:border-rose'}`}>
                    <span className={`block leading-tight ${full ? 'line-through' : ''}`}>{t}</span>{who.length > 0 && <span className="block text-[11px] font-semibold leading-tight">{full ? 'Lleno' : '1 turno'}</span>}
                  </button>
                );
              })}
            </div>
          )}
          {showCustom && <TimeField label="Hora del turno" value={time} onChange={setTime} />}
          {first && <p className="mt-2 text-sm font-semibold text-amber-700">A esa hora ya está {first.owner}, con {first.pet}. Este sería el segundo turno.</p>}
          {clash && <p className="mt-2 text-sm font-semibold text-amber-700">Se superpone con el turno de {clash.owner}, con {clash.pet} ({clash.time}).</p>}
          {!noGrid && (
            <button type="button" onClick={() => { setCustom((c) => !c); setTime(''); }} className="mt-2 block py-1 text-sm underline">
              {custom ? 'Ver los horarios habituales' : 'Poner otro horario'}
            </button>
          )}
        </fieldset>

        <fieldset>
          <legend className={label}>¿Abonó la seña?</legend>
          <div className="grid grid-cols-2 gap-2">
            {([[true, 'SI'], [false, 'NO']] as const).map(([v, text]) => (
              <button key={text} type="button" aria-pressed={deposit === v} onClick={() => setDeposit(v)}
                className={`rounded-xl border-2 py-2.5 font-semibold transition ${deposit === v ? (v ? 'border-green-700 bg-green-700 text-white' : 'border-ink bg-ink text-white') : 'border-ink/15 hover:border-ink/30'}`}>{text}</button>
            ))}
          </div>
          {deposit && (
            <div className="mt-3">
              <label className={label} htmlFor="mb-deposit">¿Cuánto dejó? ($)</label>
              <input id="mb-deposit" autoFocus inputMode="numeric" autoComplete="off" value={thousands(depositAmount)} onChange={(e) => setDepositAmount(digits(e.target.value))} className={`${input} w-44`} />
            </div>
          )}
        </fieldset>

        {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => dialog.current?.close()} className={btnGhost}>Volver</button>
          <button disabled={busy} className={btnPrimary}>{busy ? 'Agendando…' : 'Agendar turno'}</button>
        </div>
      </form>
    </dialog>
  );
}
