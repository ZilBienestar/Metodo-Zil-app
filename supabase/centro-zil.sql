-- Método ZIL · Centro ZIL (panel de la coach)
-- Cómo usarlo: en Supabase abre "SQL Editor", pega todo este texto y toca "Run".
-- Antes tiene que estar corrido panel-coach.sql (el que dice que tú eres la coach).
-- Se puede correr más de una vez sin problema.

-- 1) Herramientas cerradas con candado, una por una (Hoy, Metas, Ejercicio, Finanzas...).
--    Es una lista con las que están cerradas. Vacía = todo abierto.
alter table public.clientas add column if not exists cerradas jsonb not null default '[]'::jsonb;

-- 2) El Método ZIL de 8 semanas: el día que empezó (vacío = no ha empezado)
--    y cuántas semanas lo frenaste o adelantaste (por ejemplo -1 = frenado una semana).
alter table public.clientas add column if not exists metodo_inicio date;
alter table public.clientas add column if not exists metodo_ajuste int not null default 0;

-- 3) Lo que tú abres o cierras a mano por encima del plan de 8 semanas
--    (por ejemplo, Ejercicio desde la semana 1, o Finanzas cuando ella lo pida).
alter table public.clientas add column if not exists abiertas_a_mano jsonb not null default '[]'::jsonb;
alter table public.clientas add column if not exists cerradas_a_mano jsonb not null default '[]'::jsonb;

-- Para revisar: deben salir las columnas nuevas
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'clientas'
   and column_name in ('cerradas', 'metodo_inicio', 'metodo_ajuste', 'abiertas_a_mano', 'cerradas_a_mano');
