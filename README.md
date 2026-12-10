# Método ZIL · app de prueba

Versión de prueba personal de la app del Método ZIL.

- `public/` es la app que se publica (Vercel la sirve tal cual).
- `tools/diseno-opcion8.dc.html` es el diseño de donde sale la app.
- `tools/build.py` convierte el diseño en `public/index.html`.

Lo que marcas se guarda en el navegador de tu celular. En Ajustes está
"Empezar de cero" para borrar tus datos de prueba.

## Panel de coach

- `public/coach.html` es el panel de la coach: metodo-zil-app.vercel.app/coach.html
- `supabase/panel-coach.sql` crea las tablas `coaches`, `clientas` y `tareas` (correr una vez en el SQL Editor).
- `supabase/functions/crear-clienta` crea la cuenta de una clienta con una contraseña temporal.
- Los candados que pone la coach se leen en la app (tabla `clientas`, columna `candados`).
