// Método ZIL · cada minuto revisa las alertas del calendario de cada usuaria
// y manda el aviso a su celular o computadora, aunque la app esté cerrada.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const AL_TXT: Record<number, string> = { 0: 'Ahora', 1: 'En 1 minuto', 2: 'En 2 minutos', 5: 'En 5 minutos', 10: 'En 10 minutos', 15: 'En 15 minutos', 30: 'En 30 minutos', 60: 'En 1 hora', 120: 'En 2 horas', 1440: 'Mañana', 2880: 'En 2 días', 4320: 'En 3 días', 7200: 'En 5 días', 10080: 'En 1 semana', 43200: 'En 1 mes' };

type Ev = { id: string; h: number; m?: number; t: string; al?: number; al2?: number; rep?: string; dias?: number[]; hasta?: string };

function wall(now: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(now)) if (x.type !== 'literal') p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
function occurs(e: Ev, ok: string, d: Date) {
  const [y, m, dd] = ok.split('-').map(Number); const o = Date.UTC(y, m - 1, dd);
  const t = d.getTime(); if (t < o) return false; if (t === o) return true;
  if (e.hasta && d.toISOString().slice(0, 10) > e.hasta) return false;
  const od = new Date(o); const r = e.rep || 'no';
  if (r === 'hora' || r === 'dia') return true;
  if (r === 'semana') return d.getUTCDay() === od.getUTCDay();
  if (r === 'dias') return (e.dias || []).indexOf(d.getUTCDay()) >= 0;
  if (r === 'mes') return d.getUTCDate() === od.getUTCDate();
  if (r === 'ano') return d.getUTCDate() === od.getUTCDate() && d.getUTCMonth() === od.getUTCMonth();
  return false;
}
function hora(h: number, m: number) { const ap = h < 12 ? 'a. m.' : 'p. m.'; const hh = h % 12 === 0 ? 12 : h % 12; return hh + ':' + String(m).padStart(2, '0') + ' ' + ap; }

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  let key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!key) { try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); key = k.default || Object.values(k)[0] as string || ''; } catch (_e) { key = ''; } }
  const db = createClient(Deno.env.get('SUPABASE_URL')!, key);
  // Las llaves de los avisos se crean solas la primera vez y quedan guardadas en privado.
  let { data: ll } = await db.from('push_llaves').select('pub,priv').eq('id', 1).maybeSingle();
  if (!ll) { const k = webpush.generateVAPIDKeys(); await db.from('push_llaves').upsert({ id: 1, pub: k.publicKey, priv: k.privateKey }, { onConflict: 'id', ignoreDuplicates: true });
    ({ data: ll } = await db.from('push_llaves').select('pub,priv').eq('id', 1).maybeSingle()); }
  if (new URL(req.url).searchParams.has('llave')) return Response.json({ pub: ll!.pub }, { headers: CORS });
  webpush.setVapidDetails('https://metodo-zil-app.vercel.app', ll!.pub, ll!.priv);
  const { data: subs } = await db.from('push_subs').select('endpoint,user_id,sub,tz');
  if (new URL(req.url).searchParams.has('prueba')) {
    const out = [];
    for (const s of subs || []) {
      try { const r = await webpush.sendNotification(s.sub, JSON.stringify({ title: 'Método ZIL', body: 'Prueba de aviso con la app cerrada' })); out.push({ servicio: new URL(s.endpoint).host, ok: r.statusCode }); }
      catch (err) { const e = err as { statusCode?: number; body?: string; message?: string }; out.push({ servicio: new URL(s.endpoint).host, error: e.statusCode, detalle: e.body || e.message }); }
    }
    return Response.json(out, { headers: CORS });
  }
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
    for (const ok of Object.keys(EV)) for (const e0 of EV[ok] || []) for (const al of [...new Set([0, e0.al, e0.al2])]) {   // siempre suena a la hora del evento
      if (typeof al !== 'number' || al < 0) continue; const e = { ...e0, al };
      for (let i = 0; i <= 32; i++) {   // hasta 1 mes antes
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
    // Inventario: a la hora, días y fecha que ella escoge en Mi inventario (9 a. m. diario si no escoge), de su reloj, lo que se acabó, queda poco o vence pronto.
    const INV: { n: string; q: number; m?: number; v?: string }[] = (row.datos && row.datos.inv) || [];
    const hoyK = new Date(nowW).toISOString().slice(0, 10);
    const minDia = Math.floor((nowW % 86400000) / 60000);
    const D = row.datos || {};
    const invH = typeof D.invHora === 'number' ? D.invHora : 9, invM = typeof D.invMin === 'number' ? D.invMin : 0;
    let invHoy = D.invAviso !== false;
    if (invHoy && D.invFecha) {
      const [fy, fm, fd] = String(D.invFecha).split('-').map(Number); const f0 = new Date(Date.UTC(fy, fm - 1, fd));
      if (t0.getTime() < f0.getTime()) invHoy = false;
      else if (D.invRep === 'semana' && t0.getUTCDay() !== f0.getUTCDay()) invHoy = false;
      else if (D.invRep === 'mes' && t0.getUTCDate() !== f0.getUTCDate()) invHoy = false;
    }
    if (INV.length && invHoy && minDia >= invH * 60 + invM && minDia < invH * 60 + invM + 5) {
      const out: string[] = [], low: string[] = [], soon: string[] = [];
      for (const i of INV) {
        if (i.q === 0) out.push(i.n); else if (i.q <= (i.m || 0)) low.push(i.n);
        if (i.v && i.q > 0) { const [y, mo, dd] = i.v.split('-').map(Number); const dias = Math.round((Date.UTC(y, mo - 1, dd) - t0.getTime()) / 86400000);
          if (dias <= 2) soon.push(i.n + (dias < 0 ? ' (ya venció)' : dias === 0 ? ' (hoy)' : dias === 1 ? ' (mañana)' : ' (en 2 días)')); }
      }
      const parts: string[] = [];
      if (out.length) parts.push('Se acabó: ' + out.join(', '));
      if (low.length) parts.push('Queda poco: ' + low.join(', '));
      if (soon.length) parts.push('Vence pronto: ' + soon.join(', '));
      if (parts.length) due.push({ key: row.user_id + '|inv|' + hoyK, title: '🛒 Mi inventario', body: parts.join('. ') + '.' });
    }
    // Metas de la semana: solo el domingo a las 6 p. m. y el lunes a las 9 a. m. (de su reloj). Si ya puso las metas de esa semana, no suena.
    // Si no las pone esos dos días, ya no hay más recordatorios esa semana.
    const dw = t0.getUTCDay();
    const metH = dw === 0 ? 18 * 60 : dw === 1 ? 9 * 60 : -1;
    if (metH >= 0 && D.metasAviso !== false && minDia >= metH && minDia < metH + 5) {
      const lunes = new Date(t0.getTime() + (dw === 0 ? 1 : 0) * 86400000).toISOString().slice(0, 10);
      if (D.metasSWk !== lunes) due.push({ key: row.user_id + '|metas|' + hoyK, title: '🎯 Tus metas de la semana', body: dw === 0 ? 'Mañana empieza tu semana. Escribe tus metas: pocas y pequeñas. 🌿' : 'Hoy empieza tu semana. ¿Ya escribiste tus metas? Paso a paso. 🌿' });
    }
    for (const a of due) {
      const { data: ins } = await db.from('push_enviados').upsert({ clave: a.key }, { onConflict: 'clave', ignoreDuplicates: true }).select('clave');
      if (!ins || !ins.length) continue;              // ya se mandó
      for (const s of mine) {
        try { await webpush.sendNotification(s.sub, JSON.stringify({ title: a.title, body: a.body, tag: a.key })); enviados++; }
        catch (err) { const e = err as { statusCode?: number; body?: string }; console.log('aviso no entregado', e.statusCode, e.body); if (e.statusCode === 404 || e.statusCode === 410 || (e.statusCode === 400 && String(e.body || '').includes('VapidPkHashMismatch'))) await db.from('push_subs').delete().eq('endpoint', s.endpoint); }
      }
    }
  }
  await db.from('push_enviados').delete().lt('creado', new Date(now.getTime() - 10 * 86400000).toISOString());
  return Response.json({ ok: true, enviados });
});
