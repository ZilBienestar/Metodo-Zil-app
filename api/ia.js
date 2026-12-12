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
      respuesta: { type: 'string', description: 'Una frase corta y cálida, en español, diciendo qué anotaste. Si falta un dato importante (como la cantidad), pregúntalo aquí y no lo anotes.' },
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

  // Para que sea más rápido: el límite del día y la IA se piden al mismo tiempo.
  const pedirTurno = fetch(SUPA_URL + '/rest/v1/rpc/ia_turno', {
    method: 'POST', headers: { apikey: SUPA_KEY, Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ limite: LIMITE })
  }).then(async (r) => { const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch (e) { d = null; } return { r, d }; }).catch(() => null);

  const lst = (a) => (Array.isArray(a) && a.length ? a.slice(0, 40).join(', ') : '(ninguna)');
  const cats = ctx.categorias || {};
  const sistema = [
    'Eres la asistente de la app Método ZIL (bienestar y orden personal, en español). Te hablan por voz; puede haber errores de dictado.',
    'Acomoda lo que pide con la herramienta "anotar". No inventes datos: si falta la cantidad de dinero, no anotes ese movimiento y pregúntala.',
    'Hoy: ' + (ctx.hoyTexto || '') + ' (' + (ctx.hoy || '') + '), ' + (ctx.hora || '') + '. "Ayer", "el lunes", "mañana" se cuentan desde hoy.',
    'Cuentas: ' + lst(ctx.cuentas) + '. Categorías — gasto: ' + lst(cats.gasto) + '; income: ' + lst(cats.income) + '; ahorro: ' + lst(cats.ahorro) + '; deuda: ' + lst(cats.deuda) + '.',
    'Metas actuales — mes: ' + lst(ctx.metasMes) + '; semana: ' + lst(ctx.metasSemana) + '; día: ' + lst(ctx.metasDia) + '. No repitas metas.',
    'Metas: del mes = mes; esta semana = semana; hábitos de cada día = dia. Calendario: cosas con día u hora (sin hora: 9:00). Súper: cosas para comprar.',
    'La respuesta: una sola frase corta y cariñosa. Si piden algo que la app no hace, dilo amable y no anotes nada.'
  ].join('\n');
  const pedirIA = fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODELO, max_tokens: 600, system: sistema, tools: [HERRAMIENTA], tool_choice: { type: 'tool', name: 'anotar' }, messages: [{ role: 'user', content: texto }] })
  }).then(async (r) => ({ r, d: await r.json().catch(() => null) })).catch(() => null);

  const [tu, ia] = await Promise.all([pedirTurno, pedirIA]);
  if (!tu) return enviar(res, 502, { error: 'supabase' });
  if (tu.r.status === 401 || tu.r.status === 403) return enviar(res, 401, { error: 'sesion' });
  if (tu.r.status === 404 || (tu.d && tu.d.code === 'PGRST202')) return enviar(res, 503, { error: 'falta_sql' });
  if (!tu.r.ok || !tu.d) return enviar(res, 502, { error: 'supabase' });
  const turno = tu.d;
  if (!turno.ok) return enviar(res, 429, { error: 'limite', usados: turno.usados, limite: turno.limite });
  if (!ia || !ia.r.ok || !ia.d) return enviar(res, 502, { error: 'ia', detalle: ia && ia.d && ia.d.error ? ia.d.error.message : 'Error ' + (ia ? ia.r.status : 'red'), usados: turno.usados, limite: turno.limite });
  const uso = (ia.d.content || []).find((c) => c.type === 'tool_use');
  const out = (uso && uso.input) || { respuesta: 'No entendí bien. ¿Me lo repites?' };
  return enviar(res, 200, Object.assign({ finanzas: [], metas: [], calendario: [], super: [] }, out, { usados: turno.usados, limite: turno.limite, coach: !!turno.coach }));
};
