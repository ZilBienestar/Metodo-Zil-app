-- Pone una contraseña nueva a la cuenta de coach (la del Centro ZIL).
-- 1) Cambia ESCRIBE_AQUI_TU_CLAVE_NUEVA por tu contraseña nueva (mínimo 8 letras o números). No la compartas con nadie.
-- 2) Toca Run. Abajo debe salir tu correo de coach.
create extension if not exists pgcrypto with schema extensions;
set search_path = public, extensions;
do $$
declare
  clave text := 'ESCRIBE_AQUI_TU_CLAVE_NUEVA';
  uid uuid;
begin
  if clave = 'ESCRIBE_AQUI_TU_CLAVE_NUEVA' or length(clave) < 8 then
    raise exception 'Primero escribe tu contraseña nueva (mínimo 8) entre las comillas.';
  end if;
  if (select count(*) from public.coaches) <> 1 then raise exception 'No encontré una sola cuenta de coach; no cambié nada.'; end if;
  select user_id into uid from public.coaches limit 1;
  update auth.users set encrypted_password = crypt(clave, gen_salt('bf')), updated_at = now() where id = uid;
end $$;

select u.email as coach from public.coaches c join auth.users u on u.id = c.user_id;
