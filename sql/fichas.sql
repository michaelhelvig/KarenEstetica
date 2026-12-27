-- =====================================================================
-- Karen Estética Canina - Fichas de los perritos
-- Ejecutar completo en: Supabase > SQL Editor. Es idempotente y no toca los turnos existentes.
-- =====================================================================

create table if not exists public.pets (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  owner_name   text,
  phone        text,
  address      text,
  transfer_fee numeric(10,2) check (transfer_fee >= 0),              -- valor del traslado en ARS
  size         text,                                                 -- opciones en src/lib/pets.ts
  behavior     text check (behavior in ('+++','++','+','-','--','---')),
  photo_path   text,                                                 -- archivo dentro del bucket "pet-photos"
  created_at   timestamptz not null default now()
);

-- Cada vez que el perrito vino a la peluquería y lo que se cobró
create table if not exists public.pet_visits (
  id         uuid primary key default gen_random_uuid(),
  pet_id     uuid not null references public.pets (id) on delete cascade,
  visit_date date not null,
  amount     numeric(10,2) not null check (amount >= 0),
  created_at timestamptz not null default now()
);
-- Qué se le hizo, herramientas usadas, etc. (se agrega también si la tabla ya existía)
alter table public.pet_visits add column if not exists service text;
create index if not exists pet_visits_pet_idx on public.pet_visits (pet_id, visit_date desc);

-- Son datos personales: sin políticas => nadie accede desde el navegador, sólo el backend (service_role).
alter table public.pets       enable row level security;
alter table public.pet_visits enable row level security;
revoke all on public.pets, public.pet_visits from anon, authenticated;
grant all on public.pets, public.pet_visits to service_role;

-- Bucket privado para las fotos (el panel las sirve sólo con la sesión iniciada)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pet-photos', 'pet-photos', false, 3145728, array['image/jpeg'])
on conflict (id) do nothing;
