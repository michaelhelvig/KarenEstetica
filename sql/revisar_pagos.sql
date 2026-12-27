-- Sólo consulta, no modifica nada. Ejecutar después de publicar la versión sin reservas online.
-- Muestra lo que quedó abierto de Mercado Pago:
--   "Devolver seña"        -> se cobró y el horario ya no estaba: hay que devolverla.
--   "Verificar en MP"      -> empezó a pagar en los últimos 7 días y el pago no figura. Buscarlo en Mercado Pago.
select case when status = 'refund_pending' then 'Devolver seña' else 'Verificar en MP' end as que_hacer,
       pet_name as perrito, owner_name as dueno, phone as celular, appt_date as fecha, appt_time as hora,
       deposit_amount as sena, mp_payment_id as pago_mp, created_at as creado
from public.appointments
where status = 'refund_pending'
   or (status in ('pending', 'expired') and mp_preference_id is not null and mp_payment_id is null
       and created_at > now() - interval '7 days')
order by que_hacer, created_at desc;
