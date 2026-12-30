'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import Link from 'next/link';
import { api, btnPrimary, input, peek, petUrl, PETS_URL, preload } from '@/lib/adminUi';
import { byOwner, byVisit, norm, photoUrl, type PetSummary } from '@/lib/pets';

/** Karen se maneja por el dueño: es el nombre principal y el que ordena la lista. Sin dueño cargado, va el del perrito. */
const title = (p: PetSummary) => p.owner_name || p.name;

export default function Fichas() {
  const [pets, setPets] = useState(() => peek<{ pets: PetSummary[] }>(PETS_URL)?.pets ?? null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    api<{ pets: PetSummary[] }>(PETS_URL).then((r) => (r.data ? setPets(r.data.pets) : setError(r.error)));
  }, []);

  // Buscar al dueño muestra su tarjeta con todos los perritos; buscar un perrito lo muestra a él solo.
  const text = norm(q);
  const shown = pets && byOwner(pets).flatMap((dogs) => (norm(dogs[0].owner_name ?? '').includes(text) ? [dogs]
    : dogs.filter((p) => norm(`${p.name} ${p.owner_name ?? ''}`).includes(text)).map((p) => [p])))
    .sort(([a], [b]) => title(a).localeCompare(title(b), 'es') || a.name.localeCompare(b.name, 'es'));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold">Fichas</h1>
        <Link href="/fichas/nueva" className={btnPrimary}>+ Nueva mascota</Link>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
      {!pets && !error && <p className="text-ink/60">Cargando fichas…</p>}
      {pets?.length === 0 && <p className="text-ink/70">Todavía no hay fichas. Creá la primera con “Nueva mascota”.</p>}

      {!!pets?.length && (
        <input type="search" aria-label="Buscar ficha" placeholder="Buscar por dueño o perrito" value={q} onChange={(e) => setQ(e.target.value)} className={`${input} w-full sm:max-w-sm`} />
      )}
      {!!pets?.length && shown?.length === 0 && <p className="text-ink/70">No hay fichas que coincidan con “{q}”.</p>}

      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
        {shown?.map((dogs) => <OwnerCard key={dogs[0].id} dogs={dogs} />)}
      </ul>
    </div>
  );
}

/** Tarjeta de un dueño. Si tiene varios perritos, la foto se reparte entre ellos y cada parte abre su ficha. Con más de 4, toda la tarjeta abre la pantalla con todos. */
function OwnerCard({ dogs }: { dogs: PetSummary[] }) {
  const [first] = dogs, several = dogs.length > 1;
  const many = dogs.length > 4, cells = many ? byVisit(dogs).slice(0, 3) : dogs, all = `/fichas/${first.id}/perritos`;
  const link = (p: PetSummary) => (many ? { href: all } : { href: `/fichas/${p.id}`, onPointerDown: () => preload(petUrl(p.id)) });
  return (
    <li className="overflow-hidden rounded-2xl bg-white shadow-sm transition hover:shadow-md">
      <div className={`grid aspect-square gap-[3px] ${several ? 'grid-cols-2' : ''} ${dogs.length > 2 ? 'grid-rows-2' : ''}`}>
        {cells.map((p, i) => {
          const src = photoUrl(p);
          return (
            <Link key={p.id} {...link(p)} aria-label={many ? undefined : `Ficha de ${p.name}`} aria-hidden={many || undefined} tabIndex={many ? -1 : undefined} className={`relative grid min-h-0 min-w-0 place-items-center overflow-hidden bg-rose-soft ${dogs.length === 3 && i === 0 ? 'row-span-2' : ''}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {src ? <img src={src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : <Icon name="paw" className={`h-1/2 w-1/2 text-rose/70 ${several ? '-mt-5' : ''}`} />}
              {several && <span className="absolute bottom-1.5 left-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-full bg-white/95 px-2 py-0.5 text-xs font-semibold">{p.name}</span>}
            </Link>
          );
        })}
        {many && <Link href={all} aria-hidden tabIndex={-1} className="grid place-items-center bg-rose-soft font-display text-2xl font-semibold text-rose-dark">+{dogs.length - 3}</Link>}
      </div>
      <Link {...link(first)} className="block px-3 py-2.5">
        <span className="block truncate font-display text-lg font-semibold leading-tight">{title(first)}</span>
        {first.owner_name && <span className="block truncate text-sm text-ink/70">{several ? `${dogs.length} perritos` : first.name}</span>}
      </Link>
    </li>
  );
}
