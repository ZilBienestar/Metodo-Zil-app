-- Método ZIL · tablas del panel de coach
-- Cómo usarlo: en Supabase abre "SQL Editor", pega todo este texto,
-- cambia TU_CORREO_AQUI (abajo del todo) por el correo con el que entras a la app, y toca "Run".
-- Se puede correr más de una vez sin problema.

-- 1) Quién es coach
create table if not exists public.coaches (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.coaches enable row level security;
drop policy if exists "me veo como coach" on public.coaches;
create policy "me veo como coach" on public.coaches for select to authenticated
  using (user_id = auth.uid());

create or replace function public.es_coach() returns boolean
  language sql stable security definer set search_path = public
  as $$ select exists (select 1 from public.coaches where user_id = auth.uid()) $$;
grant execute on function public.es_coach() to authenticated;

-- 2) Las clientas: su programa, cuándo empezó y qué pilares tienen candado
--    (orden = Mi 2027). Un 1 en candados = cerrado con candado.
create table if not exists public.clientas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  correo text,
  programa text not null default '21' check (programa in ('21', '8s')),
  inicio date not null default current_date,
  candados jsonb not null default '{"habitos":1,"metas":1,"emociones":1,"conciencia":1}'::jsonb,
  creado timestamptz default now()
);
alter table public.clientas enable row level security;
drop policy if exists "coach maneja clientas" on public.clientas;
create policy "coach maneja clientas" on public.clientas for all to authenticated
  using (public.es_coach()) with check (public.es_coach());
drop policy if exists "clienta ve lo suyo" on public.clientas;
create policy "clienta ve lo suyo" on public.clientas for select to authenticated
  using (user_id = auth.uid());

-- 3) Las tareas que la coach asigna. Estado: 0 pendiente, 1 hecha (por revisar), 2 revisada.
--    La clienta solo puede marcarla como hecha; no puede cambiar el texto.
create table if not exists public.tareas (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  texto text not null,
  estado int not null default 0 check (estado between 0 and 2),
  creado timestamptz default now(),
  hecha timestamptz
);
alter table public.tareas enable row level security;
drop policy if exists "coach maneja tareas" on public.tareas;
create policy "coach maneja tareas" on public.tareas for all to authenticated
  using (public.es_coach()) with check (public.es_coach());
drop policy if exists "clienta ve sus tareas" on public.tareas;
create policy "clienta ve sus tareas" on public.tareas for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "clienta marca sus tareas" on public.tareas;
create policy "clienta marca sus tareas" on public.tareas for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and estado <= 1);
revoke update on public.tareas from authenticated;
grant update (estado, hecha) on public.tareas to authenticated;

-- 4) La coach puede ver (no cambiar) el progreso que cada clienta guarda en su app
drop policy if exists "coach ve el progreso" on public.estados;
create policy "coach ve el progreso" on public.estados for select to authenticated
  using (public.es_coach());

-- 5) Tú eres la coach: cambia TU_CORREO_AQUI por tu correo (déjalo entre las comillas)
insert into public.coaches (user_id)
  select id from auth.users where lower(email) = lower('TU_CORREO_AQUI')
  on conflict do nothing;

-- Para revisar: debe salir tu correo
select u.email as coach from public.coaches c join auth.users u on u.id = c.user_id;
