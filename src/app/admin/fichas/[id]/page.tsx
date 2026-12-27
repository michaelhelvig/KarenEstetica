'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Behavior from '@/components/admin/Behavior';
import DateField from '@/components/admin/DateField';
import PetForm from '@/components/admin/PetForm';
import { useConfirm } from '@/components/admin/useConfirm';
import { api, btnGhost, btnPrimary, digits, fmt, input, label, money, thousands, todayAR, waLink } from '@/lib/adminUi';
import { photoUrl, type Pet, type Visit } from '@/lib/pets';

export default function Ficha() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const url = `/api/admin/pets/${id}`;
  const [d, setD] = useState<{ pet: Pet; visits: Visit[] } | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(todayAR);
  const [amount, setAmount] = useState('');
  const [service, setService] = useState('');
  const [ask, confirmDialog] = useConfirm();

  const load = useCallback(async () => {
    const r = await api<{ pet: Pet; visits: Visit[] }>(url);
    if (r.data) setD(r.data); else setError(r.error);
  }, [url]);
  useEffect(() => { load(); }, [load]);

  const alertBox = error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>;
  const back = <Link href="/admin/fichas" className="inline-block py-1 text-sm underline">‹ Todas las fichas</Link>;
  if (!d) return <div className="space-y-4">{back}{alertBox || <p className="text-ink/60">Cargando ficha…</p>}</div>;

  const { pet, visits } = d;
  const photo = photoUrl(pet);

  if (editing) return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl font-extrabold">Editar ficha de {pet.name}</h1>
      {/* Se recarga también al volver: puede haberse guardado algo aunque la foto haya fallado. */}
      <PetForm pet={pet} onSaved={async () => { await load(); setEditing(false); }} onCancel={async () => { await load(); setEditing(false); }} />
    </div>
  );

  async function change(path: string, method: string, body?: object) {
    setError(''); setBusy(true);
    const r = await api(path, method, body);
    setBusy(false);
    if (r.error !== null) { setError(r.error); return false; }
    return true;
  }
  async function remove() {
    if (!(await ask({ title: `¿Borrar la ficha de ${pet.name}?`, text: 'Se borran también su foto y sus visitas. No se puede deshacer.', yes: 'Sí, borrar' }))) return;
    if (await change(url, 'DELETE')) router.replace('/admin/fichas');
  }
  async function addVisit(e: React.FormEvent) {
    e.preventDefault();
    if (await change(`${url}/visits`, 'POST', { date, amount: Number(amount), service })) { setAmount(''); setService(''); setDate(todayAR()); load(); }
  }
  async function removeVisit(v: Visit) {
    if (!(await ask({ title: '¿Borrar esta visita?', text: `Es la del ${fmt(v.visit_date)}, por ${money(v.amount)}. No se puede deshacer.`, yes: 'Sí, borrar' }))) return;
    if (await change(`${url}/visits`, 'DELETE', { visitId: v.id })) load();
  }

  const rows: [string, React.ReactNode][] = [
    ['Dueño', pet.owner_name],
    ['Celular', pet.phone && <a className="underline" href={waLink(pet.phone)} target="_blank" rel="noopener noreferrer">{pet.phone}</a>],
    ['Dirección', pet.address],
    ['Valor de traslado', pet.transfer_fee != null && money(pet.transfer_fee)],
    ['Tamaño', pet.size],
    ['Comportamiento', pet.behavior && <Behavior value={pet.behavior} />],
  ];

  return (
    <div className="space-y-6">
      {back}
      {alertBox}
      <section className="overflow-hidden rounded-3xl bg-white shadow-sm sm:flex">
        <div className="grid aspect-square place-items-center bg-rose-soft text-8xl sm:w-72 sm:shrink-0 sm:self-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo ? <img src={photo} alt={`Foto de ${pet.name}`} className="h-full w-full object-cover" /> : <span aria-hidden>🐶</span>}
        </div>
        <div className="min-w-0 flex-1 space-y-4 p-5 sm:p-6">
          <h1 className="break-words font-display text-3xl font-extrabold leading-tight">{pet.name}</h1>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-2.5">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-sm text-ink/70">{k}</dt>
                <dd className="break-words font-semibold">{v || <span className="font-normal text-ink/60">Sin cargar</span>}</dd>
              </div>
            ))}
          </dl>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => { setError(''); setEditing(true); }} className={btnGhost}>Editar</button>
            <button type="button" disabled={busy} onClick={remove} className="rounded-xl border-2 border-red-300 px-4 py-2 font-semibold text-red-700 disabled:opacity-50">Borrar</button>
          </div>
        </div>
      </section>

      <section className="space-y-4 rounded-3xl bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-display text-2xl font-semibold">Visitas a la pelu</h2>
        <form onSubmit={addVisit} className="flex flex-wrap items-end gap-3">
          <DateField label="Fecha" max={todayAR()} value={date} onChange={setDate} />
          <div>
            <label className={label} htmlFor="v-amount">Valor cobrado ($)</label>
            <input id="v-amount" required inputMode="numeric" autoComplete="off" value={thousands(amount)} onChange={(e) => setAmount(digits(e.target.value))} className={`${input} w-36`} />
          </div>
          <div className="w-full">
            <label className={label} htmlFor="v-service">Servicio realizado <span className="font-normal text-ink/60">(opcional)</span></label>
            <textarea id="v-service" rows={3} maxLength={1000} placeholder="Qué se le hizo, qué herramientas usaste…" value={service} onChange={(e) => setService(e.target.value)} className={`${input} block w-full`} />
          </div>
          <button disabled={busy} className={btnPrimary}>Agregar visita</button>
        </form>
        <h3 className="pt-2 font-display text-xl font-semibold">Historial de visitas</h3>
        {visits.length === 0 ? <p className="text-ink/70">Todavía no hay visitas registradas.</p> : (
          <ul className="space-y-3">
            {visits.map((v) => (
              <li key={v.id} className="rounded-2xl border-2 border-rose/30 bg-blush py-2 pl-4 pr-2">
                <div className="flex items-center gap-4">
                  <div className="flex flex-1 flex-wrap gap-x-6 gap-y-1 tabular-nums">
                    <span><span className="text-sm text-ink/70">Fecha de visita:</span> {fmt(v.visit_date)}</span>
                    <span><span className="text-sm text-ink/70">Valor cobrado:</span> <b className="font-semibold">{money(v.amount)}</b></span>
                  </div>
                <button type="button" disabled={busy} onClick={() => removeVisit(v)} aria-label={`Borrar visita del ${fmt(v.visit_date)}`} className="h-10 w-10 rounded-xl text-ink/60 hover:bg-white hover:text-red-700">✕</button>
                </div>
                {v.service && <p className="mt-1 whitespace-pre-line break-words border-t border-rose/20 pb-1 pr-2 pt-2 text-sm"><span className="text-ink/70">Servicio realizado:</span> {v.service}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
      {confirmDialog}
    </div>
  );
}
