/* Método ZIL · motor pequeño que dibuja las pantallas del diseño,
   maneja el inicio de sesión y guarda el progreso de cada usuaria en Supabase. */
(function () {
  var CFG = window.ZIL_CONFIG || {};
  var SESSION_KEY = 'metodo-zil-sesion';
  var CACHE_PREFIX = 'metodo-zil-datos-';
  var SKIP = { tab: 1, finYearOn: 1, ovOpen: 1, finVer: 1, sub: 1, invEdit: 1, invEdErr: 1, invFilter: 1, invRec: 1, invPaste: 1, invPasteMsg: 1, rec: 1, superAsk: 1, superSaved: 1, qDraft: 1, weekOff: 1, paint: 1, ordDay: 1, blessedSaved: 1, buscar: 1, addOpen: 1, moodSel: 1, envOpen: 1, envOpening: 1, recSec: 1, recBusy: 1, recErr: 1, playing: 1, calView: 1, calDate: 1, calForm: 1, calJump: 1, metasEdit: 1, lockMsg: 1, metasWk: 1, iaOpen: 1, iaText: 1, iaBusy: 1, iaMsg: 1, iaListening: 1, iaUndo: 1, metasMonth: 1, notifTick: 1, noteEdit: 1, finErr: 1, finCat: 1, finAddOpen: 1, finOff: 1, finAcctEdit: 1, finAeErr: 1, finTr: 1, finTrErr: 1, finPasteOpen: 1, finPasteMsg: 1, finVoz: 1, finVozMsg: 1, finVozListening: 1, calFocusSlot: 1, finDelOpen: 1, finCatEd: 1, fotoView: 1, ovPlan: 1, finTipoNew: 1, fotoBusy: 1, notaFoto: 1, superFoto: 1, superEd: 1, savedEd: 1, finAddErr: 1, finEdit: 1, calWheel: 1, hoyPop: 1, metasOne: 1, coachLock: 1, finAv: 1, finQ: 1, finQOn: 1, finLQ: 1, finLQOn: 1 };

  // Cómo empieza una cuenta nueva: sin los ejemplos de Ana.
  var CLEAN = {
    moodLog: {}, hbSt: {}, ev: {}, metasRows: { m: [], s: [], d: [] }, notes: [], days: {}, dayColors: {}, slots: {}, tbl: {}, exSt: {}, favs: {}, saved: [],
    qAns: { doy: {}, descubro: {} }, qAt: { doy: {}, descubro: {} }, qStart: {}, qDay: { doy: 1, descubro: 1 }, letter: '', letterSealed: false, letterAdds: [], blessed: ['', '', ''],
    scores: { orden: 5, habitos: 5, metas: 5, emociones: 5, conciencia: 5 },
    lists: { weekTop: [], detos: [], notas: [], super: [], 'hb-lun': [], 'hb-mar': [], 'hb-mie': [], 'hb-jue': [], 'hb-vie': [], 'hb-sab': [], 'hb-dom': [] }
  };

  // ---------- guardar ----------
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin espacio */ } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } }
  // Sesión: si marcó "Recordar en este aparato" se guarda para siempre (localStorage); si no, solo mientras la app está abierta (sessionStorage).
  var REM_KEY = 'metodo-zil-recordar';
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sesSave(v) { if (lsGet(REM_KEY) === '0') { try { sessionStorage.setItem(SESSION_KEY, v); } catch (e) {} lsDel(SESSION_KEY); } else lsSet(SESSION_KEY, v); }
  function sesLoad() { return lsGet(SESSION_KEY) || ssGet(SESSION_KEY); }
  function sesDel() { lsDel(SESSION_KEY); try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {} }

  function persistable(st) {
    var keep = {};
    Object.keys(st).forEach(function (k) { if (!SKIP[k]) keep[k] = st[k]; });
    return keep;
  }

  var session = null, saveTimer = null, saving = false, again = false;

  function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ apikey: CFG.key, 'Content-Type': 'application/json' }, opts.headers || {});
    if (opts.auth && session) headers.Authorization = 'Bearer ' + session.access_token;
    return fetch(CFG.url + path, { method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) {
        return r.text().then(function (t) {
          var data = null; try { data = t ? JSON.parse(t) : null; } catch (e) { data = t; }
          if (!r.ok) { var err = new Error((data && (data.error_description || data.msg || data.message)) || ('Error ' + r.status)); err.status = r.status; throw err; }
          return data;
        });
      });
  }
  function keepSession(data) {
    session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: Date.now() + (data.expires_in || 3600) * 1000, user: data.user };
    sesSave(JSON.stringify(session));
    return session;
  }
  function freshSession() {
    if (!session) return Promise.reject(new Error('sin sesión'));
    if (Date.now() < session.expires_at - 60000) return Promise.resolve(session);
    return api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token } }).then(keepSession);
  }
  function login(email, password) {
    return api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: email, password: password } }).then(keepSession);
  }
  // Lo que está guardado en la nube y cuándo se guardó. syncedAt = la última versión de la nube que esta pantalla conoce.
  var syncedAt = null, dirty = {}, baseFinIds = null;
  function getRemote() {
    return freshSession().then(function () {
      return api('/rest/v1/estados?select=datos,actualizado&user_id=eq.' + session.user.id, { auth: true });
    }).then(function (rows) { return rows && rows[0] ? rows[0] : null; });
  }
  function loadRemote() {
    return getRemote().then(function (row) {
      if (!row) { syncedAt = ''; return null; }
      syncedAt = row.actualizado || ''; baseFinIds = finIds(row.datos); return row.datos;
    });
  }
  function finIds(d) { var o = {}; ((d && d.fin) || []).forEach(function (f) { if (f && f.id) o[f.id] = 1; }); return o; }
  // Junta lo de la nube con lo que cambió en ESTA pantalla, sin borrar lo que se anotó en otra.
  function mergeInto(remote, mine) {
    var out = Object.assign({}, remote || {});
    Object.keys(dirty).forEach(function (k) {
      if (k === 'fin') {
        var mineFin = mine.fin || [], ids = finIds({ fin: mineFin }), base = baseFinIds || {};
        var extra = ((remote && remote.fin) || []).filter(function (f) { return f && !ids[f.id] && !base[f.id]; });
        out.fin = mineFin.concat(extra);
      } else if (k in mine) out[k] = mine[k];
    });
    return out;
  }
  function pushRemote(datos) {
    return freshSession().then(function () {
      return api('/rest/v1/estados', { method: 'POST', auth: true, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: { user_id: session.user.id, datos: datos, actualizado: new Date().toISOString() } });
    });
  }

  window.zilSaveSub = function (sub) {
    if (!session) return Promise.resolve(false);
    var j = sub.toJSON ? sub.toJSON() : sub;
    var tz = 'America/New_York'; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch (e) { /* nada */ }
    return freshSession().then(function () {
      return api('/rest/v1/push_subs', { method: 'POST', auth: true, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: { endpoint: j.endpoint, user_id: session.user.id, sub: j, tz: tz, actualizado: new Date().toISOString() } });
    }).then(function () { return true; });
  };

  window.zilDeleteSub = function (endpoint) {
    if (!session) return Promise.resolve(false);
    return freshSession().then(function () { return api('/rest/v1/push_subs?endpoint=eq.' + encodeURIComponent(endpoint), { method: 'DELETE', auth: true }); });
  };

  function save(st, keys) {
    if (!session) return;
    (keys || Object.keys(st)).forEach(function (k) { if (!SKIP[k]) dirty[k] = 1; });
    var datos = persistable(st);
    lsSet(CACHE_PREFIX + session.user.id, JSON.stringify(datos));
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 1200);
  }
  function flush() {
    if (!session || !comp) return;
    if (!Object.keys(dirty).length) return;          // nada nuevo: no se toca la nube
    if (saving) { again = true; return; }
    saving = true;
    var sending = dirty; dirty = {};
    getRemote().then(function (row) {
      var mine = persistable(comp.state), datos = mine;
      if (row && (syncedAt === null || (row.actualizado || '') !== syncedAt)) {
        // Otra pantalla (u otro celular) guardó algo: se junta, no se pisa.
        var keep = dirty; dirty = sending; datos = mergeInto(row.datos, mine); dirty = keep;
        Object.assign(comp.state, datos); lsSet(CACHE_PREFIX + session.user.id, JSON.stringify(datos)); schedule();
      }
      var at = new Date().toISOString();
      return api('/rest/v1/estados', { method: 'POST', auth: true, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: { user_id: session.user.id, datos: datos, actualizado: at } }).then(function () { syncedAt = at; baseFinIds = finIds(datos); });
    }).then(function () { setStatus(''); }, function () {
      Object.keys(sending).forEach(function (k) { dirty[k] = 1; });
      setStatus('Sin conexión: se guarda cuando vuelva el internet.');
    }).then(function () { saving = false; if (again) { again = false; flush(); } });
  }
  // Al volver a la app: si en otro lado se guardó algo más nuevo, se trae.
  function refresh() {
    if (!session || !comp || saving || Object.keys(dirty).length) return;
    getRemote().then(function (row) {
      if (!row || !comp || Object.keys(dirty).length || (row.actualizado || '') === syncedAt) return;
      Object.keys(persistable(comp.state)).forEach(function (k) { if (!(k in row.datos)) delete comp.state[k]; });
      Object.assign(comp.state, row.datos); syncedAt = row.actualizado || ''; baseFinIds = finIds(row.datos);
      lsSet(CACHE_PREFIX + session.user.id, JSON.stringify(row.datos)); schedule();
    }).catch(function () { /* sin internet: se queda como está */ });
  }
  window.addEventListener('online', function () { flush(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); else { refresh(); loadCandados(); } });

  // ---------- motor de pantallas ----------
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    Object.assign(this.state, patch);
    save(this.state, Object.keys(patch));
    schedule();
  };
  // Guarda sin volver a pintar la pantalla (para las ventanitas, así no parpadean)
  DCLogic.prototype.setStateQuiet = function (patch) { Object.assign(this.state, patch); save(this.state, Object.keys(patch)); };
  // Video de YouTube dentro de la app (ventanita con ✕), sin salir a una página en blanco
  window.zilVideo = function (id, back) {
    if (!id) return;
    if (back && window.__zilMe) window.__zilMe.setState({ hoyPop: null });
    var old = document.getElementById('zil-video'); if (old) old.remove();
    var bg = document.createElement('div'); bg.id = 'zil-video';
    bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-label', 'Video del ejercicio');
    bg.style.cssText = 'position:fixed;inset:0;z-index:200;background:rgba(20,14,10,0.85);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:14px';
    var box = document.createElement('div'); box.style.cssText = 'width:100%;max-width:560px;aspect-ratio:16/9;border-radius:18px;overflow:hidden;background:#000';
    var fr = document.createElement('iframe');
    fr.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&playsinline=1&rel=0';
    fr.title = 'Video del ejercicio'; fr.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; fr.allowFullscreen = true;
    fr.style.cssText = 'width:100%;height:100%;border:0;display:block';
    box.appendChild(fr);
    var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;justify-content:center';
    var cl = document.createElement('button'); cl.type = 'button'; cl.textContent = '✕ Cerrar video';
    cl.style.cssText = 'min-height:48px;padding:0 22px;border:0;border-radius:999px;background:#F7F0E6;color:#33241B;font:800 15px Outfit,sans-serif';
    function done() { bg.remove(); if (back && window.__zilMe) window.__zilMe.setState({ hoyPop: back }); }
    cl.onclick = done;
    var yt = document.createElement('a'); yt.href = 'https://youtu.be/' + encodeURIComponent(id); yt.target = '_blank'; yt.rel = 'noopener'; yt.textContent = 'Abrir en YouTube ›';
    yt.style.cssText = 'min-height:48px;display:inline-flex;align-items:center;padding:0 18px;border-radius:999px;background:transparent;color:#F7F0E6;font:700 14px Outfit,sans-serif;text-decoration:underline';
    row.appendChild(cl); row.appendChild(yt);
    bg.appendChild(box); bg.appendChild(row);
    bg.addEventListener('click', function (e) { if (e.target === bg) done(); });
    document.body.appendChild(bg); cl.focus();
  };
  window.DCLogic = DCLogic;

  var HOLE = /\{\{\s*([\w.]+)\s*\}\}/g;
  var ONLY = /^\s*\{\{\s*([\w.]+)\s*\}\}\s*$/;
  function lookup(path, scope) {
    var parts = path.split('.'), v = scope;
    for (var i = 0; i < parts.length; i++) { if (v === null || v === undefined) return undefined; v = v[parts[i]]; }
    return v;
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) { var v = lookup(p, scope); return v === undefined || v === null || v === false ? '' : String(v); });
  }
  function build(src, scope, out) {
    for (var n = src.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) { out.appendChild(document.createTextNode(n.nodeValue.indexOf('{{') >= 0 ? interp(n.nodeValue, scope) : n.nodeValue)); continue; }
      if (n.nodeType !== 1) continue;
      var tag = n.localName;
      if (tag === 'sc-if') { var m = ONLY.exec(n.getAttribute('value') || ''); if (m && lookup(m[1], scope)) build(n, scope, out); continue; }
      if (tag === 'sc-for') {
        var lm = ONLY.exec(n.getAttribute('list') || ''); var list = lm ? lookup(lm[1], scope) : null; var as = n.getAttribute('as') || 'item';
        (list || []).forEach(function (item) { var child = Object.create(scope); child[as] = item; build(n, child, out); });
        continue;
      }
      var el = n.namespaceURI && n.namespaceURI !== 'http://www.w3.org/1999/xhtml' ? document.createElementNS(n.namespaceURI, n.nodeName) : document.createElement(tag);
      for (var i = 0; i < n.attributes.length; i++) {
        var a = n.attributes[i], name = a.name;
        if (name.indexOf('hint-') === 0) continue;
        var one = ONLY.exec(a.value);
        if (name === 'onblur') { var fb = one ? lookup(one[1], scope) : null; if (typeof fb === 'function') on(el, 'blur', fb); }
        else if (name === 'onclick' || name === 'onchange' || name === 'oninput') {
          var fn = one ? lookup(one[1], scope) : null;
          if (typeof fn === 'function') {
            if (name === 'onclick') on(el, 'click', (function (f) { return function (ev) { typingAt = 0; heldForField = false; f(ev); }; })(fn));
            // Fechas y horas: se guardan al terminar de escoger (en iPhone la ruedita cambia muchas veces y la pantalla brincaba)
            else if (tag === 'input' && /^(date|time|datetime-local|month|week)$/i.test(n.getAttribute('type') || '')) on(el, 'change', fn);
            // Listas: al escoger, la lista ya se cerró; se suelta para que la pantalla se actualice enseguida.
            else if (tag === 'select') on(el, 'change', (function (f) { return function (ev) { typingAt = 0; f(ev); try { ev.target.blur(); } catch (e) { /* nada */ } heldForField = false; schedule(); }; })(fn));
            else on(el, 'input', (function (f, isText) { return function (ev) { if (isText) typingAt = Date.now(); f(ev); }; })(fn, tag === 'textarea' || (tag === 'input' && !/^(checkbox|radio|range|file|date|time|color)$/i.test(n.getAttribute('type') || ''))));
          }
          continue;
        }
        if (name === 'value' && (tag === 'input' || tag === 'textarea')) {
          var val = one ? lookup(one[1], scope) : interp(a.value, scope);
          el.value = val === undefined || val === null ? '' : String(val); continue;
        }
        if (one) { var v = lookup(one[1], scope); if (v === undefined || v === null || v === false) continue; el.setAttribute(name, String(v)); }
        else el.setAttribute(name, a.value.indexOf('{{') >= 0 ? interp(a.value, scope) : a.value);
      }
      if (tag === 'textarea') { var tv = el.value; build(n, scope, el); el.value = tv; } else build(n, scope, el);
      out.appendChild(el);
    }
  }
  // Cada elemento guarda sus funciones en __zh; así, al actualizar la pantalla sin rehacerla, se le cambian las funciones sin duplicar nada.
  function on(el, type, fn) {
    if (!el.__zh) el.__zh = {};
    if (!(type in el.__zh)) el.addEventListener(type, function (ev) { var h = this.__zh && this.__zh[type]; if (h) h.call(this, ev); });
    el.__zh[type] = fn;
  }
  // Actualizar la pantalla cambiando solo lo que cambió (en vez de borrarla y pintarla otra vez): así no parpadea.
  function sameNode(a, b) {
    if (a.nodeType !== b.nodeType) return false;
    if (a.nodeType !== 1) return true;
    if (a.nodeName !== b.nodeName) return false;
    if (a.nodeName === 'INPUT' && (a.getAttribute('type') || '') !== (b.getAttribute('type') || '')) return false;
    if (a.nodeName === 'IFRAME' && a.getAttribute('src') !== b.getAttribute('src')) return false;
    return true;
  }
  function morphNode(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    var i, at;
    for (i = a.attributes.length - 1; i >= 0; i--) { at = a.attributes[i]; if (!b.hasAttribute(at.name)) a.removeAttribute(at.name); }
    for (i = 0; i < b.attributes.length; i++) { at = b.attributes[i]; if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); }
    var hz = b.__zh || {}, k;
    for (k in hz) on(a, k, hz[k]);
    if (a.__zh) for (k in a.__zh) if (!(k in hz)) a.__zh[k] = null;
    var nm = a.nodeName;
    if (nm === 'IFRAME') return;
    if (nm === 'TEXTAREA') { if (a !== document.activeElement && a.value !== b.value) a.value = b.value; return; }
    morphKids(a, b);
    if (nm === 'INPUT') { if (a !== document.activeElement && a.value !== b.value) a.value = b.value; if (a.checked !== b.checked) a.checked = b.checked; }
    else if (nm === 'SELECT') { if (a.value !== b.value) a.value = b.value; }
    else if (nm === 'OPTION') { if (a.selected !== b.selected) a.selected = b.selected; }
  }
  function morphKids(o, n) {
    var nk = Array.prototype.slice.call(n.childNodes), ok = Array.prototype.slice.call(o.childNodes), i;
    for (i = 0; i < nk.length; i++) {
      var a = ok[i], b = nk[i];
      if (!a) o.appendChild(b); else if (sameNode(a, b)) morphNode(a, b); else o.replaceChild(b, a);
    }
    for (i = nk.length; i < ok.length; i++) o.removeChild(ok[i]);
  }
  function pathOf(node, root) {
    var path = [];
    while (node && node !== root) { var p = node.parentNode; if (!p) return null; path.unshift(Array.prototype.indexOf.call(p.childNodes, node)); node = p; }
    return node === root ? path : null;
  }
  function byPath(root, path) { var n = root; for (var i = 0; i < path.length && n; i++) n = n.childNodes[path[i]]; return n; }

  var app, tpl, comp, Comp, pending = false, lastView = '', statusEl;
  function setStatus(t) { if (statusEl) { statusEl.textContent = t; statusEl.hidden = !t; } }
  // Mientras se escribe en un cuadro, la pantalla no se vuelve a dibujar con cada letra (eso la ponía lenta
  // y cortaba el dictado); se dibuja cuando la persona hace una pausa corta o toca un botón.
  // Y mientras el cuadro sigue activo (con el teclado abierto) no se redibuja nada por lo que se escribe:
  // si se redibuja, el iPhone pierde el cuadro y no funcionan las palabras sugeridas de arriba del teclado.
  // Se redibuja al salir del cuadro o al tocar un botón. (El buscador sí filtra mientras escribes.)
  var typingAt = 0, typingTimer = null, TYPING_PAUSE = 400, heldForField = false;
  function textFieldActive() {
    var ae = document.activeElement;
    if (!ae || !app || !app.contains(ae)) return false;
    if (ae.tagName === 'TEXTAREA') return true;
    return ae.tagName === 'INPUT' && !/^(checkbox|radio|range|file|date|time|color|search|button|submit)$/i.test(ae.type || '');
  }
  // Listas para escoger (cuenta, categoría…) y fechas: mientras están abiertas no se redibuja la pantalla.
  // Si se redibuja, el celular cierra la lista o el calendario de golpe y hay que tocarlos otra vez.
  function pickerActive() {
    var ae = document.activeElement;
    if (!ae || !app || !app.contains(ae)) return false;
    if (ae.tagName === 'SELECT') return true;
    return ae.tagName === 'INPUT' && /^(date|time|datetime-local|month|week)$/i.test(ae.type || '');
  }
  function schedule() {
    if (pending || !comp) return;
    if (pickerActive()) { heldForField = true; return; }
    if (typingAt && textFieldActive()) { heldForField = true; return; }
    var wait = typingAt ? TYPING_PAUSE - (Date.now() - typingAt) : 0;
    if (wait > 0) { if (!typingTimer) typingTimer = setTimeout(function () { typingTimer = null; schedule(); }, wait); return; }
    pending = true; Promise.resolve().then(render);
  }

  function who() {
    var email = (session && session.user && session.user.email) || '';
    var local = email.split('@')[0] || '';
    var tag = local.indexOf('+') >= 0 ? local.split('+').pop() : local;
    tag = tag.replace(/[._-]+/g, ' ').trim();
    var meta = (session && session.user && session.user.user_metadata) || {};
    var name = (meta.nombre || '').trim() || (tag ? tag.charAt(0).toUpperCase() + tag.slice(1) : 'ZIL');
    return { email: email, name: name, edad: meta.edad || '' };
  }

  var lastHtml = '';
  // Si la ventanita (iframe) sigue siendo la misma, se cambia todo lo de alrededor pero la ventanita se queda quieta (no se recarga ni parpadea)
  function keepFrame(frag) {
    var nf = frag.querySelector('iframe'), of = app.querySelector('iframe');
    if (!nf || !of || nf.getAttribute('src') !== of.getAttribute('src')) return false;
    var path = [], n = nf;
    while (n && n !== frag) { var p = n.parentNode; path.unshift(Array.prototype.indexOf.call(p.childNodes, n)); n = p; }
    var o = app, m = frag;
    for (var i = 0; i < path.length; i++) {
      if (o.childNodes.length !== m.childNodes.length) return false;
      var oc = o.childNodes[path[i]], mc = m.childNodes[path[i]];
      if (!oc || !mc || oc.nodeName !== mc.nodeName) return false;
      o = oc; m = mc;
    }
    if (o !== of) return false;
    o = app; m = frag;
    for (var j = 0; j < path.length; j++) {
      var keep = path[j], newKids = Array.prototype.slice.call(m.childNodes), oldKids = Array.prototype.slice.call(o.childNodes);
      for (var k = 0; k < newKids.length; k++) if (k !== keep) o.replaceChild(newKids[k], oldKids[k]);
      var oc2 = oldKids[keep], mc2 = newKids[keep];
      if (oc2.nodeType === 1 && oc2 !== of) {
        Array.prototype.slice.call(oc2.attributes).forEach(function (at) { if (!mc2.hasAttribute(at.name)) oc2.removeAttribute(at.name); });
        Array.prototype.forEach.call(mc2.attributes, function (at) { if (oc2.getAttribute(at.name) !== at.value) oc2.setAttribute(at.name, at.value); });
      }
      o = oc2; m = mc2;
    }
    return true;
  }
  var MORPH = true; // poner false para volver a como era antes
  function render() {
    pending = false;
    if (!comp) return;
    // Cuenta cada vez que se abre una ventana nueva (sirve para abrir el Diario en hoy solo una vez por visita)
    var curSub = String(comp.state.sub || ''); if (curSub !== window.__zilLastSub) { window.__zilLastSub = curSub; window.__zilSubOpen = (window.__zilSubOpen || 0) + 1; }
    var vals = comp.renderVals();
    var w = who();
    vals.zilName = w.name; vals.zilEmail = w.email; vals.zilLogout = logout; vals.zilProfile = openProfile;
    var view = comp.state.tab + '/' + comp.state.sub;
    var focus = null, ae = document.activeElement;
    if (ae && app.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) focus = { path: pathOf(ae, app), s: ae.selectionStart, e: ae.selectionEnd };
    var scrolls = Array.prototype.map.call(app.querySelectorAll('.zs'), function (z) { return [z.scrollTop, z.scrollLeft]; });
    var calEl = app.querySelector('.zcal'), calScroll = calEl ? calEl.scrollTop : 0;
    var frag = document.createDocumentFragment();
    build(tpl, vals, frag);
    // Si hay una ventanita (iframe) abierta y la pantalla quedaría exactamente igual, no se vuelve a pintar: así no parpadea ni se recarga
    var hasFrame = !!frag.querySelector('iframe'), html = '';
    if (hasFrame) { var tmpD = document.createElement('div'); tmpD.appendChild(frag.cloneNode(true)); html = tmpD.innerHTML; }
    if (hasFrame && view === lastView && html === lastHtml && app.querySelector('iframe')) return;
    lastHtml = html;
    // Misma pantalla: se cambia solo lo que cambió (no parpadea). Pantalla nueva: se pinta de cero.
    // (Antes: if (!(hasFrame && keepFrame(frag))) app.replaceChildren(frag);)
    if (MORPH && view === lastView && app.firstChild) { morphKids(app, frag); if (comp.state.lang === 'en' && window.zilTrRun) window.zilTrRun(app); }
    else if (!(hasFrame && keepFrame(frag))) app.replaceChildren(frag);
    if (window.zilLang) window.zilLang(comp.state.lang === 'en' ? 'en' : 'es');
    if (window.zilTheme) { var thm = comp.state.theme === 'masc' ? 'masc' : 'fem'; if (window.zilTheme.mode() !== thm || !document.__ztDone) window.zilTheme.set(thm); }
    Array.prototype.forEach.call(app.querySelectorAll('textarea[data-fit]'), function (t) { var fit = function () { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }; fit(); if (!t.__fit) { t.__fit = 1; t.addEventListener('input', fit); } });
    if (view === lastView) {
      Array.prototype.forEach.call(app.querySelectorAll('.zs'), function (z, i) { if (!scrolls[i]) return; if (scrolls[i][0]) z.scrollTop = scrolls[i][0]; if (scrolls[i][1]) z.scrollLeft = scrolls[i][1]; });
      if (focus && focus.path) {
        var el = byPath(app, focus.path);
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) { el.focus({ preventScroll: true }); try { el.setSelectionRange(focus.s, focus.e); } catch (e) { /* nada */ } }
      }
    }
    // Calendario: al abrirlo (o al cambiar de vista) se va a la hora de ahora; si no, se queda donde estaba.
    var cal = app.querySelector('.zcal');
    if (cal) {
      var jumpTo = view !== lastView || comp.state.calJump;
      if (jumpTo) {
        comp.state.calJump = false;
        var tgt = document.getElementById('cal-jump');
        requestAnimationFrame(function () { if (tgt) cal.scrollTop = tgt.offsetTop; });
      } else if (calEl) cal.scrollTop = calScroll;
    }
    // Ruedas de hora (como en el iPhone): se centran en lo escogido y, al dejar de deslizar, escogen lo que quedó en el medio.
    Array.prototype.forEach.call(app.querySelectorAll('[data-wheel]'), function (w) {
      var opts = w.querySelectorAll('[role=option]'), H = 40, idx = -1;
      for (var i = 0; i < opts.length; i++) if (opts[i].getAttribute('aria-selected') === 'true') idx = i;
      if (idx >= 0) w.scrollTop = idx * H;
      if (w.__wh) return; w.__wh = 1;
      var t = null;
      w.addEventListener('scroll', function () { clearTimeout(t); t = setTimeout(function () {
        var op = w.querySelectorAll('[role=option]');
        var k = Math.max(0, Math.min(op.length - 1, Math.round(w.scrollTop / H)));
        if (op[k] && op[k].getAttribute('aria-selected') !== 'true') op[k].click();
      }, 140); }, { passive: true });
    });
    lastView = view;
  }

  // ---------- notas de voz: grabar, guardar en Supabase Storage, escuchar y borrar ----------
  var audioCache = {}, player = null;
  function storageFetch(method, path, body, type) {
    return freshSession().then(function () {
      var h = { apikey: CFG.key, Authorization: 'Bearer ' + session.access_token };
      if (type) h['Content-Type'] = type;
      return fetch(CFG.url + path, { method: method, headers: h, body: body });
    }).then(function (r) { if (!r.ok) { var e = new Error('storage ' + r.status); e.status = r.status; throw e; } return r; });
  }
  window.zilAudio = {
    upload: function (blob, ext) {
      var path = session.user.id + '/' + Date.now() + '.' + ext;
      return storageFetch('POST', '/storage/v1/object/audios/' + path, blob, blob.type || 'audio/webm').then(function () { audioCache[path] = URL.createObjectURL(blob); return path; });
    },
    play: function (path, onEnd) {
      window.zilAudio.stop();
      var get = audioCache[path] ? Promise.resolve(audioCache[path]) : storageFetch('GET', '/storage/v1/object/authenticated/audios/' + path).then(function (r) { return r.blob(); }).then(function (b) { audioCache[path] = URL.createObjectURL(b); return audioCache[path]; });
      return get.then(function (url) { player = new Audio(url); player.onended = function () { player = null; onEnd && onEnd(); }; return player.play(); });
    },
    stop: function () { if (player) { player.pause(); player = null; } },
    remove: function (path) { delete audioCache[path]; return storageFetch('DELETE', '/storage/v1/object/audios/' + path); }
  };
  // ---------- fotos: escoger, achicar, guardar en Supabase Storage (o dentro de la nota si no se puede) ----------
  var fotoCache = {};
  function fotoToCanvas(img, max) { var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, max / Math.max(w, h)); var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c; }
  window.zilFoto = {
    pick: function () { return new Promise(function (res) { var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none'; document.body.appendChild(inp);
      inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; inp.remove(); res(f || null); }); inp.click(); }); },
    // Devuelve { th: miniatura (dataURL), path: ruta en Storage } o { th, src: dataURL } si Storage no se pudo usar.
    procesar: function (file) {
      return new Promise(function (res, rej) { var u = URL.createObjectURL(file); var img = new Image(); img.onload = function () { res({ img: img, u: u }); }; img.onerror = function () { rej(new Error('img')); }; img.src = u; })
        .then(function (o) {
          var th = fotoToCanvas(o.img, 160).toDataURL('image/jpeg', 0.7); var big = fotoToCanvas(o.img, 1400);
          return new Promise(function (res) { big.toBlob(function (b) { res(b); }, 'image/jpeg', 0.8); }).then(function (blob) {
            var path = session.user.id + '/fotos/' + Date.now() + '.jpg';
            return storageFetch('POST', '/storage/v1/object/audios/' + path, blob, 'image/jpeg').then(function () { fotoCache[path] = URL.createObjectURL(blob); URL.revokeObjectURL(o.u); return { th: th, path: path }; })
              .catch(function () { var src = fotoToCanvas(o.img, 900).toDataURL('image/jpeg', 0.6); URL.revokeObjectURL(o.u); return { th: th, src: src }; });
          });
        });
    },
    url: function (f) { if (!f) return Promise.reject(new Error('sin foto')); if (f.src) return Promise.resolve(f.src); if (fotoCache[f.path]) return Promise.resolve(fotoCache[f.path]);
      return storageFetch('GET', '/storage/v1/object/authenticated/audios/' + f.path).then(function (r) { return r.blob(); }).then(function (b) { fotoCache[f.path] = URL.createObjectURL(b); return fotoCache[f.path]; }); },
    remove: function (f) { if (f && f.path) { delete fotoCache[f.path]; storageFetch('DELETE', '/storage/v1/object/audios/' + f.path).catch(function () {}); } }
  };
  window.zilRec = {
    rec: null, timer: null,
    start: function (cb) {
      if (!navigator.mediaDevices || !window.MediaRecorder) { cb.onError('Tu celular no permite grabar audio aquí.'); return; }
      var self = this;
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        var type = MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
        var rec = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
        var chunks = [], t0 = Date.now();
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          clearInterval(self.timer); self.rec = null;
          stream.getTracks().forEach(function (t) { t.stop(); });
          var mime = rec.mimeType || type || 'audio/webm';
          var blob = new Blob(chunks, { type: mime });
          var dur = Math.min(60, Math.round((Date.now() - t0) / 1000));
          if (!blob.size || dur < 1) { cb.onError('La grabación quedó vacía. Intenta otra vez.'); return; }
          cb.onDone(blob, mime.indexOf('mp4') >= 0 ? 'm4a' : 'webm', dur);
        };
        self.rec = rec;
        rec.start();
        cb.onStart();
        self.timer = setInterval(function () { var sec = Math.floor((Date.now() - t0) / 1000); cb.onTick(sec); if (sec >= 60) self.stop(); }, 500);
      }, function () { cb.onError('Necesitamos permiso para usar el micrófono. Revísalo en los ajustes de tu celular.'); });
    },
    stop: function () { if (this.rec && this.rec.state !== 'inactive') this.rec.stop(); }
  };

  // ---------- Mi perfil: ver y cambiar datos con un código al correo ----------
  function openProfile() {
    var old = document.querySelector('.zp'); if (old) old.remove();
    document.body.appendChild(document.getElementById('perfil-tpl').content.cloneNode(true));
    var $ = function (id) { return document.getElementById(id); };
    var root = document.querySelector('.zp');
    var pendingChange = null;
    function msg(t, ok) { var m = $('zp-msg'); m.textContent = t || ''; m.hidden = !t; m.className = 'zp-msg ' + (ok ? 'ok' : 'err'); if (t) m.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    function show(which) { $('zp-view').hidden = which !== 'view'; $('zp-form').hidden = which !== 'form'; $('zp-code').hidden = which !== 'code'; }
    function fillView() {
      var w = who();
      $('zp-v-nombre').textContent = w.name;
      $('zp-v-edad').textContent = w.edad ? w.edad + ' años' : '—';
      $('zp-v-email').textContent = w.email;
    }
    function close() { root.remove(); schedule(); }
    function sendCode() {
      return freshSession().then(function () { return api('/auth/v1/reauthenticate', { auth: true }); });
    }
    fillView(); show('view');
    $('zp-back').addEventListener('click', close);
    // Cada fila abre su propia ventanita para cambiar solo eso.
    root.querySelectorAll('[data-zf]').forEach(function (b) { b.addEventListener('click', function () {
      var f = b.getAttribute('data-zf');
      if (f === 'clave') { if (window.zilCambiarClave) window.zilCambiarClave(); return; }
      var w = who();
      var cfg = f === 'nombre' ? { h: 'Cambiar mi nombre', l: 'Tu nombre', v: w.name, t: 'text', ac: 'name' }
        : f === 'edad' ? { h: 'Cambiar mi edad', l: 'Tu edad', v: w.edad || '', t: 'number', ac: 'off' }
        : { h: 'Cambiar mi correo', l: 'Tu correo nuevo', v: w.email, t: 'email', ac: 'email', p: 'Te mandamos un link a tu correo nuevo para confirmarlo. Hasta que lo toques, sigues entrando con el de antes.' };
      zilVentanita(cfg, function (val, done, fail) {
        var meta = (session && session.user && session.user.user_metadata) || {}; var body;
        if (f === 'nombre') { val = val.trim(); if (!val) return fail('Escribe tu nombre.'); body = { data: { nombre: val, edad: meta.edad || '' } }; }
        else if (f === 'edad') { var n = parseInt(val, 10); if (!(n >= 1 && n <= 120)) return fail('Escribe una edad válida.'); body = { data: { nombre: meta.nombre || w.name, edad: n } }; }
        else { val = val.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val)) return fail('Revisa tu correo, parece que le falta algo.'); if (val.toLowerCase() === (w.email || '').toLowerCase()) return fail('Ese ya es tu correo.'); body = { email: val }; }
        freshSession().then(function () { return f !== 'email' ? false : api('/rest/v1/rpc/es_coach', { method: 'POST', auth: true, body: {} }).catch(function () { return false; }); }).then(function (coach) {
          // La cuenta de la coach es la misma del Centro ZIL: su correo no se cambia desde aquí.
          if (coach === true) { var e = new Error('coach'); e.coach = true; throw e; }
          return api('/auth/v1/user', { method: 'PUT', auth: true, body: body }); }).then(function (user) {
          if (user && user.id) { session.user = user; sesSave(JSON.stringify(session)); }
          fillView(); schedule();
          done(f === 'email' ? '¡Listo! 🌿 Te mandamos un correo a ' + val + '. Ábrelo y toca el link para confirmarlo. (Revisa también en spam.)' : '¡Listo! 🌿 Ya quedó guardado.');
        }, function (err) {
          var t = (err.message || '').toLowerCase();
          if (err.coach) return fail('Esta cuenta también es la de tu Centro ZIL. Si le cambias el correo aquí, también cambia allá, así que desde aquí no se puede. Para usar otro correo en tu app, crea otra cuenta desde "🌱 Nueva clienta".');
          fail(t.indexOf('already') >= 0 ? 'Ese correo ya lo usa otra cuenta.' : 'No pudimos guardarlo. ' + (err.status ? '(' + err.status + ': ' + (err.message || '') + ')' : 'Intenta otra vez.'));
        });
      });
    }); });
    $('zp-edit').addEventListener('click', function () {
      var w = who();
      $('zp-nombre').value = w.name; $('zp-edad').value = w.edad; $('zp-email').value = w.email;
      $('zp-pass').value = ''; $('zp-pass2').value = '';
      msg(''); show('form'); $('zp-nombre').focus();
    });
    $('zp-cancel').addEventListener('click', function () { msg(''); show('view'); });
    $('zp-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var w = who();
      var nombre = $('zp-nombre').value.trim();
      var edadTxt = $('zp-edad').value.trim();
      var email = $('zp-email').value.trim();
      var p1 = $('zp-pass').value, p2 = $('zp-pass2').value;
      if (!nombre) { msg('Escribe tu nombre.'); return; }
      var edad = edadTxt ? parseInt(edadTxt, 10) : '';
      if (edadTxt && (!(edad >= 1 && edad <= 120))) { msg('Escribe una edad válida.'); return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg('Revisa tu correo, parece que le falta algo.'); return; }
      if (p1 || p2) {
        if (p1.length < 6) { msg('La nueva contraseña debe tener al menos 6 caracteres.'); return; }
        if (p1 !== p2) { msg('Las dos contraseñas no son iguales.'); return; }
      }
      var change = { data: { nombre: nombre, edad: edad } };
      if (email.toLowerCase() !== (w.email || '').toLowerCase()) change.email = email;
      if (p1) change.password = p1;
      var btn = $('zp-send');
      // Solo la contraseña nueva necesita código; nombre, edad y correo se guardan directo (el correo nuevo se confirma con un link).
      if (!p1) { btn.disabled = true; btn.textContent = 'Guardando…'; saveChange(change, btn, 'Enviar código'); return; }
      btn.disabled = true; btn.textContent = 'Enviando…';
      sendCode().then(function () {
        pendingChange = change;
        $('zp-code-email').textContent = w.email; $('zp-otp').value = '';
        msg(''); show('code'); $('zp-otp').focus();
      }, function (err) {
        msg(err.status === 429 ? 'Ya pediste varios códigos. Espera unos minutos e intenta otra vez.' : 'No pudimos mandar el código. ' + (err.status ? '(' + err.status + ': ' + (err.message || '') + ')' : 'Revisa tu internet e intenta otra vez.'));
      }).then(function () { btn.disabled = false; btn.textContent = 'Enviar código'; });
    });
    $('zp-resend').addEventListener('click', function () {
      var b = $('zp-resend'); b.disabled = true;
      sendCode().then(function () { msg('Te mandamos un código nuevo.', true); }, function (err) {
        msg(err.status === 429 ? 'Espera unos minutos antes de pedir otro código.' : 'No pudimos mandar el código. Intenta otra vez.');
      }).then(function () { b.disabled = false; });
    });
    $('zp-code').addEventListener('submit', function (e) {
      e.preventDefault();
      var code = $('zp-otp').value.replace(/\s+/g, '');
      if (!code) { msg('Escribe el código que te llegó al correo.'); return; }
      var btn = $('zp-confirm'); btn.disabled = true; btn.textContent = 'Guardando…';
      saveChange(Object.assign({ nonce: code }, pendingChange), btn, 'Confirmar');
    });
    function saveChange(body, btn, label) {
      freshSession().then(function () { return api('/auth/v1/user', { method: 'PUT', auth: true, body: body }); }).then(function (user) {
        if (user && user.id) { session.user = user; sesSave(JSON.stringify(session)); }
        fillView(); show('view');
        msg(body.email ? '¡Listo! Te mandamos un correo a tu correo nuevo para confirmarlo. Ábrelo y toca el link. Hasta que lo confirmes, sigues entrando con el de antes. (Revisa también en spam.)' : '¡Listo! Tus cambios se guardaron.', true);
        pendingChange = null; schedule();
      }, function (err) {
        var t = (err.message || '').toLowerCase();
        msg(t.indexOf('nonce') >= 0 || t.indexOf('otp') >= 0 || t.indexOf('expired') >= 0 || err.status === 401
          ? 'El código no es correcto o ya venció. Revísalo o pide uno nuevo.'
          : t.indexOf('already') >= 0 ? 'Ese correo ya lo usa otra cuenta.'
          : t.indexOf('password') >= 0 ? 'Esa contraseña no se puede usar. Prueba con otra diferente.'
          : 'No pudimos guardar los cambios. ' + (err.status ? '(' + err.status + ': ' + (err.message || '') + ')' : 'Intenta otra vez.'));
      }).then(function () { btn.disabled = false; btn.textContent = label; });
    }
  }

  function olvide(email0) {
    var old = document.getElementById('zil-olv'); if (old) old.remove();
    var en = document.documentElement.getAttribute('data-lang') === 'en';
    var inp = 'border:2px solid #E2D2BC;border-radius:14px;background:#FFFDF9;min-height:50px;padding:0 14px;font-size:16px;color:#33241B;font-family:inherit;width:100%;box-sizing:border-box';
    var lab = 'font-size:14px;font-weight:600;color:#5B4739;margin-top:6px';
    var main = 'margin-top:10px;border:0;border-radius:999px;background:#9C4A2F;color:#fff;font-weight:700;font-size:17px;min-height:52px;font-family:inherit';
    var p0 = 'margin:0;font-size:15px;line-height:1.45;color:#33241B';
    var w = document.createElement('div'); w.id = 'zil-olv';
    w.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(46,32,22,.45);display:flex;align-items:center;justify-content:center;padding:18px;overflow-y:auto;box-sizing:border-box';
    w.innerHTML = '<style>#zil-olv [hidden]{display:none!important}</style><div role="dialog" aria-modal="true" aria-labelledby="zo-h" style="position:relative;width:100%;max-width:380px;margin:auto;background:#FBF6EE;border-radius:26px;padding:58px 20px 18px;display:flex;flex-direction:column;gap:8px;box-shadow:0 18px 40px rgba(46,32,22,.3);box-sizing:border-box;font-family:Outfit,system-ui,sans-serif">'
      + '<button type="button" data-x style="position:absolute;top:12px;left:12px;border:0;border-radius:999px;background:#EFE4D4;color:#5B4739;min-height:38px;padding:0 14px;font-weight:700;font-size:14px;font-family:inherit">‹ Volver</button>'
      + '<h2 id="zo-h" style="margin:0;font-family:\'DM Serif Display\',Georgia,serif;font-weight:400;font-size:28px;color:#33241B">Olvidé mi contraseña 🔑</h2>'
      + '<form data-s="1" novalidate style="display:flex;flex-direction:column;gap:8px"><p style="' + p0 + '">Escribe tu correo y te mandamos un código para crear una contraseña nueva.</p>'
      + '<label for="zo-m" style="' + lab + '">Correo</label><input id="zo-m" type="email" autocomplete="username" autocapitalize="off" spellcheck="false" style="' + inp + '">'
      + '<button type="submit" style="' + main + '">Mandarme el código</button></form>'
      + '<form data-s="2" hidden novalidate style="display:flex;flex-direction:column;gap:8px"><p style="' + p0 + '">Te mandamos un código a <b data-m></b>. Escríbelo aquí.</p>'
      + '<label for="zo-c" style="' + lab + '">Código</label><input id="zo-c" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456" style="' + inp + '">'
      + '<button type="submit" style="' + main + '">Seguir</button><p style="margin:0;text-align:center;color:#8A7563;font-size:14px">Si no lo ves, revisa en spam o promociones.</p></form>'
      + '<form data-s="3" hidden novalidate style="display:flex;flex-direction:column;gap:8px"><p style="' + p0 + '">Escribe tu contraseña nueva dos veces. Mínimo 8 letras o números.</p>'
      + '<label for="zo-a" style="' + lab + '">Contraseña nueva</label><input id="zo-a" type="password" autocomplete="new-password" style="' + inp + '">'
      + '<label for="zo-b" style="' + lab + '">Escríbela otra vez</label><input id="zo-b" type="password" autocomplete="new-password" style="' + inp + '">'
      + '<button type="submit" style="' + main + '">Guardar</button></form>'
      + '<div data-s="4" hidden style="display:flex;flex-direction:column;gap:12px"><p style="' + p0 + ';font-size:16px">¡Listo! 🌿 Tu contraseña cambió. Ahora entra con tu correo y tu contraseña nueva.</p>'
      + '<button type="button" data-x style="' + main.replace('#9C4A2F', '#6B7043') + '">Volver a iniciar sesión</button></div>'
      + '<p data-e role="alert" hidden style="margin:0;border-radius:12px;background:#F8E1D8;color:#8A2F1C;padding:10px 12px;font-size:14px;font-weight:600"></p></div>';
    document.body.appendChild(w);
    var q = function (sel) { return w.querySelector(sel); };
    var e = q('[data-e]'), mail = '', tok = null;
    function err(t) { e.textContent = t || ''; e.hidden = !t; }
    function step(n) { w.querySelectorAll('[data-s]').forEach(function (x) { x.hidden = x.getAttribute('data-s') !== String(n); }); err(''); var f = q('[data-s="' + n + '"] input, [data-s="' + n + '"] button'); if (f) setTimeout(function () { f.focus(); }, 30); }
    function busy(f, on, t) { var b = f.querySelector('button[type=submit]'); b.disabled = on; if (t) b.textContent = t; }
    function close() { if (tok) api('/auth/v1/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + tok } }).catch(function () {}); w.remove(); var le = document.getElementById('login-email'); if (le && mail) le.value = mail; var lp = document.getElementById('login-pass'); if (lp) { lp.value = ''; lp.focus(); } }
    w.querySelectorAll('[data-x]').forEach(function (b) { b.onclick = close; });
    w.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') close(); });
    function why(x) { if (x && /signups? not allowed|user not found/i.test(x.message || '')) return 'No encontramos ninguna cuenta con ese correo. Revisa que esté bien escrito o usa el correo con el que entras.'; return x && x.status === 429 ? 'Ya pediste varios códigos. Espera unos minutos e intenta otra vez.' : (x && x.status ? '(' + x.status + ': ' + (x.message || '') + ')' : 'Revisa tu internet e intenta otra vez.'); }
    q('#zo-m').value = email0;
    q('[data-s="1"]').onsubmit = function (ev) { ev.preventDefault(); var f = this; var m = q('#zo-m').value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return err('Revisa tu correo, parece que le falta algo.');
      busy(f, true, 'Mandando…'); api('/auth/v1/otp', { method: 'POST', body: { email: m, create_user: false } }).then(function () { mail = m; q('[data-m]').textContent = m; step(2); }, function (x) { var t = why(x); err(/^No encontramos/.test(t) ? t : 'No pudimos mandar el código. ' + t); }).then(function () { busy(f, false, 'Mandarme el código'); }); };
    q('[data-s="2"]').onsubmit = function (ev) { ev.preventDefault(); var f = this; var c = q('#zo-c').value.replace(/\s+/g, '');
      if (!c) return err('Escribe el código que te llegó.');
      busy(f, true, 'Revisando…'); api('/auth/v1/verify', { method: 'POST', body: { type: 'email', email: mail, token: c } }).then(function (d) { tok = d && d.access_token; step(3); }, function () { err('El código no es correcto o ya venció. Revísalo o vuelve atrás y pide otro.'); }).then(function () { busy(f, false, 'Seguir'); }); };
    q('[data-s="3"]').onsubmit = function (ev) { ev.preventDefault(); var f = this; var a = q('#zo-a').value, b = q('#zo-b').value;
      if (a.length < 8) return err('Necesita mínimo 8 letras o números.'); if (a !== b) return err('Las dos contraseñas no son iguales.');
      busy(f, true, 'Guardando…'); api('/auth/v1/user', { method: 'PUT', headers: { Authorization: 'Bearer ' + tok }, body: { password: a } }).then(function () { step(4); }, function (x) { var m = String(x && x.message || ''); err(/different from the old|same/i.test(m) ? 'Tiene que ser distinta a la que tenías.' : 'No pudimos guardarla. ' + why(x)); }).then(function () { busy(f, false, 'Guardar'); }); };
    step(1);
  }

  // ---------- pantalla de inicio de sesión ----------
  function showLogin(msg) {
    comp = null;
    app.innerHTML = '';
    var box = document.getElementById('login-tpl').content.cloneNode(true);
    app.appendChild(box);
    var form = document.getElementById('login-form');
    var err = document.getElementById('login-err');
    var btn = document.getElementById('login-btn');
    if (msg) { err.textContent = msg; err.hidden = false; }
    // Olvidé mi contraseña: correo → código → contraseña nueva → volver a entrar.
    document.getElementById('login-forgot').addEventListener('click', function () { olvide((document.getElementById('login-email') || {}).value || ''); });
    // Entrar en dos pasos: contraseña y después un código que llega al correo.
    var $l = function (id) { return document.getElementById(id); };
    var pend = null;
    function showErr(t) { var e0 = pend ? $l('login-cerr') : err; err.hidden = true; $l('login-cerr').hidden = true; e0.textContent = t; e0.hidden = !t; }
    function sendCode(em) { return api('/auth/v1/otp', { method: 'POST', body: { email: em, create_user: false } }); }
    function back() { pend = null; $l('login-code').hidden = true; btn.hidden = false; $l('login-email').readOnly = false; $l('login-pass').readOnly = false; $l('login-pass').value = ''; showErr(''); }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      showErr('');
      if (pend) {
        var code = $l('login-otp').value.replace(/\s+/g, ''), cb = $l('login-cbtn');
        if (!/^\d{6,10}$/.test(code)) { showErr('Escribe el código que te llegó al correo (solo números).'); return; }
        cb.disabled = true; cb.textContent = 'Entrando…';
        api('/auth/v1/verify', { method: 'POST', body: { type: 'email', email: pend, token: code } }).then(function (d) { var rm = $l('login-rem'); lsSet(REM_KEY, rm && !rm.checked ? '0' : '1'); keepSession(d); openApp(); }, function (e3) {
          cb.disabled = false; cb.textContent = 'Entrar';
          showErr(e3.status === 400 || e3.status === 401 || e3.status === 403 ? 'Ese código no sirve o ya se venció. Revísalo o pide otro.' : 'No pudimos conectar. Revisa tu internet e intenta otra vez.');
        });
        return;
      }
      var email = $l('login-email').value.trim();
      var pass = $l('login-pass').value;
      if (!email || !pass) { showErr('Escribe tu correo y tu contraseña.'); return; }
      btn.disabled = true; btn.textContent = 'Revisando…';
      api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: email, password: pass } }).then(function (d) {
        api('/auth/v1/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + d.access_token } }).catch(function () {});
        return sendCode(email).then(function () {
          pend = email; btn.disabled = false; btn.textContent = 'Entrar'; btn.hidden = true;
          $l('login-email').readOnly = true; $l('login-pass').readOnly = true;
          $l('login-cmail').textContent = email; $l('login-otp').value = ''; $l('login-code').hidden = false; setTimeout(function () { $l('login-otp').focus(); }, 30);
        });
      }).catch(function (e2) {
        btn.disabled = false; btn.textContent = 'Entrar';
        showErr(e2.status === 400 || e2.status === 401 ? 'El correo o la contraseña no coinciden. Revísalos e intenta otra vez.' : e2.status === 429 ? 'Espera un minuto y vuelve a intentar.' : e2.status ? 'No pudimos mandarte el código. Intenta otra vez en un momento.' : 'No pudimos conectar. Revisa tu internet e intenta otra vez.');
      });
    });
    $l('login-back').addEventListener('click', back);
    $l('login-resend').addEventListener('click', function () {
      if (!pend) return; var b = $l('login-resend'); b.disabled = true;
      sendCode(pend).then(function () { showErr('Te mandamos otro código.'); }, function (e4) { showErr(e4.status === 429 ? 'Espera un minuto antes de pedir otro código.' : 'No se pudo mandar. Intenta otra vez.'); })
        .then(function () { setTimeout(function () { b.disabled = false; }, 30000); });
    });
  }

  // Candados que pone la coach desde su panel (tabla clientas). Si no hay, la app usa los de siempre.
  var CAND_PREFIX = 'metodo-zil-candados-';
  function loadCandados() {
    if (!session) return;
    var uid = session.user.id;
    var SELC = 'candados,cerradas,metodo_inicio,metodo_ajuste,abiertas_a_mano,cerradas_a_mano';
    freshSession().then(function () { return api('/rest/v1/clientas?select=' + SELC + '&user_id=eq.' + uid, { auth: true }).catch(function () { return api('/rest/v1/clientas?select=candados&user_id=eq.' + uid, { auth: true }); }); }).then(function (rows) {
      if (!session || session.user.id !== uid) return;
      var r = rows && rows[0] ? rows[0] : null;
      var c = r ? (r.candados || {}) : null;
      window.zilCandados = c;
      if (c) lsSet(CAND_PREFIX + uid, JSON.stringify(c)); else lsDel(CAND_PREFIX + uid);
      // Herramientas cerradas por la coach desde el Centro ZIL (y el Método ZIL de 8 semanas)
      window.zilCoach = r ? { cerradas: r.cerradas || [], metodo_inicio: r.metodo_inicio || null, metodo_ajuste: r.metodo_ajuste || 0, abiertas_a_mano: r.abiertas_a_mano || [], cerradas_a_mano: r.cerradas_a_mano || [] } : null;
      if (window.zilCoach) lsSet(CAND_PREFIX + 'h-' + uid, JSON.stringify(window.zilCoach)); else lsDel(CAND_PREFIX + 'h-' + uid);
      schedule();
    }).catch(function () { /* sin internet o sin tabla: se queda como está */ });
  }

  function openApp() {
    app.innerHTML = '<div class="zil-loading">Cargando tu espacio…</div>';
    var uid = session.user.id;
    try { window.zilCandados = JSON.parse(lsGet(CAND_PREFIX + uid) || 'null'); } catch (e) { window.zilCandados = null; }
    try { window.zilCoach = JSON.parse(lsGet(CAND_PREFIX + 'h-' + uid) || 'null'); } catch (e) { window.zilCoach = null; }
    loadCandados();
    var cached = null; try { cached = JSON.parse(lsGet(CACHE_PREFIX + uid) || 'null'); } catch (e) { cached = null; }
    loadRemote().then(function (remote) { start(remote || cached, !remote && !cached); }, function (e) {
      if (e.status === 401 || e.status === 400) { logout(true); return; }
      start(cached, !cached, true);   // sin internet: no se manda nada a la nube hasta que la usuaria cambie algo
      setStatus('Sin conexión: verás tu último progreso guardado.');
    });
  }
  // Cuentas de ejemplo de una cuenta nueva (nombres de bancos comunes, no los de ZIL).
  // Movimientos de ejemplo: [tipo, monto, descripción, categoría, día del mes, cuenta, modo]
  var EJ_FIN = [['i', 5000, 'Salario', 'Trabajo', 1, 'a00'], ['i', 1000, 'Trabajo extra', 'Extra', 15, 'a02'],
    ['g', 800, 'Renta', 'Casa', 1, 'a00'], ['g', 85, 'Luz', 'Casa', 5, 'a00'], ['g', 45, 'Celular', 'Casa', 8, 'a02'], ['g', 150, 'Supermercado', 'Comida', 10, 'a00'], ['g', 10, 'Café', 'Comida', 12, 'a02'],
    ['v', 500, 'Fondo de emergencia', 'Emergencias', 2, 'a01', 'guarde'], ['d', 300, 'Bank of America Credit Card', 'Tarjeta', 3, 'a03', 'debo']];
  var STARTER_ACCTS = [['Wells Fargo Checking', 'banco'], ['Wells Fargo Savings', 'ahorro'], ['Bank of America', 'banco'], ['Bank of America Credit Card', 'credito']];
  function start(data, isNew, offline) {
    comp = new Comp({});
    // Cuenta nueva: empieza con ejemplos para que vea cómo funciona, y un botón para borrarlos (sale una sola vez).
    // Antes: if (isNew) Object.assign(comp.state, JSON.parse(JSON.stringify(CLEAN)));
    if (isNew) comp.state.ejemplos = true;
    if (data) Object.assign(comp.state, data);
    // Cuentas que ya no tienen ejemplos (o de antes): no se les ponen los días ni la Visión de ejemplo.
    if (data && !comp.state.ejemplos) { if (!('blessedLog' in data)) comp.state.blessedLog = {}; if (!('yoExtra' in data)) delete comp.state.yoExtra; }
    // Cuentas que todavía tienen los ejemplos: se llenan los ejemplos nuevos donde esté vacío.
    if (comp.state.ejemplos && window.__zilEj) {
      var EJ = window.__zilEj, st = comp.state, ch = false;
      if (!st.blessedLog || !Object.keys(st.blessedLog).length) { st.blessedLog = EJ.BLESSED(); ch = true; }
      var yx = st.yoExtra || {}, dy = EJ.YX();
      if (!(yx.vision || []).length || !(yx.bucket || []).length || !(yx.recuerdos || []).length || !(yx.viajes || []).length) { st.yoExtra = Object.assign({}, dy, yx, { vision: (yx.vision || []).length ? yx.vision : dy.vision, bucket: (yx.bucket || []).length ? yx.bucket : dy.bucket, recuerdos: (yx.recuerdos || []).length ? yx.recuerdos : dy.recuerdos, viajes: (yx.viajes || []).length ? yx.viajes : dy.viajes }); ch = true; }
      var NT = (st.lists && st.lists.notas) || [];
      // Notas de ejemplo: si todavía no están, se agregan (y se quita la nota de ejemplo vieja). Lo que ella escribió se queda.
      if (!NT.some(function (x) { return x && x.ej; })) { st.lists = Object.assign({}, st.lists, { notas: NT.filter(function (x) { return !(x && x.t === 'Preguntarle a mi coach cómo planear las comidas de la semana'); }).concat(new Comp({}).state.lists.notas) }); ch = true; }
      if (ch && data) setTimeout(function () { save(comp.state, ['blessedLog', 'yoExtra', 'lists']); }, 0);
    }
    lastView = '';
    render();
    if (isNew && !offline) save(comp.state);
    // Cuentas para empezar (se pueden editar, eliminar o agregar más). Solo si nunca se han puesto.
    if (!Array.isArray(comp.state.finAccts) && !(offline && !data)) {
      var t = new Date(), hoy = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
      // Antes: Chime Checking, Chime Savings, Chase, Capital One.
      comp.state.finAccts = STARTER_ACCTS
        .map(function (a, i) { return { id: 'a0' + i, name: a[0], tipo: a[1], inicial: 0, desde: hoy }; });
      save(comp.state, ['finAccts']); render();
    } else if (Array.isArray(comp.state.finAccts)) {
      // Cuentas de ejemplo viejas que nadie ha cambiado: se les pone el nombre nuevo. Si ella las editó, no se tocan.
      var OLD = ['Chime Checking', 'Chime Savings', 'Chase', 'Capital One'], ch = false;
      comp.state.finAccts.forEach(function (a) { var i = OLD.indexOf(a && a.name); if (i >= 0 && a.id === 'a0' + i && !a.inicial) { a.name = STARTER_ACCTS[i][0]; ch = true; } });
      if (ch) { save(comp.state, ['finAccts']); render(); }
    }
    // Finanzas de ejemplo (cuentas nuevas con ejemplos): ingresos, gastos (renta, luz, celular…), ahorro y deuda en las cuentas de ejemplo.
    if (comp.state.ejemplos && !(comp.state.fin || []).length && (comp.state.finAccts || []).some(function (a) { return a.id === 'a00'; })) {
      var t2 = new Date(), ym = t2.getFullYear() + '-' + String(t2.getMonth() + 1).padStart(2, '0') + '-', dd = function (n) { return ym + String(Math.min(n, t2.getDate())).padStart(2, '0'); };
      comp.state.fin = EJ_FIN.map(function (x, i) { var o = { id: 'ejf' + i, pc: 1, ej: 1, tipo: x[0], monto: x[1], desc: x[2], cat: x[3], fecha: dd(x[4]), acct: x[5] }; if (x[6]) o.mov = x[6]; return o; });
      save(comp.state, ['fin']); render();
    }
    if (pendingOpen) { var po = pendingOpen; pendingOpen = null; window.zilOpenAlert(po.d, po.h, po.m); }
    if (pendingInv) { pendingInv = false; setTimeout(function () { if (window.zilOpenInv) window.zilOpenInv(); }, 0); }
  }
  function logout(expired) {
    flush();
    var s = session;
    session = null; comp = null;
    sesDel();
    window.zilCandados = null; window.zilCoach = null;
    if (s && !expired) api('/auth/v1/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + s.access_token } }).catch(function () {});
    showLogin(expired === true ? 'Tu sesión terminó. Entra otra vez, por favor.' : '');
  }

  // Al tocar una notificación: abrir el calendario en el día y la hora de esa alerta.
  var pendingOpen = null;
  try { var qs = new URLSearchParams(location.search); if (/^\d{4}-\d{2}-\d{2}$/.test(qs.get('zd') || '')) pendingOpen = { d: qs.get('zd'), h: +qs.get('zh') || 0, m: +qs.get('zm') || 0 }; } catch (e) { pendingOpen = null; }
  var pendingInv = /[?&]inv=1/.test(location.search);
  if (pendingOpen || pendingInv) { try { history.replaceState(null, '', location.pathname); } catch (e) { /* nada */ } }
  // Asistente de voz: manda lo dicho a /api/ia con la sesión al día. Devuelve { ok, status, data }.
  window.zilIA = function (texto, contexto) {
    return freshSession().then(function (ses) {
      return fetch('/api/ia', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + ses.access_token }, body: JSON.stringify({ texto: texto, contexto: contexto }) })
        .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d || {} }; }); });
    }).catch(function () { return { ok: false, status: 0, data: {} }; });
  };
  // Ordenar con el dedo: mantén presionado algo con data-reorder-id y arrástralo a otro lugar de su lista.
  // data-reorder-key dice qué lista del estado se reordena (por ejemplo finAccts).
  (function () {
    var HOLD = 450, hold = null, drag = null, startX = 0, startY = 0, skipClick = false;
    function items(el) { return Array.prototype.filter.call(el.parentNode.children, function (x) { return x.hasAttribute('data-reorder-id'); }); }
    function clear() { if (hold) { clearTimeout(hold.t); hold = null; } }
    function targetAt(x, y) {
      if (!drag.el.isConnected) return null;
      var best = null; items(drag.el).forEach(function (it) { if (it === drag.el) return; var r = it.getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) best = it; });
      return best;
    }
    function mark(t) { if (drag.over && drag.over !== t) drag.over.style.outline = drag.overOutline; if (t && drag.over !== t) { drag.overOutline = t.style.outline; t.style.outline = '3px dashed #C9973B'; } drag.over = t; }
    function start(el) {
      drag = { el: el, over: null, overOutline: '', tr: el.style.transform, z: el.style.zIndex, sh: el.style.boxShadow, pos: el.style.position };
      el.style.position = 'relative'; el.style.zIndex = '50'; el.style.boxShadow = '0 10px 24px rgba(51,36,27,0.30)'; el.style.transform = 'scale(1.05)';
      try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) { /* nada */ }
    }
    function end(drop) {
      if (!drag) return; var d = drag; drag = null; var t = d.over;
      if (t) t.style.outline = d.overOutline;
      d.el.style.transform = d.tr; d.el.style.zIndex = d.z; d.el.style.boxShadow = d.sh; d.el.style.position = d.pos;
      skipClick = true; setTimeout(function () { skipClick = false; }, 400);
      if (!drop || !t || !comp) return;
      var key = d.el.getAttribute('data-reorder-key'), from = d.el.getAttribute('data-reorder-id'), to = t.getAttribute('data-reorder-id');
      var L = (comp.state[key] || []).slice(); var i = L.findIndex(function (x) { return x && x.id === from; }), j = L.findIndex(function (x) { return x && x.id === to; });
      if (i < 0 || j < 0) return; var moved = L.splice(i, 1)[0]; L.splice(j, 0, moved);
      var patch = {}; patch[key] = L; comp.setState(patch);
    }
    document.addEventListener('pointerdown', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-reorder-id]') : null; if (!el || (e.pointerType === 'mouse' && e.button !== 0)) return;
      clear(); startX = e.clientX; startY = e.clientY; hold = { t: setTimeout(function () { hold = null; start(el); }, HOLD) };
    }, true);
    document.addEventListener('pointermove', function (e) {
      if (hold && (Math.abs(e.clientX - startX) > 8 || Math.abs(e.clientY - startY) > 8)) clear();
      if (!drag) return;
      drag.el.style.transform = 'translate(' + (e.clientX - startX) + 'px,' + (e.clientY - startY) + 'px) scale(1.05)';
      mark(targetAt(e.clientX, e.clientY));
    }, true);
    document.addEventListener('pointerup', function () { clear(); if (drag) end(true); }, true);
    document.addEventListener('pointercancel', function () { clear(); if (drag) end(false); }, true);
    document.addEventListener('touchmove', function (e) { if (drag) e.preventDefault(); }, { passive: false, capture: true });
    document.addEventListener('contextmenu', function (e) { if (e.target && e.target.closest && e.target.closest('[data-reorder-id]')) e.preventDefault(); }, true);
    document.addEventListener('click', function (e) { if (skipClick) { skipClick = false; e.stopPropagation(); e.preventDefault(); } }, true);
  })();
  window.zilOpenInv = function () {
    if (!comp) return; Object.assign(comp.state, { tab: 'cuenta', sub: 'inventario', invFilter: 'list', invEdit: null }); lastView = ''; render();
  };
  window.zilOpenAlert = function (d, h, m) {
    if (!comp) { pendingOpen = { d: d, h: h, m: m }; return; }
    Object.assign(comp.state, { tab: 'calendario', sub: null, calView: 'dia', calDate: d, calForm: null, calJump: true, calFocusSlot: (h || 0) * 2 + ((m || 0) >= 30 ? 1 : 0) });
    lastView = ''; render();
  };
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) { var o = e.data && e.data.zilOpen; if (o && o.d) window.zilOpenAlert(o.d, o.h, o.m); if (e.data && e.data.zilInv && window.zilOpenInv) window.zilOpenInv(); });

  window.startZil = function (Component) {
    Comp = Component;
    app = document.getElementById('app');
    tpl = document.getElementById('tpl').content;
    statusEl = document.getElementById('zil-status');
    app.addEventListener('focusout', function () {
      if (!heldForField) return;
      // Un poquito después, para que si tocaste un botón, el toque llegue antes de redibujar.
      setTimeout(function () { if (!heldForField || textFieldActive() || pickerActive()) return; heldForField = false; typingAt = 0; schedule(); }, 220);
    });
    try { session = JSON.parse(sesLoad() || 'null'); } catch (e) { session = null; }
    if (session && session.user) openApp(); else showLogin();
    var day = new Date().toDateString();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) schedule(); });
    setInterval(function () { var d = new Date().toDateString(); if (d !== day) { day = d; schedule(); } }, 60000);
    // Borrar los ejemplos de una cuenta nueva: quita solo lo que sigue igual al ejemplo; lo que ella escribió se queda.
    window.zilBorrarEjemplos = function () {
      if (!comp) return;
      var demo = new Comp({}).state, patch = { ejemplos: false };
      function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
      function strip(d, c, cl) {
        if (eq(d, c)) return cl === undefined ? undefined : JSON.parse(JSON.stringify(cl));
        if (Array.isArray(c) && Array.isArray(d)) return c.filter(function (x) { return !d.some(function (y) { return eq(x, y); }); });
        if (c && d && typeof c === 'object' && typeof d === 'object' && !Array.isArray(c)) {
          var o = {}; Object.keys(c).forEach(function (k) { if (k in d) { var v = strip(d[k], c[k], cl ? cl[k] : undefined); if (v !== undefined) o[k] = v; } else o[k] = c[k]; });
          if (cl) Object.keys(cl).forEach(function (k) { if (!(k in o)) o[k] = JSON.parse(JSON.stringify(cl[k])); });
          return o;
        }
        return c;
      }
      Object.keys(CLEAN).forEach(function (k) { var v = strip(demo[k], comp.state[k], CLEAN[k]); patch[k] = v === undefined ? JSON.parse(JSON.stringify(CLEAN[k])) : v; });
      // Notas de ejemplo: llevan fecha, así que se quitan por su texto (si ella las cambió, se quedan).
      var ejT = ((demo.lists || {}).notas || []).map(function (x) { return x.t; });
      if (patch.lists && Array.isArray(patch.lists.notas)) patch.lists.notas = patch.lists.notas.filter(function (x) { return !(x && x.ej && ejT.indexOf(x.t) >= 0); });
      // Finanzas de ejemplo: se quitan los movimientos de ejemplo.
      patch.fin = (comp.state.fin || []).filter(function (f) { return !(f && f.ej); });
      // Mi 2027 de ejemplo: se quitan las metas de ejemplo que no cambió.
      var M27 = comp.state.mapa2027;
      if (M27 && M27.ej) { var GT = ['Caminar 30 minutos', 'Comer más verduras', 'Dormir 7 horas', 'Fondo de emergencia', 'Tomar un curso en línea', 'Organizar mis finanzas', 'Cena en familia los domingos', 'Llamar a mi mamá cada semana', 'Una salida al mes con amigas', 'Leer 12 libros', 'Meditar 5 minutos al día', 'Aprender algo nuevo'];
        var nm = Object.assign({}, M27); delete nm.ej; ['salud', 'prof', 'rel', 'crec'].forEach(function (a) { nm[a] = (M27[a] || []).filter(function (it) { return !(it && GT.indexOf(it.t) >= 0 && !it.st); }); }); patch.mapa2027 = nm; }
      // Días bendecidos, Visión y Lista de sueños de ejemplo: se quitan si siguen iguales.
      var EJ = window.__zilEj;
      if (EJ) {
        var bl = Object.assign({}, comp.state.blessedLog || {}), blT = EJ.BL.map(function (x) { return JSON.stringify(x); });
        Object.keys(bl).forEach(function (k) { if (blT.indexOf(JSON.stringify(bl[k])) >= 0) delete bl[k]; });
        patch.blessedLog = bl;
        var yx = comp.state.yoExtra, dy = EJ.YX();
        if (yx) {
          var vT = dy.vision.map(function (x) { return x.foto.src; }), bT = dy.bucket.map(function (x) { return x.t; });
          patch.yoExtra = Object.assign({}, yx, {
            vision: (yx.vision || []).filter(function (x) { return !(x && x.ej && x.foto && vT.indexOf(x.foto.src) >= 0); }),
            bucket: (yx.bucket || []).filter(function (x) { return !(x && x.ej && !x.d && bT.indexOf(x.t) >= 0); }),
            recuerdos: (yx.recuerdos || []).filter(function (x) { return !(x && x.ej && dy.recuerdos.some(function (y) { return y.t === x.t; })); }),
            viajes: (yx.viajes || []).filter(function (x) { return !(x && x.ej && dy.viajes.some(function (y) { return y.dest === x.dest; })); })
          });
        }
      }
      comp.setState(patch);
    };
    // Cambiar contraseña: ventanita con la nueva dos veces. Usa la sesión que ya tiene (PUT /auth/v1/user).
    // Ventanita genérica para cambiar un dato (estilo ZIL, con Volver en la esquina).
    window.zilVentanita = function (c, onSave) {
      var old = document.getElementById('zil-vent'); if (old) old.remove();
      var inp = 'border:2px solid #E2D2BC;border-radius:14px;background:#FFFDF9;min-height:50px;padding:0 14px;font-size:16px;color:#33241B;font-family:inherit;width:100%;box-sizing:border-box';
      var w = document.createElement('div'); w.id = 'zil-vent';
      w.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(46,32,22,.45);display:flex;align-items:center;justify-content:center;padding:18px;overflow-y:auto;box-sizing:border-box';
      w.innerHTML = '<style>#zil-vent [hidden],#zil-clave [hidden]{display:none!important}</style><form novalidate role="dialog" aria-modal="true" aria-labelledby="zv-h" style="position:relative;width:100%;max-width:380px;margin:auto;background:#FBF6EE;border-radius:26px;padding:58px 20px 18px;display:flex;flex-direction:column;gap:8px;box-shadow:0 18px 40px rgba(46,32,22,.3);box-sizing:border-box;font-family:Outfit,system-ui,sans-serif">'
        + '<button type="button" data-x style="position:absolute;top:12px;left:12px;border:0;border-radius:999px;background:#EFE4D4;color:#5B4739;min-height:38px;padding:0 14px;font-weight:700;font-size:14px;font-family:inherit">‹ Volver</button>'
        + '<h2 id="zv-h" style="margin:0;font-family:\'DM Serif Display\',Georgia,serif;font-weight:400;font-size:28px;color:#33241B"></h2>'
        + '<div data-f style="display:flex;flex-direction:column;gap:8px"><p data-p hidden style="margin:0;font-size:14px;line-height:1.45;color:#6E5A4B"></p>'
        + '<label for="zv-i" style="font-size:14px;font-weight:600;color:#5B4739;margin-top:6px"></label><input id="zv-i" style="' + inp + '">'
        + '<p data-e role="alert" hidden style="margin:0;border-radius:12px;background:#F8E1D8;color:#8A2F1C;padding:10px 12px;font-size:14px;font-weight:600"></p>'
        + '<button type="submit" style="margin-top:10px;border:0;border-radius:999px;background:#9C4A2F;color:#fff;font-weight:700;font-size:17px;min-height:52px;font-family:inherit">Guardar</button></div>'
        + '<div data-ok hidden style="display:flex;flex-direction:column;gap:12px"><p data-okt style="margin:0;font-size:16px;line-height:1.45;color:#33241B"></p>'
        + '<button type="button" data-x style="border:0;border-radius:999px;background:#6B7043;color:#fff;font-weight:700;font-size:17px;min-height:52px;font-family:inherit">Cerrar</button></div></form>';
      document.body.appendChild(w);
      w.querySelector('#zv-h').textContent = c.h; w.querySelector('label').textContent = c.l;
      var i = w.querySelector('#zv-i'); i.type = c.t; i.autocomplete = c.ac; i.value = c.v; if (c.t === 'number') { i.inputMode = 'numeric'; i.min = 1; i.max = 120; } if (c.t === 'email') { i.autocapitalize = 'off'; i.spellcheck = false; }
      if (c.p) { var pp = w.querySelector('[data-p]'); pp.textContent = c.p; pp.hidden = false; }
      var e = w.querySelector('[data-e]'), btn = w.querySelector('button[type=submit]');
      function close() { w.remove(); }
      w.querySelectorAll('[data-x]').forEach(function (b) { b.onclick = close; });
      w.addEventListener('click', function (ev) { if (ev.target === w) close(); });
      w.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') close(); });
      w.querySelector('form').onsubmit = function (ev) {
        ev.preventDefault(); e.hidden = true; btn.disabled = true; btn.textContent = 'Guardando…';
        onSave(i.value, function (okT) { w.querySelector('[data-f]').hidden = true; w.querySelector('[data-okt]').textContent = okT; w.querySelector('[data-ok]').hidden = false; w.querySelector('[data-ok] button').focus(); },
          function (t) { e.textContent = t; e.hidden = false; btn.disabled = false; btn.textContent = 'Guardar'; });
      };
      setTimeout(function () { i.focus(); i.select && c.t !== 'number' && i.select(); }, 30);
    };
    window.zilCambiarClave = function () {
      var old = document.getElementById('zil-clave'); if (old) old.remove();
      var en = document.documentElement.getAttribute('data-lang') === 'en' || (comp && comp.state && comp.state.lang === 'en');
      var T = en ? { h: 'Change my password 🔐', p: 'Write your new password twice. At least 8 characters.', a: 'New password', b: 'Write it again', s: 'Save new password', c: 'Cancel', e1: 'It needs at least 8 characters.', e2: 'The two passwords are not the same.', ok: 'Done! 🌿 Your password was changed. Next time, log in with the new one.', cl: 'Close', bad: 'We could not change it: ' }
        : { h: 'Cambiar mi contraseña 🔐', p: 'Escribe tu contraseña nueva dos veces. Mínimo 8 letras o números.', a: 'Contraseña nueva', b: 'Escríbela otra vez', s: 'Guardar contraseña nueva', c: 'Cancelar', e1: 'Necesita mínimo 8 letras o números.', e2: 'Las dos contraseñas no son iguales.', ok: '¡Listo! 🌿 Tu contraseña cambió. La próxima vez entra con la nueva.', cl: 'Cerrar', bad: 'No pudimos cambiarla: ' };
      var inp = 'border:2px solid #E2D2BC;border-radius:14px;background:#FFFDF9;min-height:50px;padding:0 14px;font-size:16px;color:#33241B;font-family:inherit;width:100%;box-sizing:border-box';
      var lab = 'font-size:14px;font-weight:600;color:#5B4739;margin-top:6px';
      var w = document.createElement('div'); w.id = 'zil-clave';
      w.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(46,32,22,.45);display:flex;align-items:center;justify-content:center;padding:18px;overflow-y:auto;box-sizing:border-box';
      w.innerHTML = '<style>#zil-vent [hidden],#zil-clave [hidden]{display:none!important}</style><form novalidate role="dialog" aria-modal="true" aria-labelledby="zc-h" style="position:relative;width:100%;max-width:380px;margin:auto;background:#FBF6EE;border-radius:26px;padding:58px 20px 18px;display:flex;flex-direction:column;gap:8px;box-shadow:0 18px 40px rgba(46,32,22,.3);box-sizing:border-box;font-family:Outfit,system-ui,sans-serif">'
        + '<button type="button" data-x style="position:absolute;top:12px;left:12px;border:0;border-radius:999px;background:#EFE4D4;color:#5B4739;min-height:38px;padding:0 14px;font-weight:700;font-size:14px;font-family:inherit">‹ ' + (en ? 'Back' : 'Volver') + '</button>'
        + '<h2 id="zc-h" style="margin:0;font-family:\'DM Serif Display\',Georgia,serif;font-weight:400;font-size:28px;color:#33241B">' + T.h + '</h2>'
        + '<div data-f style="display:flex;flex-direction:column;gap:8px"><p style="margin:0;font-size:15px;line-height:1.45;color:#33241B">' + T.p + '</p>'
        + '<label for="zc-a" style="' + lab + '">' + T.a + '</label><input id="zc-a" type="password" autocomplete="new-password" style="' + inp + '">'
        + '<label for="zc-b" style="' + lab + '">' + T.b + '</label><input id="zc-b" type="password" autocomplete="new-password" style="' + inp + '">'
        + '<p data-e role="alert" hidden style="margin:0;border-radius:12px;background:#F8E1D8;color:#8A2F1C;padding:10px 12px;font-size:14px;font-weight:600"></p>'
        + '<button type="submit" style="margin-top:10px;border:0;border-radius:999px;background:#9C4A2F;color:#fff;font-weight:700;font-size:17px;min-height:52px;font-family:inherit">' + T.s + '</button></div>'
        + '<div data-ok hidden style="display:flex;flex-direction:column;gap:12px"><p style="margin:0;font-size:16px;line-height:1.45;color:#33241B">' + T.ok + '</p>'
        + '<button type="button" data-x style="border:0;border-radius:999px;background:#6B7043;color:#fff;font-weight:700;font-size:17px;min-height:52px;font-family:inherit">' + T.cl + '</button></div></form>';
      document.body.appendChild(w);
      var f = w.querySelector('form'), e = w.querySelector('[data-e]'), btn = w.querySelector('button[type=submit]');
      function close() { w.remove(); }
      w.querySelectorAll('[data-x]').forEach(function (b) { b.onclick = close; });
      w.addEventListener('click', function (ev) { if (ev.target === w) close(); });
      w.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') close(); });
      function err(t) { e.textContent = t; e.hidden = !t; }
      f.onsubmit = function (ev) {
        ev.preventDefault(); var a = w.querySelector('#zc-a').value, b = w.querySelector('#zc-b').value;
        if (a.length < 8) return err(T.e1); if (a !== b) return err(T.e2); err(''); btn.disabled = true;
        freshSession().then(function () { return api('/auth/v1/user', { method: 'PUT', auth: true, body: { password: a } }); })
          .then(function () { w.querySelector('[data-f]').hidden = true; w.querySelector('[data-ok]').hidden = false; w.querySelector('[data-ok] button').focus(); })
          .catch(function (x) { btn.disabled = false; var m = String(x && x.message || ''); if (/different from the old|same/i.test(m)) m = en ? 'It has to be different from the one you have now.' : 'Tiene que ser distinta a la que tienes ahora.'; err(T.bad + m); });
      };
      setTimeout(function () { var i = w.querySelector('#zc-a'); if (i) i.focus(); }, 30);
    };
    window.zilReset = function () {
      if (!comp) return;
      comp.state = Object.assign(new Comp({}).state, JSON.parse(JSON.stringify(CLEAN)));
      save(comp.state); flush(); lastView = ''; render();
    };
  };
})();

