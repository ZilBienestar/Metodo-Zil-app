// Método ZIL · asistente por voz.
// Recibe lo que la clienta dijo, revisa su límite del día en Supabase y le pide a Claude
// que lo acomode (finanzas, metas, calendario, súper). La clave de Anthropic vive solo aquí,
// en las variables secretas de Vercel (ANTHROPIC_API_KEY); nunca llega al teléfono.
const SUPA_URL = 'https://hgsctrcjitladfisqlbj.supabase.co';
const SUPA_KEY = 'sb_publishable_uuotFF_njN5nry3gc1qOpA_viX_hZSu';
const LIMITE = parseInt(process.env.IA_LIMITE_DIA || '20', 10); // usos por clienta al día (la coach no tiene límite)
const MODELO = process.env.IA_MODELO || 'claude-haiku-5-5';

const HERRAMIENTA = {
  name: 'anotar',
  description: 'Acomoda en la app lo que la persona pidió. Usa solo las listas que hagan falta.',
  input_schema: {
    type: 'object',
    properties: {
      respuesta: { type: 'string', description: 'Una o dos frases cortas, cálidas, en español, diciendo qué anotaste. Si falta un dato importante (como la cantidad), pregúntalo aquí y no lo anotes.' },
      finanzas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            tipo: { type: 'string', enum: ['gasto', 'income', 'ahorro', 'deuda', 'pago_deuda'], description: 'gasto = dinero que salió; income = dinero que entró (sueldo, depósito, pago recibido); ahorro = dinero que apartó para ahorrar; deuda = algo que debe; pago_deuda = pagó una deuda o tarjeta.' },
            monto: { type: 'number' },
            categoria: { type: 'string', description: 'Una de las categorías de ese tipo que te di. Si ninguna encaja, Otros.' },
            descripcion: { type: 'string', description: 'Corta, ej. Gasolina, Mi trabajo.' },
            fecha: { type: 'string', description: 'YYYY-MM-DD. Hoy si no dice otra cosa.' },
            cuenta: { type: 'string', description: 'Nombre exacto de una de sus cuentas si la mencionó (ej. Chime). Vacío si no.' }
          },
          required: ['tipo', 'monto', 'categoria', 'descripcion', 'fecha']
        }
      },
      metas: {
        type: 'array',
        items: {
          type: 'object',
          properties: { grupo: { type: 'string', enum: ['mes', 'semana', 'dia'] }, texto: { type: 'string' } },
          required: ['grupo', 'texto']
        }
      },
      calendario: {
        type: 'array',
        items: {
          type: 'object',
          properties: { fecha: { type: 'string', description: 'YYYY-MM-DD' }, hora: { type: 'integer', minimum: 0, maximum: 23 }, minuto: { type: 'integer', minimum: 0, maximum: 59 }, texto: { type: 'string' } },
          required: ['fecha', 'hora', 'minuto', 'texto']
        }
      },
      super: { type: 'array', items: { type: 'string' }, description: 'Cosas para la lista del súper.' }
    },
    required: ['respuesta']
  }
};

function enviar(res, code, obj) { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(obj)); }

module.exports = async (req, res) => {
  if (req.method !== 'POST') return enviar(res, 405, { error: 'metodo' });
  const auth = req.headers.authorization || '';
  if (!/^Bearer\s+\S+/.test(auth)) return enviar(res, 401, { error: 'sesion' });
  const clave = process.env.ANTHROPIC_API_KEY;
  if (!clave) return enviar(res, 500, { error: 'sin_clave' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const texto = String(body.texto || '').trim().slice(0, 2000);
  if (!texto) return enviar(res, 400, { error: 'vacio' });
  const ctx = body.contexto || {};

  // 1) Límite del día (lo cuenta Supabase con la sesión de la clienta; la coach no tiene límite)
  let turno;
  try {
    const r = await fetch(SUPA_URL + '/rest/v1/rpc/ia_turno', {
      method: 'POST', headers: { apikey: SUPA_KEY, Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ limite: LIMITE })
    });
    const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch (e) { d = null; }
    if (r.status === 401 || r.status === 403) return enviar(res, 401, { error: 'sesion' });
    if (r.status === 404 || (d && d.code === 'PGRST202')) return enviar(res, 503, { error: 'falta_sql' });
    if (!r.ok || !d) return enviar(res, 502, { error: 'supabase' });
    turno = d;
  } catch (e) { return enviar(res, 502, { error: 'supabase' }); }
  if (!turno.ok) return enviar(res, 429, { error: 'limite', usados: turno.usados, limite: turno.limite });

  // 2) Pedirle a Claude que lo acomode
  const lst = (a) => (Array.isArray(a) && a.length ? a.slice(0, 40).join(', ') : '(ninguna)');
  const cats = ctx.categorias || {};
  const sistema = [
    'Eres la asistente de la app Método ZIL, una app de bienestar y orden personal en español. La persona te habla por voz (puede venir con errores de dictado).',
    'Tu único trabajo es entender lo que quiere anotar y acomodarlo usando la herramienta "anotar". No inventes datos: si no dijo una cantidad de dinero, no anotes ese movimiento y pregúntala en la respuesta.',
    'Hoy es ' + (ctx.hoyTexto || '') + ' (' + (ctx.hoy || '') + '), hora ' + (ctx.hora || '') + '. "Ayer", "el lunes", "mañana", etc. se cuentan desde hoy.',
    'Sus cuentas: ' + lst(ctx.cuentas) + '.',
    'Categorías de gasto: ' + lst(cats.gasto) + '. De income: ' + lst(cats.income) + '. De ahorro: ' + lst(cats.ahorro) + '. De deuda: ' + lst(cats.deuda) + '.',
    'Metas que ya tiene — del mes: ' + lst(ctx.metasMes) + '; de la semana: ' + lst(ctx.metasSemana) + '; del día: ' + lst(ctx.metasDia) + '. No repitas una meta que ya existe.',
    'Metas: "meta del mes" o algo para todo el mes = mes; "esta semana" o "metas de la semana" = semana; hábitos diarios o "cada día" = dia.',
    'Calendario: cosas con día u hora (citas, recordatorios, "a las 3"). Si no dice hora, usa 9:00.',
    'Súper: cosas para comprar en el supermercado.',
    'Si pide algo que la app no hace, dilo amablemente en la respuesta y no anotes nada. Responde siempre en español, corto y con cariño.'
  ].join('\n');
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODELO, max_tokens: 1200, system: sistema, tools: [HERRAMIENTA], tool_choice: { type: 'tool', name: 'anotar' }, messages: [{ role: 'user', content: texto }] })
    });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) return enviar(res, 502, { error: 'ia', detalle: d && d.error ? d.error.message : 'Error ' + r.status, usados: turno.usados, limite: turno.limite });
    const uso = (d.content || []).find((c) => c.type === 'tool_use');
    const out = (uso && uso.input) || { respuesta: 'No entendí bien. ¿Me lo repites?' };
    return enviar(res, 200, Object.assign({ finanzas: [], metas: [], calendario: [], super: [] }, out, { usados: turno.usados, limite: turno.limite, coach: !!turno.coach }));
  } catch (e) { return enviar(res, 502, { error: 'ia', usados: turno.usados, limite: turno.limite }); }
};
