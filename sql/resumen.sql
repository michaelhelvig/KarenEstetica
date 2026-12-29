-- =====================================================================
-- Karen Estética Canina - Horarios nuevos, comportamiento, foto en las visitas y Resumen
-- Ejecutar completo en: Supabase > SQL Editor, DESPUÉS de schema.sql y fichas.sql.
-- Se puede volver a ejecutar: no pisa los horarios nuevos ni borra datos.
-- =====================================================================
begin;

-- ---------- 1) Horarios ----------
-- Ahora cada fila de "schedule" es UN turno (inicio y fin), no un rango. Martes a sábado; domingo y lunes sin filas = no se trabaja.
do $$
begin
  if not exists (select 1 from public.schedule)
     or exists (select 1 from public.schedule where end_time - start_time > interval '1 hour') then -- formato viejo, por rangos
    delete from public.schedule;
    insert into public.schedule (weekday, start_time, end_time)
    select d, h.ini, h.fin
    from generate_series(2, 6) d,
         (values ('09:00'::time,'09:30'::time), ('09:30','10:00'), ('10:00','11:00'), ('11:00','12:00'), ('12:00','13:00'),
                 ('13:00','14:00'), ('14:00','15:00'), ('15:00','16:00'), ('16:00','17:00')) h(ini, fin);
  end if;
end $$;

-- ---------- 2) Comportamiento: +++, ++-, ++--, --+, --- ----------
alter table public.pets drop constraint if exists pets_behavior_check;
update public.pets set behavior = '++-' where behavior in ('++', '+', '-++');
update public.pets set behavior = '--+' where behavior in ('-', '--', '+--');
alter table public.pets add constraint pets_behavior_check check (behavior in ('+++', '++-', '++--', '--+', '---'));

-- ---------- 3) Foto de cada visita ----------
alter table public.pet_visits add column if not exists photo_path text; -- archivo dentro del bucket "pet-photos"

-- ---------- 4) Resumen: lo que facturó cada una por día ----------
create table if not exists public.workers (
  id         smallint primary key,
  name       text not null,
  sort_order int not null default 0,
  active     boolean not null default true -- en false deja de aparecer para cargar, pero sus montos viejos se conservan
);
insert into public.workers (id, name, sort_order) values (1, 'Karen', 1), (2, 'Nayla', 2), (3, 'Micaela', 3)
on conflict (id) do nothing;

create table if not exists public.daily_income (
  day       date not null,
  worker_id smallint not null references public.workers (id),
  amount    numeric(12,2) not null check (amount >= 0),
  primary key (day, worker_id)
);

-- Sin políticas => nadie accede desde el navegador, sólo el backend (service_role).
alter table public.workers      enable row level security;
alter table public.daily_income enable row level security;
revoke all on public.workers, public.daily_income from anon, authenticated;
grant all on public.workers, public.daily_income to service_role;

commit;
