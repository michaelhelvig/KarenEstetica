'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Icon from '@/components/Icon';
import { btnGhost } from '@/lib/adminUi';

/** `warning`: lo muestra como advertencia, con ícono y el texto en rojo. `safe`: no borra nada, así que el botón de aceptar no va en rojo. */
type Question = { title: string; text?: ReactNode; yes: string; no?: string; warning?: boolean; safe?: boolean };

/**
 * Cartel de confirmación del panel, en reemplazo del confirm() del navegador.
 *   const [ask, confirmDialog] = useConfirm();
 *   if (!(await ask({ title: '¿Borrar?', yes: 'Sí, borrar' }))) return;
 * `confirmDialog` va en cualquier parte del JSX de la pantalla.
 */
export function useConfirm() {
  const [q, setQ] = useState<Question | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const ask = useCallback((question: Question) => new Promise<boolean>((resolve) => {
    resolver.current?.(false);
    resolver.current = resolve;
    setQ(question);
  }), []);
  const answer = (ok: boolean) => { resolver.current?.(ok); resolver.current = null; setQ(null); };

  return [ask, q && <ConfirmDialog q={q} onAnswer={answer} />] as const;
}

function ConfirmDialog({ q, onAnswer }: { q: Question; onAnswer: (ok: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const no = useRef<HTMLButtonElement>(null);
  const accepted = useRef(false);

  // El foco arranca en "No", para que un Enter apurado no borre nada.
  useEffect(() => { dialog.current?.showModal(); no.current?.focus(); }, []);

  return (
    // Escape y tocar afuera del cartel cuentan como "No".
    <dialog ref={dialog} role="alertdialog" aria-labelledby="confirm-title" aria-describedby={q.text ? 'confirm-text' : undefined}
      onClose={() => onAnswer(accepted.current)} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
      className="!m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-3xl bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/40">
      <div className="space-y-5 p-6 text-center">
        <div className="space-y-2">
          {q.warning && <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-red-100 text-red-600"><Icon name="alert" className="h-7 w-7" /></span>}
          <h2 id="confirm-title" className="break-words font-display text-2xl font-semibold leading-tight">{q.title}</h2>
          {q.text && <p id="confirm-text" className={q.warning ? 'rounded-xl bg-red-50 px-4 py-3 text-red-800' : 'text-ink/70'}>{q.text}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button ref={no} type="button" onClick={() => dialog.current?.close()} className={`${btnGhost} min-h-12`}>{q.no ?? 'No'}</button>
          <button type="button" onClick={() => { accepted.current = true; dialog.current?.close(); }}
            className={`min-h-12 rounded-xl px-4 py-2 font-semibold text-white transition ${q.safe ? 'bg-rose hover:bg-rose-dark' : 'bg-red-600 hover:bg-red-700'}`}>{q.yes}</button>
        </div>
      </div>
    </dialog>
  );
}
