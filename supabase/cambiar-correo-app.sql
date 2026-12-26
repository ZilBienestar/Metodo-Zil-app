-- Cambia el correo de una cuenta de la app (no la de coach).
-- Sigue siendo la misma cuenta: misma contraseña y toda su información.
-- Cambia solo las líneas 6 y 7 (deja las comillitas), y toca Run.
do $$
declare
  actual text := 'CORREO_ACTUAL_AQUI';
  nuevo  text := 'CORREO_NUEVO_AQUI';
  uid uuid;
begin
  if actual like 'CORREO_%' or nuevo like 'CORREO_%' then
    raise exception 'Primero escribe el correo actual (línea 6) y el correo nuevo (línea 7).';
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(actual));
  if uid is null then raise exception 'No encontré una cuenta con %; no cambié nada.', actual; end if;
  if exists (select 1 from public.coaches where user_id = uid) then
    raise exception 'Esa es la cuenta de coach; no la cambié.';
  end if;
  if exists (select 1 from auth.users where lower(email) = lower(trim(nuevo)) and id <> uid) then
    raise exception 'Ya existe otra cuenta con %; no cambié nada.', nuevo;
  end if;
  update auth.users
     set email = lower(trim(nuevo)), email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now()
   where id = uid;
  update auth.identities
     set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(lower(trim(nuevo)))), updated_at = now()
   where user_id = uid and provider = 'email';
end $$;

-- Para confirmar: debe salir tu correo nuevo.
select email, created_at from auth.users order by updated_at desc limit 1;
