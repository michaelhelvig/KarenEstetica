'use client';
import { useEffect, useRef } from 'react';
import { btnGhost } from '@/lib/adminUi';

/** Muestra una foto completa, en grande. Se cierra con el botón, con Escape o tocando afuera. */
export default function PhotoViewer({ src, title, onClose }: { src: string; title: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-labelledby="photo-title" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
      className="!m-auto w-fit max-w-[calc(100%-1.5rem)] rounded-3xl bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/60">
      <div className="space-y-3 p-4">
        <h2 id="photo-title" className="font-display text-xl font-semibold">{title}</h2>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={title} className="mx-auto max-h-[70dvh] max-w-full rounded-2xl" />
        <button type="button" onClick={() => dialog.current?.close()} className={`${btnGhost} w-full`}>Cerrar</button>
      </div>
    </dialog>
  );
}
