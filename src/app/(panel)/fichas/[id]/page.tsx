'use client';
import { useCallback, useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Behavior from '@/components/admin/Behavior';
import PetForm from '@/components/admin/PetForm';
import PhotoViewer from '@/components/admin/PhotoViewer';
import VisitForm from '@/components/admin/VisitForm';
import VisitPrices from '@/components/admin/VisitPrices';
import { useConfirm } from '@/components/admin/useConfirm';
import { api, btnGhost, fmt, kilos, money, patchCache, peek, petUrl, PETS_URL, preload, waLink } from '@/lib/adminUi';
import { useBackClose } from '@/lib/useBackClose';
import { byOwner, photoUrl, visitThumbUrl, visitTotal, type Pet, type PetSummary, type Visit, type Worker } from '@/lib/pets';

type Data = { pet: Pet; visits: Visit[]; workers: Worker[] }; // visits: de la más nueva a la más vieja

export default function Ficha() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const url = petUrl(id);
  const [d, setD] = useState(() => peek<Data>(url) ?? null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fixing, setFixing] = useState<string | null>(null); // id de la visita que se está corrigiendo
  const [viewing, setViewing] = useState<Visit | null>(null); // visita con la foto abierta en grande
  const [pets, setPets] = useState(() => peek<{ pets: PetSummary[] }>(PETS_URL)?.pets ?? []); // para saber si el dueño tiene otros perritos
  const [ask, confirmDialog] = useConfirm();

  const load = useCallback(async () => {
    const r = await api<Data>(url);
    if (r.data) setD(r.data); else setError(r.error);
  }, [url]);
  useEffect(() => { load(); }, [load]);
  // Se recarga también al volver: puede haberse guardado algo aunque la foto haya fallado.
  const stopEditing = async () => { await load(); setEditing(false); };
  useBackClose(editing, stopEditing);
  // Se vuelve a pedir con cada cambio de la ficha: al corregir el dueño o el celular pueden juntarse o separarse.
  const owner = d && JSON.stringify([d.pet.name, d.pet.owner_name, d.pet.phone, d.pet.extra_phones]);
  useEffect(() => { if (owner) api<{ pets: PetSummary[] }>(PETS_URL).then((r) => { if (r.data) setPets(r.data.pets); }); }, [owner]);

  /** Refleja en pantalla lo que ya se guardó, sin volver a pedir la ficha. */
  function show(photo_path: string | null, fn: (v: Visit[]) => Visit[]) {
    const next = (x: Data): Data => ({ ...x, pet: { ...x.pet, photo_path }, visits: fn(x.visits) });
    setD((x) => x && next(x));
    patchCache<Data>(url, next);
    patchCache<{ pets: PetSummary[] }>(PETS_URL, (x) => ({ pets: x.pets.map((p) => (p.id === id ? { ...p, photo_path } : p)) }));
  }

  const alertBox = error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>;
  const back = <Link href="/fichas" className="inline-flex items-center gap-1 py-1 text-sm underline"><Icon name="left" className="h-4 w-4" />Todas las fichas</Link>;
  if (!d) return <div className="space-y-4">{back}{alertBox || <p className="text-ink/60">Cargando ficha…</p>}</div>;

  const { pet, visits, workers } = d;
  const photo = photoUrl(pet);
  const dogs = byOwner(pets).find((g) => g.some((p) => p.id === id)) ?? [];

  if (editing) return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl font-extrabold">Editar ficha de {pet.name}</h1>
      <PetForm pet={pet} onSaved={stopEditing} onCancel={stopEditing} />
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
    if (!(await ask({ title: `¿Borrar la ficha de ${pet.name}?`, text: 'Se borran también sus visitas y todas sus fotos. Lo que ya se sumó en el Resumen queda. No se puede deshacer.', yes: 'Sí, borrar' }))) return;
    if (!(await change(url, 'DELETE'))) return;
    patchCache<{ pets: PetSummary[] }>(PETS_URL, (x) => ({ pets: x.pets.filter((p) => p.id !== id) }));
    router.replace('/fichas');
  }
  async function removeVisit(v: Visit) {
    const withPhoto = visits.filter((x) => x.photo_path); // de la más nueva a la más vieja
    const profile = withPhoto[0]?.id !== v.id ? ''
      : withPhoto.length > 1 ? ' La foto de perfil pasa a ser la de la visita anterior.' : ' La ficha queda sin foto de perfil.';
    if (!(await ask({ title: '¿Borrar esta visita?', text: `Es la del ${fmt(v.visit_date)}, por ${money(visitTotal(v))}.${v.counted ? ' También se descuenta del Resumen.' : ''}${profile} No se puede deshacer.`, yes: 'Sí, borrar' }))) return;
    setError('');
    show(pet.photo_path, (l) => l.filter((x) => x.id !== v.id)); // desaparece al instante; la foto de perfil cambia al confirmarse
    const r = await api<{ photo_path: string | null; profileFailed?: boolean }>(`${url}/visits`, 'DELETE', { visitId: v.id });
    if (r.error !== null) { await load(); return setError(r.error); }
    if (r.data.profileFailed) setError('La visita se borró, pero no se pudo actualizar la foto de perfil. Podés cambiarla desde “Editar”.');
    show(r.data.photo_path, (l) => l);
  }

  const phones = [...(pet.phone ? [{ phone: pet.phone, name: '' }] : []), ...pet.extra_phones];
  const rows: [string, React.ReactNode][] = [
    pet.owner_name ? ['Perrito', pet.name] : ['Dueño', null], // el dueño es el título; si no está cargado, va el perrito
    ['Celular', phones.length > 0 && phones.map((x, i) => (
      <span key={i} className={i ? 'mt-1.5 block text-sm' : 'block'}>
        <a className="underline" href={waLink(x.phone)} target="_blank" rel="noopener noreferrer">{x.phone}</a>{x.name && <span className="font-normal text-ink/70"> ({x.name})</span>}
      </span>
    ))],
    ['Dirección', pet.address],
    ['Valor de traslado', pet.transfer_fee != null && money(pet.transfer_fee)],
    ['Tamaño', pet.size],
    ['Peso', pet.weight != null && kilos(pet.weight)],
    ['Raza', pet.breed],
    ['Comportamiento', pet.behavior && <Behavior value={pet.behavior} />],
  ];

  return (
    <div className="space-y-6">
      {back}
      {alertBox}
      <section className="overflow-hidden rounded-3xl bg-white shadow-sm sm:flex">
        <div className="grid aspect-square place-items-center bg-rose-soft text-8xl sm:w-72 sm:shrink-0 sm:self-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo ? <img src={photo} alt={`Foto de ${pet.name}`} className="h-full w-full object-cover" /> : <Icon name="paw" className="h-1/2 w-1/2 text-rose/70" />}
        </div>
        <div className="min-w-0 flex-1 space-y-4 p-5 sm:p-6">
          <h1 className="break-words font-display text-3xl font-extrabold leading-tight">{pet.owner_name || pet.name}</h1>
          {dogs.length > 4 && <Link href={`/fichas/${id}/perritos`} className="inline-block rounded-full bg-rose-soft px-4 py-2 text-sm font-semibold transition hover:bg-rose/30">Ver los {dogs.length} perritos</Link>}
          {dogs.length > 1 && dogs.length <= 4 && (
            <nav aria-label={`Perritos de ${pet.owner_name}`} className="flex flex-wrap gap-2">
              {dogs.map((p) => (
                <Link key={p.id} replace href={`/fichas/${p.id}`} onPointerDown={() => preload(petUrl(p.id))} aria-current={p.id === id ? 'page' : undefined}
                  className={`max-w-full truncate rounded-full px-4 py-2 text-sm font-semibold transition ${p.id === id ? 'bg-rose text-white' : 'bg-rose-soft hover:bg-rose/30'}`}>{p.name}</Link>
              ))}
            </nav>
          )}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 sm:gap-x-5">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className={`text-sm text-ink/70 ${k === 'Celular' ? 'self-baseline' : ''}`}>{k}</dt>
                <dd className={`break-words font-semibold ${k === 'Celular' ? 'self-baseline' : ''}`}>{v || <span className="font-normal text-ink/60">Sin cargar</span>}</dd>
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
        <VisitForm url={`${url}/visits`} workers={workers} fee={pet.transfer_fee} onSaved={({ visit, photo_path, profileFailed }) => {
          setError(profileFailed ? 'La visita se guardó con su foto, pero no se pudo cambiar la foto de perfil. Podés cambiarla desde “Editar”.' : '');
          show(photo_path, (l) => [visit, ...l].sort((a, b) => b.visit_date.localeCompare(a.visit_date))); // a igual fecha, primero la recién cargada
        }} />
        <h3 className="pt-2 font-display text-xl font-semibold">Historial de visitas</h3>
        {visits.length === 0 ? <p className="text-ink/70">Todavía no hay visitas registradas.</p> : (
          <ul className="space-y-3">
            {visits.map((v) => (
              fixing === v.id ? (
              <li key={v.id} className="space-y-3 rounded-2xl border-2 border-rose bg-blush p-4">
                <h4 className="font-display text-lg font-semibold">Editar visita del {fmt(v.visit_date)}</h4>
                <VisitForm url={`${url}/visits`} workers={workers} fee={pet.transfer_fee} visit={v} onCancel={() => setFixing(null)} onSaved={({ visit, photo_path, profileFailed }) => {
                  setError(profileFailed ? 'La visita se corrigió, pero no se pudo actualizar la foto de perfil. Podés cambiarla desde “Editar”.' : '');
                  show(photo_path, (l) => l.map((x) => (x.id === visit.id ? visit : x)).sort((a, b) => b.visit_date.localeCompare(a.visit_date)));
                  setFixing(null);
                }} />
              </li>
              ) : (
              <li key={v.id} className="rounded-2xl border-2 border-rose/30 bg-blush py-2 pl-4 pr-2">
                <div className="flex items-center gap-2">
                  <div className="flex flex-1 flex-wrap gap-x-6 gap-y-1 tabular-nums">
                    <span><span className="text-sm text-ink/70">Fecha de visita:</span> {fmt(v.visit_date)}</span>
                    <span><span className="text-sm text-ink/70">Valor cobrado:</span> <b className="font-semibold">{money(visitTotal(v))}</b></span>
                    {v.worker_id && <span><span className="text-sm text-ink/70">Lo bañó:</span> {workers.find((w) => w.id === v.worker_id)?.name}</span>}
                  </div>
                  <div className="flex shrink-0">
                    <button type="button" disabled={busy} onClick={() => { setError(''); setFixing(v.id); }} aria-label={`Editar visita del ${fmt(v.visit_date)}`} className="grid h-10 w-10 place-items-center rounded-xl text-ink/60 hover:bg-white hover:text-rose-dark"><Icon name="edit" /></button>
                    <button type="button" disabled={busy} onClick={() => removeVisit(v)} aria-label={`Borrar visita del ${fmt(v.visit_date)}`} className="grid h-10 w-10 place-items-center rounded-xl text-ink/60 hover:bg-white hover:text-red-700"><Icon name="close" /></button>
                  </div>
                </div>
                {(Number(v.products) > 0 || Number(v.transport) > 0) && <p className="pb-1 pr-2 text-sm text-ink/70"><VisitPrices visit={v} /></p>}
                {v.service && <p className="mt-1 whitespace-pre-line break-words border-t border-rose/20 pb-1 pr-2 pt-2 text-sm"><span className="text-ink/70">Servicio realizado:</span> {v.service}</p>}
                {v.photo_path && (
                  <button type="button" onClick={() => setViewing(v)} aria-label={`Ver foto de la visita del ${fmt(v.visit_date)}`} className="mb-2 mt-2 block h-28 w-28 overflow-hidden rounded-xl bg-rose-soft">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={visitThumbUrl(v)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  </button>
                )}
              </li>
              )
            ))}
          </ul>
        )}
      </section>
      {viewing && <PhotoViewer src={photoUrl(viewing)!} title={`${pet.name} · ${fmt(viewing.visit_date)}`} onClose={() => setViewing(null)} />}
      {confirmDialog}
    </div>
  );
}
