-- =====================================================================
-- Karen Estética Canina - Abono mensual del sistema (Galiopay)
-- Ejecutar completo en: Supabase > SQL Editor, DESPUÉS de los demás. Se puede volver a ejecutar: no pisa la configuración ni los pagos.
-- Queda APAGADO: no avisa ni bloquea hasta poner subscription.active en true.
-- =====================================================================
begin;

-- Configuración (una sola fila, id = 1). Se edita desde el Table Editor, sin volver a publicar.
create table if not exists public.subscription (
  id         int primary key default 1 check (id = 1),
  active     boolean not null default false,                       -- false = no avisa, no cobra y no bloquea
  first_due  date not null default '2027-01-05'                    -- primer vencimiento; después, el mismo día de cada mes
             check (extract(day from first_due) <= 28),
  amount     int not null default 20000 check (amount >= 100),     -- abono, en pesos
  fee        int not null default 968   check (fee >= 0),          -- comisiones que se suman al abono
  grace_days int not null default 3     check (grace_days between 0 and 25) -- días después del vencimiento antes de bloquear
);
insert into public.subscription (id) values (1) on conflict (id) do nothing;

-- Un registro por mes. Está pago sólo si tiene paid_at.
create table if not exists public.subscription_payments (
  period     text primary key check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'), -- mes que se paga, "2027-01"
  total      int,          -- lo que se le pidió a Galiopay (abono + comisiones)
  link_id    text,
  link_proof text,
  link_url   text,
  payment_id text unique,  -- pago de Galiopay; vacío si se marcó a mano
  paid_at    timestamptz
);

-- Sin políticas => nadie accede desde el navegador, sólo el backend (service_role).
alter table public.subscription          enable row level security;
alter table public.subscription_payments enable row level security;
revoke all on public.subscription, public.subscription_payments from anon, authenticated;
grant all on public.subscription, public.subscription_payments to service_role;

commit;
