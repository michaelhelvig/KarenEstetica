-- =====================================================================
-- Karen Estética Canina - Comportamiento con cinco opciones: +++, ++-, ++--, --+, ---
-- Ejecutar completo en: Supabase > SQL Editor, DESPUÉS de los demás y justo ANTES de publicar el código.
-- Las fichas ya cargadas conservan su significado: "-++" (bueno) pasa a "++-" y "+--" (difícil) a "--+". Se puede volver a ejecutar.
-- =====================================================================
begin;

alter table public.pets drop constraint if exists pets_behavior_check;
update public.pets set behavior = '++-' where behavior = '-++';
update public.pets set behavior = '--+' where behavior = '+--';
alter table public.pets add constraint pets_behavior_check check (behavior in ('+++', '++-', '++--', '--+', '---'));

commit;
