// Método ZIL · cada minuto revisa las alertas del calendario de cada usuaria
// y manda el aviso a su celular o computadora, aunque la app esté cerrada.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const AL_TXT: Record<number, string> = { 0: 'Ahora', 5: 'En 5 minutos', 30: 'En 30 minutos', 60: 'En 1 hora', 120: 'En 2 horas', 1440: 'Mañana', 2880: 'En 2 días', 10080: 'En 1 semana' };

type Ev = { id: string; h: number; m?: number; t: string; al?: number; rep?: string };

function wall(now: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(now)) if (x.type !== 'literal') p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
function occurs(e: Ev, ok: string, d: Date) {
  const [y, m, dd] = ok.split('-').map(Number); const o = Date.UTC(y, m - 1, dd);
  const t = d.getTime(); if (t < o) return false; if (t === o) return true;
  const od = new Date(o); const r = e.rep || 'no';
  if (r === 'hora' || r === 'dia') return true;
  if (r === 'semana') return d.getUTCDay() === od.getUTCDay();
  if (r === 'mes') return d.getUTCDate() === od.getUTCDate();
  if (r === 'ano') return d.getUTCDate() === od.getUTCDate() && d.getUTCMonth() === od.getUTCMonth();
  return false;
}
function hora(h: number, m: number) { const ap = h < 12 ? 'a. m.' : 'p. m.'; const hh = h % 12 === 0 ? 12 : h % 12; return hh + ':' + String(m).padStart(2, '0') + ' ' + ap; }

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return new Response('no', { status: 401 });
  webpush.setVapidDetails('mailto:zilbienestar@gmail.com', Deno.env.get('VAPID_PUBLIC')!, Deno.env.get('VAPID_PRIVATE')!);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: subs } = await db.from('push_subs').select('endpoint,user_id,sub,tz');
  if (!subs || !subs.length) return Response.json({ ok: true, enviados: 0 });
  const users = [...new Set(subs.map((s) => s.user_id))];
  const { data: est } = await db.from('estados').select('user_id,datos').in('user_id', users);
  const now = new Date(); let enviados = 0;
  for (const row of est || []) {
    const mine = subs.filter((s) => s.user_id === row.user_id); if (!mine.length) continue;
    const tz = mine[0].tz || 'America/New_York';
    const nowW = wall(now, tz);                       // la hora de su reloj, como si fuera UTC
    const EV: Record<string, Ev[]> = (row.datos && row.datos.ev) || {};
    const t0 = new Date(Math.floor(nowW / 86400000) * 86400000);
    const due: { key: string; title: string; body: string }[] = [];
    for (const ok of Object.keys(EV)) for (const e of EV[ok] || []) {
      if (typeof e.al !== 'number' || e.al < 0) continue;
      for (let i = 0; i <= 8; i++) {
        const d = new Date(t0.getTime() + i * 86400000); if (!occurs(e, ok, d)) continue;
        const isStart = d.toISOString().slice(0, 10) === ok;
        const hours = e.rep === 'hora' ? Array.from({ length: 24 }, (_, h) => h).filter((h) => !isStart || h >= e.h) : [e.h];
        for (const h of hours) {
          const at = d.getTime() + (h * 60 + (e.m || 0)) * 60000;
          const alertAt = at - e.al * 60000;
          if (alertAt <= nowW && nowW - alertAt < 5 * 60000) due.push({ key: row.user_id + '|' + e.id + '|' + at + '|' + e.al, title: e.t, body: (AL_TXT[e.al] || 'Pronto') + ' · ' + hora(h, e.m || 0) });
        }
      }
    }
    for (const a of due) {
      const { data: ins } = await db.from('push_enviados').upsert({ clave: a.key }, { onConflict: 'clave', ignoreDuplicates: true }).select('clave');
      if (!ins || !ins.length) continue;              // ya se mandó
      for (const s of mine) {
        try { await webpush.sendNotification(s.sub, JSON.stringify({ title: a.title, body: a.body, tag: a.key })); enviados++; }
        catch (err) { const c = (err as { statusCode?: number }).statusCode; if (c === 404 || c === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint); }
      }
    }
  }
  await db.from('push_enviados').delete().lt('creado', new Date(now.getTime() - 10 * 86400000).toISOString());
  return Response.json({ ok: true, enviados });
});
