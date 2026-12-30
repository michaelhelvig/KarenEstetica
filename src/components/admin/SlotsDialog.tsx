'use client';
import { useEffect, useRef, useState } from 'react';
import { btnGhost, btnPrimary } from '@/lib/adminUi';
import type { Slot } from './ManualBooking';

/** Cartel para cerrar horarios sueltos de un día. `closed`: los que ya están cerrados. `count`: cuántos turnos hay en cada uno. */
export default function SlotsDialog({ title, slots, closed, count, onSave, onClose }: {
  title: string; slots: Slot[]; closed: string[]; count: (s: Slot) => number; onSave: (times: string[]) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState(() => new Set(closed));
  useEffect(() => { dialog.current?.showModal(); }, []);
  const toggle = (t: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(t)) n.add(t); return n; });
  const withAppts = slots.some((s) => picked.has(s.time) && count(s) > 0);

  return (
    <dialog ref={dialog} aria-labelledby="slots-title" onClose={onClose}
      className="!m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-md rounded-3xl bg-white p-5 text-ink shadow-2xl backdrop:bg-ink/40 sm:p-6">
      <div className="space-y-5">
        <div>
          <h2 id="slots-title" className="font-display text-2xl font-semibold leading-tight">Cerrar horarios</h2>
          <p className="text-ink/70">{title}. Tocá los horarios en que no atendés.</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {slots.map((s) => {
            const off = picked.has(s.time), n = count(s);
            return (
              <button key={s.time} type="button" aria-pressed={off} aria-label={`${s.time}${off ? ', cerrado' : ''}${n ? `, ${n} ${n === 1 ? 'turno' : 'turnos'}` : ''}`} onClick={() => toggle(s.time)}
                className={`min-h-14 rounded-xl border-2 py-1.5 font-semibold transition ${off ? 'border-ink bg-ink text-white' : 'border-rose/30 hover:border-rose'}`}>
                <span className={`block leading-tight ${off ? 'line-through' : ''}`}>{s.time}</span>
                {(off || n > 0) && <span className="block text-[11px] leading-tight">{off ? 'Cerrado' : n === 1 ? '1 turno' : `${n} turnos`}</span>}
              </button>
            );
          })}
        </div>
        {withAppts && <p role="status" className="rounded-xl bg-yellow-100 px-3 py-2 text-sm text-yellow-900">Hay turnos agendados en un horario que estás cerrando. No se cancelan: siguen en el calendario.</p>}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => dialog.current?.close()} className={btnGhost}>Volver</button>
          <button type="button" onClick={() => { onSave(slots.map((s) => s.time).filter((t) => picked.has(t))); dialog.current?.close(); }} className={btnPrimary}>Guardar</button>
        </div>
      </div>
    </dialog>
  );
}
