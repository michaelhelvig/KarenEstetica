-- =====================================================================
-- Karen Estética Canina - Horarios del sábado: 10:00, 10:30, 11:00, 12:00 y 13:00
-- Ejecutar completo en: Supabase > SQL Editor, DESPUÉS de los demás. Los otros días no cambian.
-- Se puede volver a ejecutar, pero deja el sábado siempre con estos horarios: pisa lo que se haya editado a mano.
-- =====================================================================
begin;

delete from public.schedule where weekday = 6;
insert into public.schedule (weekday, start_time, end_time) values
  (6, '10:00', '10:30'),
  (6, '10:30', '11:00'),
  (6, '11:00', '12:00'),
  (6, '12:00', '13:00'),
  (6, '13:00', '14:00');

commit;
