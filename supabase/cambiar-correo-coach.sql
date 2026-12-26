-- Cambia el correo con el que la coach entra (Centro ZIL y su app) a metodozil.coach@gmail.com.
-- Sigue siendo la misma cuenta: misma contraseña, misma información, sigue siendo coach.
-- Pégalo en Supabase > SQL Editor y toca Run.
do $$
declare
  nuevo text := 'metodozil.coach@gmail.com';
  uid uuid;
  n int;
begin
  select count(*) into n from public.coaches;
  if n <> 1 then raise exception 'Hay % cuentas de coach; no cambié nada.', n; end if;
  select user_id into uid from public.coaches limit 1;
  if exists (select 1 from auth.users where lower(email) = lower(nuevo) and id <> uid) then
    raise exception 'Ya existe otra cuenta con %; no cambié nada.', nuevo;
  end if;
  update auth.users
     set email = nuevo, email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now()
   where id = uid;
  update auth.identities
     set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(nuevo)), updated_at = now()
   where user_id = uid and provider = 'email';
end $$;

-- Para confirmar: debe salir metodozil.coach@gmail.com
select u.email as coach from public.coaches c join auth.users u on u.id = c.user_id;
