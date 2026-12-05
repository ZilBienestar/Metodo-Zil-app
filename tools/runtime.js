/* Método ZIL · motor pequeño que dibuja las pantallas del diseño,
   maneja el inicio de sesión y guarda el progreso de cada usuaria en Supabase. */
(function () {
  var CFG = window.ZIL_CONFIG || {};
  var SESSION_KEY = 'metodo-zil-sesion';
  var CACHE_PREFIX = 'metodo-zil-datos-';
  var SKIP = { tab: 1, sub: 1, rec: 1, superAsk: 1, superSaved: 1, qDraft: 1, weekOff: 1, paint: 1, ordDay: 1, blessedSaved: 1 };

  // Cómo empieza una cuenta nueva: sin los ejemplos de Ana.
  var CLEAN = {
    mood: null, notes: [], days: {}, dayColors: {}, slots: {}, tbl: {}, exSt: {}, favs: {}, saved: [],
    qAns: { doy: {}, descubro: {} }, letter: '', letterSealed: false, blessed: ['', '', ''],
    scores: { orden: 5, habitos: 5, metas: 5, emociones: 5, conciencia: 5 },
    lists: { weekTop: [], detos: [], notas: [], super: [], 'hb-lun': [], 'hb-mar': [], 'hb-mie': [], 'hb-jue': [], 'hb-vie': [], 'hb-sab': [], 'hb-dom': [] }
  };

  // ---------- guardar ----------
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin espacio */ } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } }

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
    lsSet(SESSION_KEY, JSON.stringify(session));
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
  function loadRemote() {
    return freshSession().then(function () {
      return api('/rest/v1/estados?select=datos&user_id=eq.' + session.user.id, { auth: true });
    }).then(function (rows) { return rows && rows[0] ? rows[0].datos : null; });
  }
  function pushRemote(datos) {
    return freshSession().then(function () {
      return api('/rest/v1/estados', { method: 'POST', auth: true, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: { user_id: session.user.id, datos: datos, actualizado: new Date().toISOString() } });
    });
  }

  function save(st) {
    if (!session) return;
    var datos = persistable(st);
    lsSet(CACHE_PREFIX + session.user.id, JSON.stringify(datos));
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 1200);
  }
  function flush() {
    if (!session || !comp) return;
    if (saving) { again = true; return; }
    saving = true;
    pushRemote(persistable(comp.state)).then(function () { setStatus(''); }, function () { setStatus('Sin conexión: se guarda cuando vuelva el internet.'); })
      .then(function () { saving = false; if (again) { again = false; flush(); } });
  }
  window.addEventListener('online', function () { flush(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });

  // ---------- motor de pantallas ----------
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    Object.assign(this.state, patch);
    save(this.state);
    schedule();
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
        if (name === 'onclick' || name === 'onchange' || name === 'oninput') {
          var fn = one ? lookup(one[1], scope) : null;
          if (typeof fn === 'function') el.addEventListener(name === 'onclick' ? 'click' : 'input', fn);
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
  function pathOf(node, root) {
    var path = [];
    while (node && node !== root) { var p = node.parentNode; if (!p) return null; path.unshift(Array.prototype.indexOf.call(p.childNodes, node)); node = p; }
    return node === root ? path : null;
  }
  function byPath(root, path) { var n = root; for (var i = 0; i < path.length && n; i++) n = n.childNodes[path[i]]; return n; }

  var app, tpl, comp, Comp, pending = false, lastView = '', statusEl;
  function setStatus(t) { if (statusEl) { statusEl.textContent = t; statusEl.hidden = !t; } }
  function schedule() { if (pending || !comp) return; pending = true; Promise.resolve().then(render); }

  function who() {
    var email = (session && session.user && session.user.email) || '';
    var local = email.split('@')[0] || '';
    var tag = local.indexOf('+') >= 0 ? local.split('+').pop() : local;
    tag = tag.replace(/[._-]+/g, ' ').trim();
    return { email: email, name: tag ? tag.charAt(0).toUpperCase() + tag.slice(1) : 'ZIL' };
  }

  function render() {
    pending = false;
    if (!comp) return;
    var vals = comp.renderVals();
    var w = who();
    vals.zilName = w.name; vals.zilEmail = w.email; vals.zilLogout = logout;
    var view = comp.state.tab + '/' + comp.state.sub;
    var focus = null, ae = document.activeElement;
    if (ae && app.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) focus = { path: pathOf(ae, app), s: ae.selectionStart, e: ae.selectionEnd };
    var scrolls = Array.prototype.map.call(app.querySelectorAll('.zs'), function (z) { return z.scrollTop; });
    var frag = document.createDocumentFragment();
    build(tpl, vals, frag);
    app.replaceChildren(frag);
    if (view === lastView) {
      Array.prototype.forEach.call(app.querySelectorAll('.zs'), function (z, i) { if (scrolls[i]) z.scrollTop = scrolls[i]; });
      if (focus && focus.path) {
        var el = byPath(app, focus.path);
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) { el.focus({ preventScroll: true }); try { el.setSelectionRange(focus.s, focus.e); } catch (e) { /* nada */ } }
      }
    }
    lastView = view;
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
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      err.hidden = true;
      var email = document.getElementById('login-email').value.trim();
      var pass = document.getElementById('login-pass').value;
      if (!email || !pass) { err.textContent = 'Escribe tu correo y tu contraseña.'; err.hidden = false; return; }
      btn.disabled = true; btn.textContent = 'Entrando…';
      login(email, pass).then(openApp, function (e2) {
        btn.disabled = false; btn.textContent = 'Entrar';
        err.textContent = e2.status === 400 || e2.status === 401 ? 'El correo o la contraseña no coinciden. Revísalos e intenta otra vez.' : 'No pudimos conectar. Revisa tu internet e intenta otra vez.';
        err.hidden = false;
      });
    });
  }

  function openApp() {
    app.innerHTML = '<div class="zil-loading">Cargando tu espacio…</div>';
    var uid = session.user.id;
    var cached = null; try { cached = JSON.parse(lsGet(CACHE_PREFIX + uid) || 'null'); } catch (e) { cached = null; }
    loadRemote().then(function (remote) { start(remote || cached, !remote && !cached); }, function (e) {
      if (e.status === 401 || e.status === 400) { logout(true); return; }
      start(cached, !cached);
      setStatus('Sin conexión: verás tu último progreso guardado.');
    });
  }
  function start(data, isNew) {
    comp = new Comp({});
    if (isNew) Object.assign(comp.state, JSON.parse(JSON.stringify(CLEAN)));
    if (data) Object.assign(comp.state, data);
    lastView = '';
    render();
    if (isNew) save(comp.state);
  }
  function logout(expired) {
    flush();
    var s = session;
    session = null; comp = null;
    lsDel(SESSION_KEY);
    if (s && !expired) api('/auth/v1/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + s.access_token } }).catch(function () {});
    showLogin(expired === true ? 'Tu sesión terminó. Entra otra vez, por favor.' : '');
  }

  window.startZil = function (Component) {
    Comp = Component;
    app = document.getElementById('app');
    tpl = document.getElementById('tpl').content;
    statusEl = document.getElementById('zil-status');
    try { session = JSON.parse(lsGet(SESSION_KEY) || 'null'); } catch (e) { session = null; }
    if (session && session.user) openApp(); else showLogin();
    var day = new Date().toDateString();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) schedule(); });
    setInterval(function () { var d = new Date().toDateString(); if (d !== day) { day = d; schedule(); } }, 60000);
    window.zilReset = function () {
      if (!comp) return;
      comp.state = Object.assign(new Comp({}).state, JSON.parse(JSON.stringify(CLEAN)));
      save(comp.state); flush(); lastView = ''; render();
    };
  };
})();
