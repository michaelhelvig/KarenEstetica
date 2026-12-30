'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api, lastSeen, peek, petUrl, PETS_URL, preload, waLink } from '@/lib/adminUi';
import { byOwner, byVisit, photoUrl, type PetSummary } from '@/lib/pets';

/** Todos los perritos de un mismo dueño. `id` es el de cualquiera de ellos. */
export default function Perritos() {
  const { id } = useParams<{ id: string }>();
  const [pets, setPets] = useState(() => peek<{ pets: PetSummary[] }>(PETS_URL)?.pets ?? null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ pets: PetSummary[] }>(PETS_URL).then((r) => (r.data ? setPets(r.data.pets) : setError(r.error)));
  }, []);

  const dogs = byVisit(pets ? byOwner(pets).find((g) => g.some((p) => p.id === id)) ?? [] : []);
  // Un mismo número puede estar escrito distinto en cada ficha: se compara por sus últimos dígitos.
  const phones = [...new Map(dogs.flatMap((p) => (p.phone ? [[p.phone.replace(/\D/g, '').slice(-8), p.phone] as const] : []))).values()];

  return (
    <div className="space-y-5">
      <Link href="/fichas" className="inline-flex items-center gap-1 py-1 text-sm underline"><Icon name="left" className="h-4 w-4" />Todas las fichas</Link>
      {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
      {!pets && !error && <p className="text-ink/60">Cargando fichas…</p>}
      {pets && !dogs.length && <p className="text-ink/70">No encontramos esa ficha.</p>}
      {dogs.length > 0 && (
        <div>
          <h1 className="break-words font-display text-3xl font-extrabold leading-tight">{dogs[0].owner_name || dogs[0].name}</h1>
          <p className="flex flex-wrap gap-x-3 text-ink/70">
            <span>{dogs.length === 1 ? '1 perrito' : `${dogs.length} perritos`}</span>
            {phones.map((n) => <a key={n} className="underline" href={waLink(n)} target="_blank" rel="noopener noreferrer">{n}</a>)}
          </p>
        </div>
      )}
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
        {dogs.map((p) => {
          const src = photoUrl(p), details = [p.breed, p.size].filter(Boolean).join(' · ');
          return (
            <li key={p.id}>
              <Link href={`/fichas/${p.id}`} onPointerDown={() => preload(petUrl(p.id))} className="block h-full overflow-hidden rounded-2xl bg-white shadow-sm transition hover:shadow-md">
                <span className="grid aspect-square place-items-center bg-rose-soft">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {src ? <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Icon name="paw" className="h-1/2 w-1/2 text-rose/70" />}
                </span>
                <span className="block px-3 py-2.5">
                  <span className="block truncate font-display text-lg font-semibold leading-tight">{p.name}</span>
                  {details && <span className="block truncate text-sm text-ink/70">{details}</span>}
                  <span className={`mt-1 block text-[13px] leading-snug ${p.next_appt ? 'font-semibold text-rose-dark' : 'text-ink/70'}`}>{lastSeen(p)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
