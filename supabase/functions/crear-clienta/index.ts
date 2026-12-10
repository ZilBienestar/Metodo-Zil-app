// Método ZIL · crea la cuenta de una clienta desde el panel de coach.
// Solo funciona si quien lo pide está en la tabla "coaches".
// Crea su usuario con una contraseña temporal y la agrega a "clientas".
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function claveTemporal() {
  // Fácil de dictar: sin letras que se confunden (0/O, 1/l).
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const b = new Uint8Array(10); crypto.getRandomValues(b);
  let s = ''; for (const x of b) s += abc[x % abc.length];
  return 'Zil-' + s.slice(0, 5) + '-' + s.slice(5);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Solo POST' }, 405);

  let key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!key) { try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); key = k.default || Object.values(k)[0] as string || ''; } catch (_e) { key = ''; } }
  const db = createClient(Deno.env.get('SUPABASE_URL')!, key, { auth: { persistSession: false } });

  // ¿Quién lo pide? Tiene que ser la coach.
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: me, error: meErr } = await db.auth.getUser(token);
  if (meErr || !me?.user) return json({ error: 'Tu sesión terminó. Entra otra vez.' }, 401);
  const { data: coach } = await db.from('coaches').select('user_id').eq('user_id', me.user.id).maybeSingle();
  if (!coach) return json({ error: 'Solo la coach puede crear cuentas.' }, 403);

  let body: { nombre?: string; correo?: string; programa?: string } = {};
  try { body = await req.json(); } catch (_e) { body = {}; }
  const nombre = (body.nombre || '').trim();
  const correo = (body.correo || '').trim().toLowerCase();
  const programa = body.programa === '8s' ? '8s' : '21';
  if (!nombre) return json({ error: 'Escribe el nombre de tu clienta.' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return json({ error: 'Revisa el correo: parece que le falta algo.' }, 400);

  // Crear su usuario. Si ese correo ya tenía cuenta, solo se agrega al panel.
  const clave = claveTemporal();
  let userId = '';
  let nueva = true;
  const { data: creado, error: cErr } = await db.auth.admin.createUser({
    email: correo, password: clave, email_confirm: true, user_metadata: { nombre }
  });
  if (creado?.user) userId = creado.user.id;
  else {
    nueva = false;
    for (let page = 1; page <= 20 && !userId; page++) {
      const { data: l } = await db.auth.admin.listUsers({ page, perPage: 200 });
      const u = (l?.users || []).find((x) => (x.email || '').toLowerCase() === correo);
      if (u) userId = u.id;
      if (!l || (l.users || []).length < 200) break;
    }
    if (!userId) return json({ error: 'No se pudo crear la cuenta: ' + (cErr?.message || 'error desconocido') }, 400);
  }

  const { error: iErr } = await db.from('clientas').upsert({ user_id: userId, nombre, correo, programa }, { onConflict: 'user_id' });
  if (iErr) return json({ error: 'La cuenta se creó, pero no se pudo agregar al panel: ' + iErr.message }, 500);

  return json({ ok: true, user_id: userId, nueva, clave: nueva ? clave : null });
});
