'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { api, btnGhost, btnPrimary, input } from '@/lib/adminUi';
import { norm, photoUrl, type PetSummary } from '@/lib/pets';

type Appt = { id: string; pet_name: string; owner_name: string; phone: string };

/** Para un turno sin ficha reconocida: elegir cuál es, o crearla con los datos del turno. Queda vinculada para la próxima. */
export default function PetLinkDialog({ appt, pets, onLinked, onClose }: {
  appt: Appt; pets: PetSummary[]; onLinked: (petId: string) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const created = useRef<string | null>(null); // si se creó pero falló el vínculo, el reintento no la duplica
  const [q, setQ] = useState(() => (pets.some((p) => norm(p.name).includes(norm(appt.pet_name))) ? appt.pet_name : ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);

  const found = pets.filter((p) => norm(`${p.name} ${p.owner_name ?? ''}`).includes(norm(q)));

  async function link(petId: string) {
    setError(''); setBusy(true);
    const r = await api('/api/admin', 'POST', { action: 'link', id: appt.id, petId });
    setBusy(false);
    if (r.error !== null) return setError(r.error);
    onLinked(petId);
  }
  async function create() {
    setError(''); setBusy(true);
    if (!created.current) {
      const r = await api<{ id: string }>('/api/admin/pets', 'POST', { name: appt.pet_name, owner_name: appt.owner_name, phone: appt.phone });
      if (r.error !== null) { setBusy(false); return setError(r.error); }
      created.current = r.data.id;
    }
    link(created.current);
  }

  return (
    <dialog ref={dialog} aria-labelledby="pl-title" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
      className="!m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-2rem)] max-w-md rounded-3xl bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/40">
      <div className="space-y-4 p-5 sm:p-6">
        <div>
          <h2 id="pl-title" className="break-words font-display text-2xl font-semibold leading-tight">Ficha de {appt.owner_name}</h2>
          <p className="text-sm text-ink/70">Perrito: {appt.pet_name}. Este turno todavía no tiene una ficha vinculada.</p>
        </div>
        <button type="button" disabled={busy} onClick={create} className={`${btnPrimary} w-full`}>+ Crear ficha con estos datos</button>
        {pets.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">O elegí una que ya existe</p>
            <input type="search" aria-label="Buscar ficha" placeholder="Buscar por dueño o perrito" value={q} onChange={(e) => setQ(e.target.value)} className={`${input} w-full`} />
            <ul className="max-h-60 space-y-2 overflow-y-auto">
              {found.map((p) => {
                const src = photoUrl(p);
                return (
                  <li key={p.id}>
                    <button type="button" disabled={busy} onClick={() => link(p.id)} className="flex w-full items-center gap-3 rounded-xl bg-blush p-2 text-left transition hover:bg-rose-soft">
                      <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-rose-soft text-xl">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {src ? <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Icon name="paw" className="h-6 w-6 text-rose/70" />}
                      </span>
                      <span className="min-w-0"><span className="block truncate font-semibold">{p.owner_name || p.name}</span>{p.owner_name && <span className="block truncate text-sm text-ink/70">{p.name}</span>}</span>
                    </button>
                  </li>
                );
              })}
              {!found.length && <li className="text-sm text-ink/70">No hay fichas que coincidan.</li>}
            </ul>
          </div>
        )}
        {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
        <button type="button" onClick={() => dialog.current?.close()} className={`${btnGhost} w-full`}>Volver</button>
      </div>
    </dialog>
  );
}
