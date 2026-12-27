-- Vincula cada turno con la ficha de la mascota. Ejecutar en Supabase > SQL Editor ANTES de publicar el código.
-- No modifica los turnos cargados. Se puede volver a ejecutar.
alter table public.appointments add column if not exists pet_id uuid references public.pets (id) on delete set null;
create index if not exists appointments_pet_idx on public.appointments (pet_id);
