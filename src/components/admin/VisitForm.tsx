'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { api, btnGhost, btnPrimary, digits, input, label, money, thousands, todayAR } from '@/lib/adminUi';
import { compressFull, readable } from '@/lib/image';
import { visitThumbUrl, visitTotal, type Visit, type Worker } from '@/lib/pets';
import Cropper from './Cropper';
import DateField from './DateField';

type Photo = { full: Blob; profile: Blob; preview: string }; // full: completa, para la visita | profile: encuadrada, para el perfil

export type SavedVisit = { visit: Visit; photo_path: string | null; profileFailed?: boolean }; // photo_path: foto de perfil después de guardar

const pesos = (n?: number | null) => (Number(n) ? String(Math.round(Number(n))) : '');

/** Formulario para registrar una visita, con foto opcional, o para corregir una ya cargada (`visit`). `fee`: valor de traslado de la ficha. */
export default function VisitForm({ url, workers, fee, visit, onSaved, onCancel }: { url: string; workers: Worker[]; fee: number | null; visit?: Visit; onSaved: (r: SavedVisit) => void; onCancel?: () => void }) {
  const id = useId();
  const [date, setDate] = useState(() => visit?.visit_date ?? todayAR());
  const [amount, setAmount] = useState(visit ? String(Math.round(visit.amount)) : '');
  const [products, setProducts] = useState(pesos(visit?.products));
  const [transport, setTransport] = useState(pesos(visit?.transport));
  const [worker, setWorker] = useState<number | null>(visit?.worker_id ?? null);
  const [service, setService] = useState(visit?.service ?? '');
  const [photo, setPhoto] = useState<Photo | null>(null); // foto nueva, todavía sin subir
  const [old, setOld] = useState(visit && visitThumbUrl(visit)); // la que ya tenía la visita; se vacía al quitarla
  const [cropping, setCropping] = useState<string | null>(null);
  const [opening, setOpening] = useState(false); // abriendo la foto recién elegida: si hay que convertirla, tarda
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const preview = photo?.preview, shown = preview ?? old;
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { if (cropping) URL.revokeObjectURL(cropping); }, [cropping]);

  const unreadable = () => { setCropping(null); setError('No pudimos abrir esa foto. Probá con otra, en JPG o PNG.'); };
  async function choose(f: File) {
    setError(''); setOpening(true);
    try { setCropping(URL.createObjectURL(await readable(f))); } catch (e) { setError((e as Error).message); }
    setOpening(false);
  }
  async function cropped(profile: Blob) {
    try {
      const full = await compressFull(cropping!);
      setPhoto({ full, profile, preview: URL.createObjectURL(profile) });
      setCropping(null);
    } catch { unreadable(); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (!worker && (!visit || visit.counted)) return setError('Elegí quién lo bañó.');
    setBusy(true);
    const body = new FormData();
    body.set('date', date); body.set('amount', amount); body.set('service', service);
    body.set('products', products); body.set('transport', transport); body.set('worker', String(worker ?? ''));
    if (photo) { body.set('photo', photo.full, 'visita.jpg'); body.set('profile', photo.profile, 'perfil.jpg'); }
    if (visit) { body.set('visitId', visit.id); if (visit.photo_path && !photo && !old) body.set('removePhoto', '1'); }
    const r = await api<SavedVisit>(url, visit ? 'PATCH' : 'POST', body);
    setBusy(false);
    if (r.error !== null) return setError(r.error);
    if (!visit) { setAmount(''); setProducts(''); setTransport(''); setWorker(null); setService(''); setPhoto(null); setDate(todayAR()); }
    onSaved(r.data);
  }

  const total = visitTotal({ amount: Number(amount), products: Number(products), transport: Number(transport) });
  const team = workers.filter((w) => w.active || w.id === visit?.worker_id);

  return (
    <>
      <form onSubmit={save} className="flex flex-wrap items-start gap-3">
        <div className="w-full"><DateField label="Fecha" max={todayAR()} value={date} onChange={setDate} /></div>
        <div>
          <label className={label} htmlFor={`${id}-amount`}>Precio del servicio ($)</label>
          <input id={`${id}-amount`} required inputMode="numeric" autoComplete="off" value={thousands(amount)} onChange={(e) => setAmount(digits(e.target.value))} className={`${input} w-44`} />
        </div>
        <div>
          <label className={label} htmlFor={`${id}-products`}>Productos ($) <span className="font-normal text-ink/60">(opcional)</span></label>
          <input id={`${id}-products`} inputMode="numeric" autoComplete="off" value={thousands(products)} onChange={(e) => setProducts(digits(e.target.value))} className={`${input} w-44`} />
        </div>
        <div>
          <label className={label} htmlFor={`${id}-transport`}>Traslado ($) <span className="font-normal text-ink/60">(opcional)</span></label>
          <input id={`${id}-transport`} inputMode="numeric" autoComplete="off" value={thousands(transport)} onChange={(e) => setTransport(digits(e.target.value))} className={`${input} w-44`} />
          {pesos(fee) && transport !== pesos(fee) && <button type="button" onClick={() => setTransport(pesos(fee))} className="mt-1 block py-1 text-sm underline">Poner {money(Number(pesos(fee)))}, el de la ficha</button>}
        </div>
        {(products || transport) && <p className="w-full rounded-xl bg-green-100 px-3 py-2 text-green-900">Total cobrado: <b className="font-semibold tabular-nums">{money(total)}</b></p>}
        <fieldset className="w-full">
          <legend className={label}>¿Quién lo bañó?</legend>
          <div className="flex flex-wrap gap-2">
            {team.map((w) => (
              <button key={w.id} type="button" aria-pressed={worker === w.id} onClick={() => { setError(''); setWorker(w.id); }}
                className={`min-w-[5.5rem] flex-1 rounded-xl border-2 px-3 py-2.5 font-semibold transition sm:flex-none ${worker === w.id ? 'border-rose bg-rose text-white' : 'border-ink/10 bg-white hover:border-rose'}`}>{w.name}</button>
            ))}
          </div>
          {visit && !visit.counted && <p className="mt-2 text-sm text-ink/70">Esta visita es de antes de que el Resumen se sumara solo, así que no cambia lo facturado.</p>}
        </fieldset>
        <div className="w-full">
          <label className={label} htmlFor={`${id}-service`}>Servicio realizado <span className="font-normal text-ink/60">(opcional)</span></label>
          <textarea id={`${id}-service`} rows={3} maxLength={1000} placeholder="Qué se le hizo, qué herramientas usaste…" value={service} onChange={(e) => setService(e.target.value)} className={`${input} block w-full`} />
        </div>
        <div className="w-full">
          <p className={label}>Foto de cómo quedó <span className="font-normal text-ink/60">(opcional)</span></p>
          <div className="flex flex-wrap items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {shown && <img src={shown} alt={photo ? 'Foto elegida' : 'Foto de la visita'} className="h-20 w-20 rounded-xl object-cover" />}
            <button type="button" disabled={opening} onClick={() => file.current?.click()} className={`${btnGhost} inline-flex items-center gap-2`}><Icon name="camera" />{opening ? 'Abriendo foto…' : shown ? 'Cambiar foto' : 'Agregar foto'}</button>
            {shown && <button type="button" onClick={() => { setPhoto(null); setOld(undefined); }} className="py-1 text-sm underline">Quitar</button>}
          </div>
          {photo && <p className="mt-2 text-sm text-ink/70">También va a ser la foto de perfil, si es la visita más reciente.</p>}
          <input ref={file} type="file" accept="image/*" aria-label="Foto de la visita" tabIndex={-1} className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) choose(f); }} />
        </div>
        {error && <p role="alert" className="w-full rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
        <button disabled={busy || opening} className={btnPrimary}>{busy ? 'Guardando…' : visit ? 'Guardar' : 'Agregar visita'}</button>
        {onCancel && <button type="button" disabled={busy} onClick={onCancel} className={btnGhost}>Cancelar</button>}
      </form>
      {cropping && <Cropper src={cropping} title="Encuadrar para el perfil" onCancel={() => setCropping(null)} onDone={cropped} onError={unreadable} />}
    </>
  );
}
