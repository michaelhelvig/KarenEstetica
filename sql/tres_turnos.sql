-- =====================================================================
-- Karen Estética Canina - Hasta tres turnos en el mismo horario
-- Ejecutar completo en: Supabase > SQL Editor, DESPUÉS de los demás y ANTES de publicar el código.
-- Se puede volver a ejecutar: no borra ni modifica turnos.
-- =====================================================================
begin;

-- seat: lugar del turno dentro de su horario (1, 2 o 3). La base no deja guardar un cuarto, ni aunque se agende desde varios dispositivos a la vez.
alter table public.appointments drop constraint if exists appointments_seat_check;
alter table public.appointments add constraint appointments_seat_check check (seat between 1 and 3);

commit;
