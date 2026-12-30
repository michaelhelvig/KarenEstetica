-- =====================================================================
-- Karen Estética Canina - Peso del perrito en las fichas, para saber qué pipeta venderle
-- Ejecutar completo en: Supabase > SQL Editor, DESPUÉS de los demás y ANTES de publicar el código.
-- Se puede volver a ejecutar: no borra ni modifica datos. Las fichas que ya existen quedan sin peso cargado.
-- =====================================================================
alter table public.pets add column if not exists weight numeric(5,2) check (weight > 0 and weight <= 150); -- en kilos
