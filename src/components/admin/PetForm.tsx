'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { api, btnGhost, btnPrimary, digits, input, label, thousands } from '@/lib/adminUi';
import { BEHAVIORS, MAX_EXTRA_PHONES, photoUrl, SIZES, type ExtraPhone, type Pet } from '@/lib/pets';
import { behaviorTone, minus } from './Behavior';
import Cropper from './Cropper';

const field = `${input} w-full`;

/** Formulario para crear (sin `pet`) o editar una ficha. */
export default function PetForm({ pet, onSaved, onCancel }: { pet?: Pet; onSaved: (id: string) => void; onCancel: () => void }) {
  const [f, setF] = useState({
    name: pet?.name ?? '', owner_name: pet?.owner_name ?? '', phone: pet?.phone ?? '', address: pet?.address ?? '',
    fee: pet?.transfer_fee != null ? String(Math.round(pet.transfer_fee)) : '', size: pet?.size ?? '', breed: pet?.breed ?? '', behavior: pet?.behavior ?? '',
  });
  const [extras, setExtras] = useState<ExtraPhone[]>(pet?.extra_phones ?? []); // números además del principal
  const setExtra = (i: number, change: Partial<ExtraPhone>) => setExtras((l) => l.map((x, k) => (k === i ? { ...x, ...change } : x)));
  const [photo, setPhoto] = useState<Blob | null>(null); // foto nueva, todavía sin subir
  const [preview, setPreview] = useState<string | null>(pet ? photoUrl(pet) : null);
  const [source, setSource] = useState<string | null>(preview); // foto completa, para poder volver a encuadrarla
  const [cropping, setCropping] = useState<string | null>(null); // foto abierta en la ventana de encuadre
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const savedId = useRef(pet?.id); // si la ficha se crea pero falla la foto, el reintento no la duplica
  const file = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => () => { if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { if (source?.startsWith('blob:')) URL.revokeObjectURL(source); }, [source]);

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir la misma foto
    if (!chosen) return;
    setError('');
    setCropping(URL.createObjectURL(chosen));
  }
  /** Cierra el encuadre sin cambios: queda la foto que había antes. */
  function closeCrop() {
    if (cropping && cropping !== source) URL.revokeObjectURL(cropping);
    setCropping(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    const { fee, ...rest } = f;
    const body = { ...rest, extra_phones: extras, transfer_fee: fee ? Number(fee) : null };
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
        <button type="button" onClick={() => file.current?.click()} aria-label={preview ? 'Cambiar foto' : 'Agregar foto'}
          className="grid h-28 w-28 shrink-0 place-items-center overflow-hidden rounded-2xl bg-rose-soft text-4xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : <Icon name="paw" className="h-14 w-14 text-rose/70" />}
        </button>
        <div className="flex flex-col items-start gap-2">
          <button type="button" onClick={() => file.current?.click()} className={btnGhost}>{preview ? 'Cambiar foto' : 'Agregar foto'}</button>
          {preview && (
            <div className="flex gap-4 text-sm">
              <button type="button" onClick={() => { setError(''); setCropping(source); }} className="px-1 py-1 underline">Encuadrar</button>
              <button type="button" aria-label="Quitar foto" onClick={() => { setPhoto(null); setPreview(null); setSource(null); }} className="px-1 py-1 underline">Quitar</button>
            </div>
          )}
        </div>
        <input ref={file} type="file" accept="image/*" onChange={pick} aria-label="Foto del perrito" tabIndex={-1} className="sr-only" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="p-owner">Nombre del dueño</label>
          <input id="p-owner" maxLength={80} autoComplete="off" value={f.owner_name} onChange={set('owner_name')} className={field} />
        </div>
        <div>
          <label className={label} htmlFor="p-name">Nombre del perrito</label>
          <input id="p-name" required maxLength={60} autoComplete="off" value={f.name} onChange={set('name')} className={field} />
        </div>
        <div>
          <label className={label} htmlFor="p-phone">Celular</label>
          <input id="p-phone" type="tel" maxLength={30} autoComplete="off" value={f.phone} onChange={set('phone')} className={field} />
          {extras.map((x, i) => (
            <div key={i} role="group" aria-label={`Número extra ${i + 1}`} className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-1.5">
              <input type="tel" autoFocus={!x.phone && !x.name} maxLength={30} autoComplete="off" aria-label="Número" placeholder="Número" value={x.phone} onChange={(e) => setExtra(i, { phone: e.target.value })} className={`${field} !px-2`} />
              <input maxLength={40} autoComplete="off" aria-label="De quién es" placeholder="Ej.: Mamá" value={x.name} onChange={(e) => setExtra(i, { name: e.target.value })} className={`${field} !px-2`} />
              <button type="button" aria-label={`Quitar número${x.name ? ` de ${x.name}` : ''}`} onClick={() => setExtras((l) => l.filter((_, k) => k !== i))} className="-mr-2 grid h-11 w-8 place-items-center rounded-xl text-ink/60"><Icon name="close" /></button>
            </div>
          ))}
          {extras.length < MAX_EXTRA_PHONES && (
            <button type="button" onClick={() => setExtras((l) => [...l, { phone: '', name: '' }])} className="mt-1 py-2 text-sm font-semibold text-rose-dark underline">+ Agregar otro número</button>
          )}
        </div>
        <div>
          <label className={label} htmlFor="p-address">Dirección <span className="font-normal text-ink/60">(opcional)</span></label>
          <input id="p-address" maxLength={200} autoComplete="off" value={f.address} onChange={set('address')} className={field} />
        </div>
        <div>
          <label className={label} htmlFor="p-breed">Raza <span className="font-normal text-ink/60">(opcional)</span></label>
          <input id="p-breed" maxLength={60} autoComplete="off" value={f.breed} onChange={set('breed')} className={field} />
        </div>
        <div>
          <label className={label} htmlFor="p-fee">Valor de traslado ($) <span className="font-normal text-ink/60">(opcional)</span></label>
          <input id="p-fee" inputMode="numeric" autoComplete="off" value={thousands(f.fee)} onChange={(e) => setF((x) => ({ ...x, fee: digits(e.target.value) }))} className={field} />
        </div>
        <fieldset>
          <legend className={label}>Tamaño</legend>
          <div className="grid grid-cols-6 gap-2">
            {SIZES.map((s, i) => (
              <button key={s} type="button" aria-pressed={f.size === s} onClick={() => setF((x) => ({ ...x, size: x.size === s ? '' : s }))}
                className={`${i < 3 ? 'col-span-2' : 'col-span-3'} rounded-xl border-2 px-1 py-2.5 text-sm font-semibold transition ${f.size === s ? 'border-rose bg-rose text-white' : 'border-ink/10 hover:border-rose'}`}>{s}</button>
            ))}
          </div>
          {f.size && !SIZES.includes(f.size) && <p className="mt-2 text-sm text-ink/70">Hasta ahora tenía “{f.size}”. Elegí el tamaño nuevo.</p>}
        </fieldset>
      </div>

      <fieldset>
        <legend className={label}>Comportamiento</legend>
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {BEHAVIORS.map((b) => (
            <button key={b.value} type="button" aria-pressed={f.behavior === b.value} aria-label={b.label} onClick={() => setF((x) => ({ ...x, behavior: x.behavior === b.value ? '' : b.value }))}
              className={`h-11 whitespace-nowrap rounded-xl border-2 text-base font-bold leading-none transition sm:text-2xl ${f.behavior === b.value ? `bg-ink/5 ${behaviorTone(b.value)} border-current` : 'border-ink/10 text-ink/60 hover:border-ink/30'}`}>{minus(b.value)}</button>
          ))}
        </div>
        <div aria-hidden className="mt-1 flex justify-between text-sm text-ink/70"><span>{BEHAVIORS[0].label}</span><span>{BEHAVIORS[BEHAVIORS.length - 1].label}</span></div>
      </fieldset>

      {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={btnGhost}>Volver</button>
        <button disabled={busy} className={btnPrimary}>{busy ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </form>
    {/* Fuera del formulario, para que sus controles no lo envíen. */}
    {cropping && (
      <Cropper src={cropping} onCancel={closeCrop}
        onDone={(blob) => { setPhoto(blob); setPreview(URL.createObjectURL(blob)); setSource(cropping); setCropping(null); }}
        onError={() => { closeCrop(); setError('No pudimos abrir esa foto. Probá con otra, en JPG o PNG.'); }} />
    )}
    </>
  );
}
