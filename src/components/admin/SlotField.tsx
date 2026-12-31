'use client';
import { useState } from 'react';
import { fmt, label } from '@/lib/adminUi';
import { MAX_SEATS, type Appt } from '@/lib/pets';
import type { DayInfo } from './MonthCalendar';
import TimeField from './TimeField';

export type Slot = { time: string; end: string };
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Horario de un turno: los habituales de ese día, con lo que ya está ocupado, u otra hora. `except`: turno que se está editando, para que no se cuente a sí mismo. */
export default function SlotField({ date, value, onChange, schedule, byDate, info, closed, except }: {
  date: string; value: string; onChange: (time: string) => void; schedule: Slot[][]; byDate: Record<string, Appt[]>;
  info: DayInfo; closed: Record<string, string[]>; except?: string;
}) {
  // Los horarios salen de lo que el calendario ya tiene cargado. Si justo se ocupó desde otro dispositivo, avisa al guardar.
  const day = {
    slots: schedule[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? [],
    taken: (byDate[date] ?? []).filter((a) => a.status !== 'refund_pending' && a.id !== except).map((a) => ({ time: a.appt_time.slice(0, 5), pet: a.pet_name, owner: a.owner_name })),
    closed: info.blocked.has(date),
    shut: closed[date] ?? [], // horarios sueltos cerrados
  };
  const [custom, setCustom] = useState(() => !!value && !day.slots.some((s) => s.time === value));
  const inSlot = (t: string, s?: Slot) => !!s && t >= s.time && t < s.end;
  const takenIn = (s: Slot) => day.taken.filter((x) => inSlot(x.time, s));
  const noGrid = day.closed || day.slots.length === 0;
  const showCustom = custom || noGrid;
  const sharing = !showCustom && value ? takenIn(day.slots.find((s) => s.time === value)!) : []; // con quién comparte el horario elegido
  // Con hora a mano se avisa si cae en el mismo turno que otro perrito, o a menos de media hora.
  const clash = showCustom && value
    ? day.taken.find((x) => inSlot(x.time, day.slots.find((s) => inSlot(value, s))) || Math.abs(mins(x.time) - mins(value)) < 30) : undefined;

  const shutSlot = showCustom && value ? day.slots.find((s) => inSlot(value, s) && day.shut.includes(s.time)) : undefined;

  return (
    <fieldset>
      <legend className={label}>Horario</legend>
      {noGrid && <p className="mb-2 text-sm text-ink/70">El {fmt(date)} {day.closed ? 'está marcado como cerrado' : 'no hay horario de atención'}. Si igual lo querés agendar, elegí la hora.</p>}
      {!showCustom && (
        <div className="grid grid-cols-4 gap-2">
          {day.slots.map((s) => {
            const t = s.time, who = takenIn(s), shut = day.shut.includes(t), full = shut || who.length >= MAX_SEATS;
            return (
              <button key={t} type="button" disabled={full} aria-pressed={value === t} title={who.length ? `Agendado: ${who.map((x) => `${x.owner} (${x.pet})`).join(' y ')}` : undefined} onClick={() => onChange(t)}
                className={`rounded-xl border-2 py-2.5 font-semibold transition ${value === t ? 'border-rose bg-rose text-white' : full ? 'border-transparent bg-ink/5 text-ink/40' : who.length ? 'border-yellow-200 bg-yellow-200 hover:border-rose' : 'border-rose/30 hover:border-rose'}`}>
                <span className={`block leading-tight ${full ? 'line-through' : ''}`}>{t}</span>{(shut || who.length > 0) && <span className="block text-[11px] font-semibold leading-tight">{shut ? 'Cerrado' : full ? 'Lleno' : who.length === 1 ? '1 turno' : `${who.length} turnos`}</span>}
              </button>
            );
          })}
        </div>
      )}
      {showCustom && <TimeField label="Hora del turno" value={value} onChange={onChange} />}
      {sharing.length > 0 && <p className="mt-2 text-sm font-semibold text-amber-700">A esa hora ya {sharing.length === 1 ? 'está' : 'están'} {sharing.map((x) => `${x.owner} (${x.pet})`).join(' y ')}. Este sería el {sharing.length === 1 ? 'segundo' : 'tercer'} turno.</p>}
      {shutSlot && <p className="mt-2 text-sm font-semibold text-amber-700">Ese horario está cerrado. Igual lo podés agendar.</p>}
      {clash && <p className="mt-2 text-sm font-semibold text-amber-700">Se superpone con el turno de {clash.owner}, con {clash.pet} ({clash.time}).</p>}
      {!noGrid && (
        <button type="button" onClick={() => { setCustom((c) => !c); onChange(''); }} className="mt-2 block py-1 text-sm underline">
          {custom ? 'Ver los horarios habituales' : 'Poner otro horario'}
        </button>
      )}
    </fieldset>
  );
}
