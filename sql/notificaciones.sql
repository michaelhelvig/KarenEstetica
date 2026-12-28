-- =====================================================================
-- Karen Estética Canina - Notificaciones y dispositivos reconocidos
-- Ejecutar completo en: Supabase > SQL Editor, DESPUÉS de los demás. Se puede volver a ejecutar: no borra datos.
-- =====================================================================
begin;

-- Dispositivos que activaron las notificaciones
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  email      text not null,            -- cuenta con la que se activaron
  endpoint   text not null unique,     -- dirección del dispositivo, la da el navegador
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_email_idx on public.push_subscriptions (email);

-- Dispositivos desde los que ya entró cada cuenta. Entrar desde uno que no está acá manda una notificación.
create table if not exists public.known_devices (
  device_hash text not null,           -- SHA-256 del código guardado en una cookie del dispositivo
  email       text not null,
  user_agent  text,
  created_at  timestamptz not null default now(),
  primary key (device_hash, email)
);

-- Sin políticas => nadie accede desde el navegador, sólo el backend (service_role).
alter table public.push_subscriptions enable row level security;
alter table public.known_devices      enable row level security;
revoke all on public.push_subscriptions, public.known_devices from anon, authenticated;
grant all on public.push_subscriptions, public.known_devices to service_role;

commit;
