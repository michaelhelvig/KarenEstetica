-- =====================================================================
-- Karen Estética Canina - Números extra en las fichas, con el nombre de quién es cada uno
-- Ejecutar completo en: Supabase > SQL Editor, DESPUÉS de los demás y ANTES de publicar el código.
-- Se puede volver a ejecutar: no borra ni modifica datos. El celular principal sigue en pets.phone.
-- =====================================================================
alter table public.pets add column if not exists extra_phones jsonb not null default '[]' -- [{"phone": "1122333545", "name": "Mamá"}]
  check (jsonb_typeof(extra_phones) = 'array');
