-- Pasa todo lo de la app (lo que guardaste como clienta) de la cuenta de coach a tu cuenta nueva,
-- y lo borra de la cuenta de coach, para que no quede repetido. La cuenta de coach sigue igual para el Centro ZIL.
-- Antes: crea tu cuenta nueva desde "Nueva clienta" y cierra sesión en la app con la cuenta de coach.
-- Cambia solo la línea 7 (deja las comillitas) y toca Run.
do $$
declare
  correo_nuevo text := 'ESCRIBE_AQUI_TU_CORREO_NUEVO';
  coach uuid;
  nueva uuid;
begin
  if correo_nuevo like 'ESCRIBE%' then raise exception 'Primero escribe en la línea 7 el correo de tu cuenta nueva.'; end if;
  if (select count(*) from public.coaches) <> 1 then raise exception 'No encontré una sola cuenta de coach; no cambié nada.'; end if;
  select user_id into coach from public.coaches limit 1;
  select id into nueva from auth.users where lower(email) = lower(trim(correo_nuevo));
  if nueva is null then raise exception 'No encontré una cuenta con %. Créala primero desde Nueva clienta.', correo_nuevo; end if;
  if nueva = coach then raise exception 'Ese correo es el de la cuenta de coach; escribe el de tu cuenta nueva.'; end if;
  if not exists (select 1 from public.estados where user_id = coach) then raise exception 'La cuenta de coach no tiene nada guardado en la app; no cambié nada.'; end if;
  insert into public.estados (user_id, datos, actualizado)
    select nueva, datos, now() from public.estados where user_id = coach
  on conflict (user_id) do update set datos = excluded.datos, actualizado = now();
  delete from public.estados where user_id = coach;
end $$;

-- Para confirmar: la primera fila debe decir "sí", la segunda "no".
select 'cuenta nueva tiene tus datos' as que, case when exists (select 1 from public.estados e join auth.users u on u.id = e.user_id where lower(u.email) <> lower((select u2.email from auth.users u2 join public.coaches c on c.user_id = u2.id)) and e.actualizado > now() - interval '5 minutes') then 'sí' else 'no' end as resultado
union all
select 'cuenta de coach todavía tiene datos', case when exists (select 1 from public.estados e join public.coaches c on c.user_id = e.user_id) then 'sí' else 'no' end;
