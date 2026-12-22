'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, btnPrimary, input } from '@/lib/adminUi';
import { photoUrl, type PetSummary } from '@/lib/pets';

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); // "Simón" = "simon"

export default function Fichas() {
  const [pets, setPets] = useState<PetSummary[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    api<{ pets: PetSummary[] }>('/api/admin/pets').then((r) => (r.data ? setPets(r.data.pets) : setError(r.error)));
  }, []);

  const shown = pets?.filter((p) => norm(`${p.name} ${p.owner_name ?? ''}`).includes(norm(q.trim())));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold">Fichas</h1>
        <Link href="/admin/fichas/nueva" className={btnPrimary}>+ Nueva mascota</Link>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
      {!pets && !error && <p className="text-ink/60">Cargando fichas…</p>}
      {pets?.length === 0 && <p className="text-ink/70">Todavía no hay fichas. Creá la primera con “Nueva mascota”.</p>}

      {!!pets?.length && (
        <input type="search" aria-label="Buscar ficha" placeholder="Buscar por perrito o dueño" value={q} onChange={(e) => setQ(e.target.value)} className={`${input} w-full sm:max-w-sm`} />
      )}
      {!!pets?.length && shown?.length === 0 && <p className="text-ink/70">No hay fichas que coincidan con “{q}”.</p>}

      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
        {shown?.map((p) => {
          const src = photoUrl(p);
          return (
            <li key={p.id}>
              <Link href={`/admin/fichas/${p.id}`} className="block overflow-hidden rounded-2xl bg-white shadow-sm transition hover:shadow-md">
                <span className="grid aspect-square place-items-center bg-rose-soft text-6xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {src ? <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span aria-hidden>🐶</span>}
                </span>
                <span className="block px-3 py-2.5">
                  <span className="block truncate font-display text-lg font-semibold leading-tight">{p.name}</span>
                  {p.owner_name && <span className="block truncate text-sm text-ink/70">{p.owner_name}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
