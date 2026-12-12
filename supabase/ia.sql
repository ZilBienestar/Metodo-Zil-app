-- Método ZIL · límite del asistente de voz (IA)
-- Cómo usarlo: en Supabase abre "SQL Editor", pega todo este texto y toca "Run".
-- Se puede correr más de una vez sin problema.
-- Cada clienta puede usar el asistente cierta cantidad de veces al día (lo decide la app, 20 por ahora).
-- La coach (tabla coaches) no tiene límite.

create table if not exists public.ia_uso (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  creado timestamptz not null default now()
);
alter table public.ia_uso enable row level security;
-- Sin políticas: nadie lo lee ni lo cambia directo; solo la función de abajo.

create or replace function public.ia_turno(limite int default 20) returns json
  language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  n int;
  es_c boolean := false;
  desde timestamptz := (date_trunc('day', now() at time zone 'America/New_York')) at time zone 'America/New_York';
begin
  if uid is null then raise exception 'sin sesión'; end if;
  begin
    select exists (select 1 from public.coaches where user_id = uid) into es_c;
  exception when undefined_table then es_c := false;
  end;
  select count(*) into n from public.ia_uso where user_id = uid and creado >= desde;
  if not es_c and n >= limite then
    return json_build_object('ok', false, 'usados', n, 'limite', limite, 'coach', false);
  end if;
  insert into public.ia_uso (user_id) values (uid);
  return json_build_object('ok', true, 'usados', n + 1, 'limite', limite, 'coach', es_c);
end $$;
revoke all on function public.ia_turno(int) from public;
grant execute on function public.ia_turno(int) to authenticated;
