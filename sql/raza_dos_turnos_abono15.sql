-- =====================================================================
-- Karen Estética Canina - Raza en las fichas, dos turnos por horario y abono el 15
-- Ejecutar completo en: Supabase > SQL Editor, DESPUÉS de los demás y ANTES de publicar el código.
-- Se puede volver a ejecutar: no borra ni modifica turnos ni fichas.
-- =====================================================================
begin;

-- ---------- 1) Raza (opcional) ----------
alter table public.pets add column if not exists breed text;

-- ---------- 2) Hasta dos turnos en el mismo horario ----------
-- seat: 1 = primer turno de ese horario, 2 = segundo. La base no deja guardar un tercero, ni aunque se agende desde dos dispositivos a la vez.
alter table public.appointments add column if not exists seat smallint not null default 1 check (seat in (1, 2));
create unique index if not exists appointments_seat_unique
  on public.appointments (appt_date, appt_time, seat) where status in ('pending','confirmed');
drop index if exists public.appointments_slot_unique; -- el de antes: un solo turno por horario

-- ---------- 3) Abono: vence el 15 de cada mes, desde enero de 2027 ----------
alter table public.subscription alter column first_due set default '2027-01-15';
update public.subscription set first_due = '2027-01-15' where id = 1 and first_due < '2027-01-15';

commit;
