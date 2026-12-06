-- Método ZIL · tablas para los avisos (notificaciones con la app cerrada)
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  sub jsonb not null,
  tz text,
  actualizado timestamptz default now()
);
alter table public.push_subs enable row level security;
drop policy if exists "mis avisos" on public.push_subs;
create policy "mis avisos" on public.push_subs for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.push_enviados (
  clave text primary key,
  creado timestamptz default now()
);
alter table public.push_enviados enable row level security;

create table if not exists public.push_llaves (
  id int primary key,
  pub text not null,
  priv text not null
);
alter table public.push_llaves enable row level security;

-- Revisar las alertas cada minuto
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('enviar-alertas') where exists (select 1 from cron.job where jobname = 'enviar-alertas');
select cron.schedule('enviar-alertas', '* * * * *', $$
  select net.http_post(
    url := 'https://hgsctrcjitladfisqlbj.supabase.co/functions/v1/enviar-alertas',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := '{}'::jsonb
  );
$$);
