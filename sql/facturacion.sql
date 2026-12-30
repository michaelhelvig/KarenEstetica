-- =====================================================================
-- Karen Estética Canina - Productos, traslado y quién bañó en cada visita; el Resumen se suma solo
-- Ejecutar completo en: Supabase > SQL Editor, DESPUÉS de los demás y ANTES de publicar el código.
-- Se puede volver a ejecutar: no borra visitas ni montos.
-- =====================================================================
begin;

-- ---------- 1) Visitas: "amount" sigue siendo el precio del servicio ----------
alter table public.pet_visits add column if not exists products  numeric(10,2) not null default 0 check (products >= 0);
alter table public.pet_visits add column if not exists transport numeric(10,2) not null default 0 check (transport >= 0);
alter table public.pet_visits add column if not exists worker_id smallint references public.workers (id); -- quién lo bañó

-- counted: si suma en el Resumen. Las visitas que ya existían quedan en false: esa plata ya se cargó a mano. Las nuevas nacen en true.
alter table public.pet_visits add column if not exists counted boolean not null default false;
alter table public.pet_visits alter column counted set default true;

-- Al borrar una ficha, lo que se facturó tiene que seguir en el Resumen: la visita queda sin ficha en vez de borrarse.
alter table public.pet_visits alter column pet_id drop not null;
alter table public.pet_visits drop constraint if exists pet_visits_pet_id_fkey;
alter table public.pet_visits add constraint pet_visits_pet_id_fkey foreign key (pet_id) references public.pets (id) on delete set null;
create index if not exists pet_visits_date_idx on public.pet_visits (visit_date);

-- ---------- 2) Resumen: lo que suman las visitas, por día y por persona ----------
create or replace view public.visit_income with (security_invoker = true) as
  select visit_date as day, worker_id, sum(amount) as amount, sum(products) as products, sum(transport) as transport
  from public.pet_visits
  where counted and worker_id is not null
  group by visit_date, worker_id;

-- daily_income pasa a ser lo cargado a mano, que se suma a las visitas. Puede ser negativo, si se corrige para abajo.
alter table public.daily_income drop constraint if exists daily_income_amount_check;

-- Lo mismo para productos y traslados, que no son de ninguna en particular.
create table if not exists public.daily_extras (
  day       date primary key,
  products  numeric(12,2) not null default 0,
  transport numeric(12,2) not null default 0
);

-- Sin políticas => nadie accede desde el navegador, sólo el backend (service_role).
alter table public.daily_extras enable row level security;
revoke all on public.daily_extras, public.visit_income from anon, authenticated;
grant all on public.daily_extras to service_role;
grant select on public.visit_income to service_role;

commit;
