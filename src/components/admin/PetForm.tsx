'use client';
import { useEffect, useRef, useState } from 'react';
import { api, btnGhost, btnPrimary, digits, input, label, thousands } from '@/lib/adminUi';
import { BEHAVIORS, photoUrl, SIZES, type Pet } from '@/lib/pets';
import { behaviorTone, minus } from './Behavior';

const field = `${input} w-full`;

type View = { zoom: number; cx: number; cy: number }; // cx, cy: centro del recuadro, en píxeles de la foto
const MAX_ZOOM = 4;

/** Ventana para encuadrar: se arrastra la foto y se acerca con la barra o con dos dedos. Devuelve un JPEG cuadrado y liviano. */
function Cropper({ src, onDone, onCancel, onError }: { src: string; onDone: (b: Blob) => void; onCancel: () => void; onError: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<View>({ zoom: 1, cx: 0, cy: 0 });

  useEffect(() => { dialog.current?.showModal(); }, []);

  const sideOf = (zoom: number) => (size ? Math.min(size.w, size.h) / zoom : 1); // lado del recuadro, en píxeles de la foto
  /** Aplica un cambio sin dejar que el recuadro se salga de la foto. */
  const change = (fn: (v: View) => View) => setView((old) => {
    if (!size) return old;
    const v = fn(old);
    const zoom = Math.min(MAX_ZOOM, Math.max(1, v.zoom));
    const half = sideOf(zoom) / 2;
    return { zoom, cx: Math.min(size.w - half, Math.max(half, v.cx)), cy: Math.min(size.h - half, Math.max(half, v.cy)) };
  });

  /** Centro y separación de los dedos (o el mouse) apoyados. */
  const touch = () => {
    const p = [...pointers.current.values()].slice(0, 2);
    const x = p.reduce((a, b) => a + b.x, 0) / p.length, y = p.reduce((a, b) => a + b.y, 0) / p.length;
    return { x, y, gap: p.length === 2 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
  };
  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    const before = touch();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = touch();
    const width = e.currentTarget.clientWidth;
    change((v) => {
      const k = sideOf(v.zoom) / width;
      return {
        zoom: before.gap && after.gap ? v.zoom * (after.gap / before.gap) : v.zoom,
        cx: v.cx - (after.x - before.x) * k, cy: v.cy - (after.y - before.y) * k,
      };
    });
  }
  const release = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); };

  function arrows(e: React.KeyboardEvent) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    change((v) => ({ ...v, cx: v.cx + d[0] * sideOf(v.zoom) * 0.05, cy: v.cy + d[1] * sideOf(v.zoom) * 0.05 }));
  }

  function done() {
    if (!size || !img.current) return;
    const side = sideOf(view.zoom);
    const c = document.createElement('canvas');
    c.width = c.height = Math.max(1, Math.round(Math.min(1000, side)));
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff'; // los PNG transparentes quedarían con fondo negro
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img.current, view.cx - side / 2, view.cy - side / 2, side, side, 0, 0, c.width, c.height);
    c.toBlob((b) => (b ? onDone(b) : onError()), 'image/jpeg', 0.85);
  }

  const side = sideOf(view.zoom);
  const pct = (n: number) => `${(n / side) * 100}%`;

  return (
    <dialog ref={dialog} onClose={onCancel} aria-labelledby="crop-title"
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-sm rounded-3xl bg-white p-5 text-ink shadow-2xl backdrop:bg-ink/40">
      <div className="space-y-4">
        <div>
          <h2 id="crop-title" className="font-display text-2xl font-semibold">Encuadrar foto</h2>
          <p className="text-sm text-ink/70">Arrastrá la foto para acomodarla.</p>
        </div>
        <div role="group" tabIndex={0} aria-label="Foto: movela arrastrando o con las flechas" onKeyDown={arrows}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
          onPointerMove={move} onPointerUp={release} onPointerCancel={release}
          className="relative mx-auto aspect-square w-full max-w-[min(100%,55dvh)] cursor-move touch-none select-none overflow-hidden rounded-2xl bg-rose-soft">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={img} src={src} alt="" draggable={false} onError={onError}
            onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
              setSize({ w, h }); setView({ zoom: 1, cx: w / 2, cy: h / 2 });
            }}
            className="absolute max-w-none"
            style={size ? { width: pct(size.w), height: pct(size.h), left: pct(side / 2 - view.cx), top: pct(side / 2 - view.cy) } : { visibility: 'hidden' }} />
        </div>
        <label className="block text-sm font-semibold">
          Acercar
          <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={view.zoom} onChange={(e) => { const zoom = Number(e.target.value); change((v) => ({ ...v, zoom })); }} className="mt-1 block h-8 w-full accent-rose" />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => dialog.current?.close()} className={btnGhost}>Volver</button>
          <button type="button" onClick={done} disabled={!size} className={btnPrimary}>Usar foto</button>
        </div>
      </div>
    </dialog>
  );
}

