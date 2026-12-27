'use client';
import { useEffect, useRef, useState } from 'react';
import { btnGhost, btnPrimary, digits, input, label, thousands } from '@/lib/adminUi';

/** Cartel para cargar o corregir cuánto dejaron de seña en un turno. `amount` es null si todavía no dejaron. */
export default function DepositDialog({ petName, amount, onSave, onClose }: {
  petName: string; amount: number | null; onSave: (amount: number | null) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(amount ? String(Math.round(amount)) : '');

  useEffect(() => { dialog.current?.showModal(); field.current?.focus(); }, []);
  const save = (n: number | null) => { onSave(n); dialog.current?.close(); };

  return (
    <dialog ref={dialog} aria-labelledby="dep-title" onClose={onClose}
      className="!m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-3xl bg-white p-6 text-ink shadow-2xl backdrop:bg-ink/40">
      <form onSubmit={(e) => { e.preventDefault(); if (Number(value) > 0) save(Number(value)); }} className="space-y-5">
        <h2 id="dep-title" className="break-words font-display text-2xl font-semibold leading-tight">Seña de {petName}</h2>
        <div>
          <label className={label} htmlFor="dep-amount">¿Cuánto dejó? ($)</label>
          <input ref={field} id="dep-amount" required inputMode="numeric" autoComplete="off" value={thousands(value)} onChange={(e) => setValue(digits(e.target.value))} className={`${input} w-full`} />
          {amount !== null && <button type="button" onClick={() => save(null)} className="mt-2 py-1 text-sm underline">Marcar que no dejó seña</button>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => dialog.current?.close()} className={btnGhost}>Volver</button>
          <button disabled={!Number(value)} className={btnPrimary}>Guardar</button>
        </div>
      </form>
    </dialog>
  );
}
