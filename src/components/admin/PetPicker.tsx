'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Icon from '@/components/Icon';
import { btnGhost, btnPrimary, kilos, lastSeen } from '@/lib/adminUi';
import { photoUrl, type PetSummary } from '@/lib/pets';
import Behavior from './Behavior';

/**
 * Pregunta "¿Es este el perrito?" con la foto y los datos. Con "No" pasa al siguiente de `pets`, que son los que
 * tienen el mismo dueño y el mismo nombre. Si no es ninguno, ofrece cargarlo como nuevo. Cerrarlo no cambia nada.
 */
export default function PetPicker({ pets, onPick, onNew, onClose }: {
  pets: PetSummary[]; onPick: (p: PetSummary) => void; onNew: () => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  useEffect(() => { dialog.current?.showModal(); }, []);
  // El foco va al título y no a un botón, para que un Enter de más no elija ni saltee un perrito.
  useEffect(() => { title.current?.focus(); body.current?.scrollTo(0, 0); }, [i]);

  const p = pets[i] as PetSummary | undefined, src = p && photoUrl(p);
  const names = `${pets[0].owner_name ? `${pets[0].owner_name} · ` : ''}${pets[0].name}`;
  const phones = p ? [...(p.phone ? [{ phone: p.phone, name: '' }] : []), ...p.extra_phones] : [];
  const rows: [string, ReactNode][] = p ? [
    ['Celular', phones.length > 0 && phones.map((x, n) => <span key={n} className="block">{x.phone}{x.name && <span className="font-normal text-ink/70"> ({x.name})</span>}</span>)],
    ['Dirección', p.address], ['Raza', p.breed], ['Tamaño', p.size], ['Peso', p.weight != null && kilos(p.weight)], ['Comportamiento', p.behavior && <Behavior value={p.behavior} />],
  ] : [];

  return (
    <dialog ref={dialog} aria-labelledby="picker-title" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
      className="!m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-sm flex-col overflow-hidden rounded-3xl bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/40 open:flex">
      <div className="flex items-start justify-between gap-2 pl-5 pr-3 pt-3">
        <h2 ref={title} id="picker-title" tabIndex={-1} className="py-2 font-display text-2xl font-semibold leading-tight outline-none">{p ? '¿Es este el perrito?' : 'No hay más para mostrar'}</h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Cerrar" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl"><Icon name="close" className="h-6 w-6" /></button>
      </div>
      <div ref={body} className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
        {p ? (
          <div key={p.id} className="space-y-3">
            <div className="mx-auto grid aspect-square w-full max-w-[15rem] place-items-center overflow-hidden rounded-2xl bg-rose-soft">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {src ? <img src={src} alt={`Foto de ${p.name}`} className="h-full w-full object-cover" /> : <span className="grid w-full place-items-center gap-1 text-sm text-ink/70"><Icon name="paw" className="h-24 w-24 text-rose/70" />Sin foto</span>}
            </div>
            <div className="text-center">
              <p className="break-words font-display text-xl font-semibold leading-tight">{names}</p>
              <p className="text-sm text-ink/70">{lastSeen(p)}</p>
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5">
              {rows.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-sm text-ink/70">{k}</dt>
                  <dd className="break-words font-semibold">{v || <span className="font-normal text-ink/60">Sin cargar</span>}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : (
          <p className="text-ink/70">{pets.length === 1 ? `Es la única ficha de ${names}.` : `Ya viste las ${pets.length} fichas de ${names}.`} Si es otro perrito, al agendar se le crea una ficha nueva.</p>
        )}
      </div>
      <div className="border-t border-ink/10 px-5 py-4">
        {p && pets.length > 1 && <p className="mb-2 text-center text-sm text-ink/70">Ficha {i + 1} de {pets.length} con estos nombres</p>}
        <div className="grid grid-cols-2 gap-3">
          {p ? <>
            <button type="button" onClick={() => setI(i + 1)} className={`${btnGhost} min-h-12`}>No</button>
            <button type="button" onClick={() => onPick(p)} className={`${btnPrimary} min-h-12`}>Sí</button>
          </> : <>
            <button type="button" onClick={() => setI(0)} className={`${btnGhost} min-h-12`}>Ver de nuevo</button>
            <button type="button" onClick={onNew} className={`${btnPrimary} min-h-12`}>Es nuevo</button>
          </>}
        </div>
      </div>
    </dialog>
  );
}