/* Alertas del calendario: avisan a la hora que la usuaria escogió (mientras la app está abierta o en segundo plano reciente). */
(function () {
  var FIRED = 'metodo-zil-alertas';
  function get() { try { return JSON.parse(localStorage.getItem(FIRED) || '{}'); } catch (e) { return {}; } }
  function put(o) { try { localStorage.setItem(FIRED, JSON.stringify(o)); } catch (e) { /* nada */ } }
  var vapidP = null;
  function getVapid() { if (!vapidP) vapidP = fetch((window.ZIL_CONFIG || {}).url + '/functions/v1/enviar-alertas?llave=1').then(function (r) { return r.json(); }).then(function (j) { return j.pub; }); return vapidP; }
  function b64u(s) { var p = '='.repeat((4 - s.length % 4) % 4); var b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); var a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  var swReady = ('serviceWorker' in navigator) ? navigator.serviceWorker.register('/sw.js').then(function () { return navigator.serviceWorker.ready; }).catch(function () { return null; }) : Promise.resolve(null);
  function subscribe() {
    return swReady.then(function (reg) {
      if (!reg || !reg.pushManager) return false;
      return reg.pushManager.getSubscription().then(function (s) { return getVapid().then(function (k) {
          var want = b64u(k), same = false;
          try { var have = s && s.options && s.options.applicationServerKey ? new Uint8Array(s.options.applicationServerKey) : null; same = !!have && have.length === want.length && have.every(function (x, i) { return x === want[i]; }); } catch (e) { same = false; }
          if (s && same) return s;
          var old = s ? s.endpoint : null;
          return (s ? s.unsubscribe().then(function () { if (old && window.zilDeleteSub) return window.zilDeleteSub(old).catch(function () {}); }) : Promise.resolve())
            .then(function () { return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want }); });
        }); })
        .then(function (s) { return window.zilSaveSub ? window.zilSaveSub(s) : false; })
        .then(function (ok) { try { if (ok) localStorage.setItem('metodo-zil-push', '1'); } catch (e) { /* nada */ } return ok; });
    }).catch(function () { return false; });
  }
  function isOff() { try { return localStorage.getItem('metodo-zil-notif-off') === '1'; } catch (e) { return false; } }
  function rerender() { var me = window.__zilMe; if (me) me.setState({ notifTick: Date.now() }); }
  window.zilNotifOff = function () {
    try { localStorage.setItem('metodo-zil-notif-off', '1'); localStorage.removeItem('metodo-zil-push'); } catch (e) { /* nada */ }
    swReady.then(function (reg) { return reg && reg.pushManager ? reg.pushManager.getSubscription() : null; }).then(function (sub) {
      if (!sub) return; var ep = sub.endpoint; return sub.unsubscribe().then(function () { return window.zilDeleteSub ? window.zilDeleteSub(ep) : null; });
    }).catch(function () { /* nada */ });
    toast('Notificaciones desactivadas.'); rerender();
  };
  window.zilNotifOn = function () {
    try { localStorage.removeItem('metodo-zil-notif-off'); } catch (e) { /* nada */ }
    window.zilAskNotif(); rerender();
  };
  window.zilPushOn = function () { try { return localStorage.getItem('metodo-zil-push') === '1'; } catch (e) { return false; } };
  setTimeout(function () { if (!isOff() && 'Notification' in window && Notification.permission === 'granted') subscribe(); }, 4000);
  window.zilAskNotif = function () {
    if (!('Notification' in window)) { window.alert('Este navegador no permite notificaciones. En iPhone, primero agrega la app a tu pantalla de inicio.'); return; }
    if (Notification.permission === 'granted') { subscribe(); toast('Las notificaciones ya están activadas.'); return; }
    if (Notification.permission === 'denied') { window.alert('Las notificaciones están bloqueadas. Actívalas en los ajustes de tu navegador para esta página.'); return; }
    Notification.requestPermission().then(function (r) { if (r === 'granted') { toast('¡Listo! Las notificaciones están activadas.'); subscribe(); } var me = window.__zilMe; if (me) me.setState({ notifTick: Date.now() }); });
  };
  function toast(t, go) {
    var el = document.createElement(go ? 'button' : 'div'); el.setAttribute('role', 'status'); el.textContent = t;
    if (go) { el.type = 'button'; el.addEventListener('click', function () { el.remove(); go(); }); }
    el.style.cssText = 'position:fixed;left:50%;top:calc(16px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:9999;max-width:340px;background:#33241B;color:#FBF6EE;border-radius:16px;padding:12px 16px;font:600 15px Outfit,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25)';
    document.body.appendChild(el); setTimeout(function () { el.remove(); }, 6000);
  }
  // Sonido fuerte (campanita) y aviso grande cuando la app está abierta.
  var actx = null;
  function unlockAudio() {
    try { if (!actx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) actx = new AC(); } if (actx && actx.state === 'suspended') actx.resume(); } catch (e) { actx = null; }
  }
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) { document.addEventListener(ev, unlockAudio, { passive: true }); });
  function chime() {
    try {
      unlockAudio(); if (!actx) return;
      var t0 = actx.currentTime + 0.05;
      for (var r = 0; r < 3; r++) [[880, 0], [1175, 0.18], [1568, 0.36]].forEach(function (n) {
        var o = actx.createOscillator(), g = actx.createGain(), t = t0 + r * 1.1 + n[1];
        o.type = 'triangle'; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.65);
      });
    } catch (e) { /* sin sonido */ }
  }
  function bigAlert(title, body, go) {
    var old = document.getElementById('zil-alerta'); if (old) old.remove();
    var w = document.createElement('div'); w.id = 'zil-alerta'; w.setAttribute('role', 'alertdialog'); w.setAttribute('aria-modal', 'true');
    w.style.cssText = 'position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(51,36,27,.45);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);font-family:Outfit,system-ui,sans-serif';
    var c = document.createElement('div');
    c.style.cssText = 'width:100%;max-width:340px;background:#FBF6EE;border-radius:28px;padding:24px 20px 18px;box-shadow:0 18px 50px rgba(0,0,0,.35);display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center';
    var bell = document.createElement('div'); bell.textContent = '🔔'; bell.setAttribute('aria-hidden', 'true'); bell.style.cssText = 'font-size:46px;line-height:1';
    var h = document.createElement('div'); h.textContent = title; h.style.cssText = 'font:400 28px "DM Serif Display",Georgia,serif;color:#33241B;line-height:1.15;overflow-wrap:anywhere';
    var b = document.createElement('div'); b.textContent = body; b.style.cssText = 'font-size:17px;font-weight:600;color:#6E5A4B';
    var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;width:100%;margin-top:6px';
    function btn(txt, main, fn) { var x = document.createElement('button'); x.type = 'button'; x.textContent = txt;
      x.style.cssText = 'flex:1 1 0;min-height:52px;border-radius:999px;font:800 16px Outfit,system-ui,sans-serif;' + (main ? 'border:0;background:#F3C46B;color:#33241B' : 'border:2px solid #D9C7B0;background:#fff;color:#5B4739');
      x.addEventListener('click', function () { w.remove(); if (fn) fn(); }); return x; }
    row.appendChild(btn('Listo', false)); if (go) row.appendChild(btn('Ver', true, go));
    c.appendChild(bell); c.appendChild(h); c.appendChild(b); c.appendChild(row); w.appendChild(c); document.body.appendChild(w);
    try { row.lastChild.focus(); } catch (e) { /* nada */ }
  }
  function notify(title, body, go) {
    var ok = false;
    if (!window.zilPushOn() && 'Notification' in window && Notification.permission === 'granted') { try { var nt = new Notification(title, { body: body, icon: 'icon-192.png', requireInteraction: true, vibrate: [400, 150, 400, 150, 800] }); if (go) nt.onclick = function () { try { window.focus(); } catch (e) { /* nada */ } go(); nt.close(); }; ok = true; } catch (e) { ok = false; } }
    if (document.hidden) toast(title + ' · ' + body, go); else { bigAlert(title, body, go); chime(); }
    if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 800]);
    return ok;
  }
  window.zilToast = function (t, go) { toast(t, go); };
  // Inventario: un aviso al día (desde las 9 a. m.) con lo que se acabó, lo que queda poco y lo que vence pronto.
  function invCheck(me, fired) {
    var inv = me.state.inv || []; if (!inv.length) return false;
    if (window.zilPushOn && window.zilPushOn()) return false;   // ya lo manda el servidor a las 9, aunque la app esté cerrada
    var st = me.state; if (st.invAviso === false) return false;
    var now = new Date(), hAv = typeof st.invHora === 'number' ? st.invHora : 9, mAv = st.invMin || 0;
    if (now.getHours() * 60 + now.getMinutes() < hAv * 60 + mAv) return false;
    var f0 = st.invFecha ? pd(st.invFecha) : null, today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (f0 && today < f0) return false;
    if (f0 && st.invRep === 'semana' && today.getDay() !== f0.getDay()) return false;
    if (f0 && st.invRep === 'mes' && today.getDate() !== f0.getDate()) return false;
    var key = 'inv@' + dk(now); if (fired[key]) return false;
    var t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var out = [], low = [], soon = [];
    inv.forEach(function (i) {
      if (i.q === 0) out.push(i.n); else if (i.q <= (i.m || 0)) low.push(i.n);
      if (i.v && i.q > 0) { var dd = Math.round((pd(i.v) - t0) / 864e5); if (dd <= 2) soon.push(i.n + (dd < 0 ? ' (ya venció)' : dd === 0 ? ' (hoy)' : dd === 1 ? ' (mañana)' : ' (en 2 días)')); }
    });
    if (!out.length && !low.length && !soon.length) return false;
    var parts = []; if (out.length) parts.push('Se acabó: ' + out.join(', ')); if (low.length) parts.push('Queda poco: ' + low.join(', ')); if (soon.length) parts.push('Vence pronto: ' + soon.join(', '));
    fired[key] = Date.now(); notify('🛒 Mi inventario', parts.join('. ') + '.', function () { window.zilOpenInv(); }); return true;
  }
  function pd(k) { var a = k.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function dk(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function occurs(e, ok, d) { var o = pd(ok); if (d < o) return false; if (+d === +o) return true; var r = e.rep || 'no';
    if (r === 'hora' || r === 'dia') return true; if (r === 'semana') return d.getDay() === o.getDay(); if (r === 'dias') return (e.dias || []).indexOf(d.getDay()) >= 0;
    if (r === 'mes') return d.getDate() === o.getDate(); if (r === 'ano') return d.getDate() === o.getDate() && d.getMonth() === o.getMonth(); return false; }
  function when(min) { return min === 0 ? 'Ahora' : min < 60 ? 'En ' + min + ' minutos' : min < 1440 ? 'En ' + (min / 60) + (min === 60 ? ' hora' : ' horas') : min < 10080 ? 'En ' + (min / 1440) + (min === 1440 ? ' día' : ' días') : 'En 1 semana'; }
  function check() {
    var me = window.__zilMe; if (!me || !me.state || isOff()) return;
    var EV = me.state.ev || {}, now = Date.now(), fired = get(), changed = false;
    var t0 = new Date(); t0.setHours(0, 0, 0, 0);
    Object.keys(EV).forEach(function (ok) {
      (EV[ok] || []).forEach(function (e0) { [0, e0.al, e0.al2].filter(function (x, i, A) { return A.indexOf(x) === i; }).forEach(function (al) {
        if (typeof al !== 'number' || al < 0) return; var e = Object.assign({}, e0, { al: al });
        for (var i = 0; i <= 8; i++) {
          var d = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + i); if (!occurs(e, ok, d)) continue;
          var hours = e.rep === 'hora' ? Array.from({ length: 24 }, function (_, h) { return h; }).filter(function (h) { return dk(d) !== ok || h >= e.h; }) : [e.h];
          hours.forEach(function (h) {
            var at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, e.m || 0).getTime();
            var alertAt = at - e.al * 60000; var key = e.id + '@' + at + '@' + e.al;
            if (alertAt <= now && now - alertAt < 10 * 60000 && !fired[key]) { fired[key] = 1; changed = true; var dd = dk(d), hh = h, mm = e.m || 0; notify(e.t, when(e.al) + ' · ' + new Date(at).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit', hour12: true }), function () { window.zilOpenAlert(dd, hh, mm); }); }
          });
        }
      }); });
    });
    if (invCheck(me, fired)) changed = true;
    if (changed) { var keep = {}; Object.keys(fired).forEach(function (k) { var at = k.indexOf('inv@') === 0 ? fired[k] : +k.split('@')[1]; if (now - at < 9 * 86400000) keep[k] = 1; }); put(keep); }
  }
  window.zilTestNotif = function () {
    if ('Notification' in window && Notification.permission === 'granted') {
      swReady.then(function (reg) { if (reg) reg.showNotification('Método ZIL', { body: 'Así se ven tus avisos.', icon: '/icon-192.png' }); else notify('Método ZIL', 'Así se ven tus avisos.'); });
    } else { notify('Método ZIL', 'Así se ven tus avisos.'); }
  };
  setInterval(check, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
  setTimeout(check, 3000);
})();
