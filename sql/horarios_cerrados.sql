-- =====================================================================
-- Karen Estética Canina - Cerrar horarios sueltos de un día (por ejemplo, un jueves que se trabaja hasta las 12)
-- Ejecutar completo en: Supabase > SQL Editor, DESPUÉS de los demás y ANTES de publicar el código.
-- Se puede volver a ejecutar: no borra ni modifica datos. Los días enteros se siguen cerrando en blocked_days.
-- =====================================================================
begin;

create table if not exists public.blocked_slots (
  day       date not null,
  slot_time time not null, -- hora de inicio del turno, como en "schedule"
  primary key (day, slot_time)
);

-- Sin políticas => nadie accede desde el navegador, sólo el backend (service_role).
alter table public.blocked_slots enable row level security;
revoke all on public.blocked_slots from anon, authenticated;
grant all on public.blocked_slots to service_role;

commit;