/** Formulario para crear (sin `pet`) o editar una ficha. */
export default function PetForm({ pet, onSaved, onCancel }: { pet?: Pet; onSaved: (id: string) => void; onCancel: () => void }) {
  const [f, setF] = useState({
    name: pet?.name ?? '', owner_name: pet?.owner_name ?? '', phone: pet?.phone ?? '', address: pet?.address ?? '',
    fee: pet?.transfer_fee != null ? String(Math.round(pet.transfer_fee)) : '', size: pet?.size ?? '', behavior: pet?.behavior ?? '',
  });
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
    const body = { ...rest, transfer_fee: fee ? Number(fee) : null };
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
            {preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : <span aria-hidden>🐶</span>}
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
            <label className={label} htmlFor="p-name">Nombre del perrito</label>
            <input id="p-name" required maxLength={60} autoComplete="off" value={f.name} onChange={set('name')} className={field} />
          </div>
          <div>
            <label className={label} htmlFor="p-owner">Nombre del dueño</label>
            <input id="p-owner" maxLength={80} autoComplete="off" value={f.owner_name} onChange={set('owner_name')} className={field} />
          </div>
          <div>
            <label className={label} htmlFor="p-phone">Celular</label>
            <input id="p-phone" type="tel" maxLength={30} autoComplete="off" value={f.phone} onChange={set('phone')} className={field} />
          </div>
          <div>
            <label className={label} htmlFor="p-address">Dirección <span className="font-normal text-ink/60">(opcional)</span></label>
            <input id="p-address" maxLength={200} autoComplete="off" value={f.address} onChange={set('address')} className={field} />
          </div>
          <div>
            <label className={label} htmlFor="p-fee">Valor de traslado ($) <span className="font-normal text-ink/60">(opcional)</span></label>
            <input id="p-fee" inputMode="numeric" autoComplete="off" value={thousands(f.fee)} onChange={(e) => setF((x) => ({ ...x, fee: digits(e.target.value) }))} className={field} />
          </div>
          <fieldset>
            <legend className={label}>Tamaño</legend>
            <div className="grid grid-cols-3 gap-2">
              {SIZES.map((s) => (
                <button key={s} type="button" aria-pressed={f.size === s} onClick={() => setF((x) => ({ ...x, size: x.size === s ? '' : s }))}
                  className={`rounded-xl border-2 py-2 font-semibold transition ${f.size === s ? 'border-rose bg-rose text-white' : 'border-ink/10 hover:border-rose'}`}>{s}</button>
              ))}
            </div>
          </fieldset>
        </div>

        <fieldset>
          <legend className={label}>Comportamiento</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {BEHAVIORS.map((b) => (
              <button key={b.value} type="button" aria-pressed={f.behavior === b.value} aria-label={b.label} onClick={() => setF((x) => ({ ...x, behavior: x.behavior === b.value ? '' : b.value }))}
                className={`rounded-xl border-2 py-2 text-2xl font-bold leading-none transition ${f.behavior === b.value ? `${behaviorTone(b.value)} border-current` : 'border-ink/10 text-ink/60 hover:border-ink/30'}`}>{minus(b.value)}</button>
            ))}
          </div>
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