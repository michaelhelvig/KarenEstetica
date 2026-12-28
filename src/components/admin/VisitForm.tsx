'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { api, btnGhost, btnPrimary, digits, input, label, thousands, todayAR } from '@/lib/adminUi';
import { compressFull } from '@/lib/image';
import type { Visit } from '@/lib/pets';
import Cropper from './Cropper';
import DateField from './DateField';

type Photo = { full: Blob; profile: Blob; preview: string }; // full: completa, para la visita | profile: encuadrada, para el perfil

export type SavedVisit = { visit: Visit; photo_path: string | null; profileFailed?: boolean }; // photo_path: foto de perfil después de guardar

/** Formulario para registrar una visita, con foto opcional. */
export default function VisitForm({ url, onSaved }: { url: string; onSaved: (r: SavedVisit) => void }) {
  const [date, setDate] = useState(todayAR);
  const [amount, setAmount] = useState('');
  const [service, setService] = useState('');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [cropping, setCropping] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const preview = photo?.preview;
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { if (cropping) URL.revokeObjectURL(cropping); }, [cropping]);

  const unreadable = () => { setCropping(null); setError('No pudimos abrir esa foto. Probá con otra, en JPG o PNG.'); };
  async function cropped(profile: Blob) {
    try {
      const full = await compressFull(cropping!);
      setPhoto({ full, profile, preview: URL.createObjectURL(profile) });
      setCropping(null);
    } catch { unreadable(); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    const body = new FormData();
    body.set('date', date); body.set('amount', amount); body.set('service', service);
    if (photo) { body.set('photo', photo.full, 'visita.jpg'); body.set('profile', photo.profile, 'perfil.jpg'); }
    const r = await api<SavedVisit>(url, 'POST', body);
    setBusy(false);
    if (r.error !== null) return setError(r.error);
    setAmount(''); setService(''); setPhoto(null); setDate(todayAR());
    onSaved(r.data);
  }

  return (
    <>
      <form onSubmit={save} className="flex flex-wrap items-end gap-3">
        <DateField label="Fecha" max={todayAR()} value={date} onChange={setDate} />
        <div>
          <label className={label} htmlFor="v-amount">Valor cobrado ($)</label>
          <input id="v-amount" required inputMode="numeric" autoComplete="off" value={thousands(amount)} onChange={(e) => setAmount(digits(e.target.value))} className={`${input} w-36`} />
        </div>
        <div className="w-full">
          <label className={label} htmlFor="v-service">Servicio realizado <span className="font-normal text-ink/60">(opcional)</span></label>
          <textarea id="v-service" rows={3} maxLength={1000} placeholder="Qué se le hizo, qué herramientas usaste…" value={service} onChange={(e) => setService(e.target.value)} className={`${input} block w-full`} />
        </div>
        <div className="w-full">
          <p className={label}>Foto de cómo quedó <span className="font-normal text-ink/60">(opcional)</span></p>
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {preview && <img src={preview} alt="Foto elegida" className="h-20 w-20 rounded-xl object-cover" />}
            <button type="button" onClick={() => file.current?.click()} className={`${btnGhost} inline-flex items-center gap-2`}><Icon name="camera" />{photo ? 'Cambiar foto' : 'Agregar foto'}</button>
            {photo && <button type="button" onClick={() => setPhoto(null)} className="py-1 text-sm underline">Quitar</button>}
          </div>
          {photo && <p className="mt-2 text-sm text-ink/70">También va a ser la foto de perfil, si es la visita más reciente.</p>}
          <input ref={file} type="file" accept="image/*" aria-label="Foto de la visita" tabIndex={-1} className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setError(''); setCropping(URL.createObjectURL(f)); } }} />
        </div>
        {error && <p role="alert" className="w-full rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
        <button disabled={busy} className={btnPrimary}>{busy ? 'Guardando…' : 'Agregar visita'}</button>
      </form>
      {cropping && <Cropper src={cropping} title="Encuadrar para el perfil" onCancel={() => setCropping(null)} onDone={cropped} onError={unreadable} />}
    </>
  );
}
