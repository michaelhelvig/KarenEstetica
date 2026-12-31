'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { api, btnGhost, btnPrimary } from '@/lib/adminUi';
import { readable } from '@/lib/image';
import { photoUrl, type Pet } from '@/lib/pets';
import Cropper from './Cropper';
import PetInputs, { draftOf, petBody } from './PetInputs';

/** Formulario para crear (sin `pet`) o editar una ficha. */
export default function PetForm({ pet, onSaved, onCancel }: { pet?: Pet; onSaved: (id: string) => void; onCancel: () => void }) {
  const [f, setF] = useState(() => draftOf(pet));
  const [photo, setPhoto] = useState<Blob | null>(null); // foto nueva, todavía sin subir
  const [preview, setPreview] = useState<string | null>(pet ? photoUrl(pet) : null);
  const [source, setSource] = useState<string | null>(preview); // foto completa, para poder volver a encuadrarla
  const [cropping, setCropping] = useState<string | null>(null); // foto abierta en la ventana de encuadre
  const [opening, setOpening] = useState(false); // abriendo la foto recién elegida: si hay que convertirla, tarda
  const [photoError, setPhotoError] = useState(''); // va al lado de la foto: abajo de todo no se veía
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const savedId = useRef(pet?.id); // si la ficha se crea pero falla la foto, el reintento no la duplica
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { if (source?.startsWith('blob:')) URL.revokeObjectURL(source); }, [source]);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir la misma foto
    if (!chosen) return;
    setPhotoError(''); setOpening(true);
    try { setCropping(URL.createObjectURL(await readable(chosen))); } catch (err) { setPhotoError((err as Error).message); }
    setOpening(false);
  }
  /** Cierra el encuadre sin cambios: queda la foto que había antes. */
  function closeCrop() {
    if (cropping && cropping !== source) URL.revokeObjectURL(cropping);
    setCropping(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    const body = petBody(f);
    const id = savedId.current;
    const r = id ? await api<{ id: string }>(`/api/admin/pets/${id}`, 'PATCH', body) : await api<{ id: string }>('/api/admin/pets', 'POST', body);
    if (r.error !== null) { setBusy(false); return setError(r.error); }
    savedId.current = r.data.id;
    const url = `/api/admin/pets/${r.data.id}/photo`;
    const p = photo ? await api(url, 'PUT', photo) : pet?.photo_path && !preview ? await api(url, 'DELETE') : null;
    if (p?.error) { setBusy(false); return setError(`Los datos se guardaron, pero la foto no. ${p.error} Tocá “Guardar” para reintentar.`); }
    onSaved(r.data.id);
  }

  return (
    <>
    <form onSubmit={save} className="space-y-6 rounded-3xl bg-white p-5 shadow-sm sm:p-7">
      <div className="flex items-center gap-4">
        <button type="button" disabled={opening} onClick={() => file.current?.click()} aria-label={preview ? 'Cambiar foto' : 'Agregar foto'}
          className="grid h-28 w-28 shrink-0 place-items-center overflow-hidden rounded-2xl bg-rose-soft text-4xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : <Icon name="paw" className="h-14 w-14 text-rose/70" />}
        </button>
        <div className="flex flex-col items-start gap-2">
          <button type="button" disabled={opening} onClick={() => file.current?.click()} className={btnGhost}>{opening ? 'Abriendo foto…' : preview ? 'Cambiar foto' : 'Agregar foto'}</button>
          {preview && (
            <div className="flex gap-4 text-sm">
              <button type="button" onClick={() => { setPhotoError(''); setCropping(source); }} className="px-1 py-1 underline">Encuadrar</button>
              <button type="button" aria-label="Quitar foto" onClick={() => { setPhoto(null); setPreview(null); setSource(null); }} className="px-1 py-1 underline">Quitar</button>
            </div>
          )}
        </div>
        <input ref={file} type="file" accept="image/*" onChange={pick} aria-label="Foto del perrito" tabIndex={-1} className="sr-only" />
      </div>
      {photoError && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{photoError}</p>}

      <PetInputs value={f} onChange={(c) => setF((x) => ({ ...x, ...c }))} />

      {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={btnGhost}>Volver</button>
        <button disabled={busy || opening} className={btnPrimary}>{busy ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </form>
    {/* Fuera del formulario, para que sus controles no lo envíen. */}
    {cropping && (
      <Cropper src={cropping} onCancel={closeCrop}
        onDone={(blob) => { setPhoto(blob); setPreview(URL.createObjectURL(blob)); setSource(cropping); setCropping(null); }}
        onError={() => { closeCrop(); setPhotoError('No pudimos abrir esa foto. Probá con otra, en JPG o PNG.'); }} />
    )}
    </>
  );
}
