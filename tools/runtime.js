/* Método ZIL · motor pequeño que dibuja las pantallas del diseño
   y guarda lo que marcas en este celular. */
(function () {
  var KEY = 'metodo-zil-v1';
  var SKIP = { tab: 1, sub: 1, rec: 1, superAsk: 1, superSaved: 1, qDraft: 1, weekOff: 1, paint: 1, ordDay: 1, blessedSaved: 1 };

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    Object.assign(this.state, patch);
    save(this.state);
    schedule();
  };
  window.DCLogic = DCLogic;

  function save(st) {
    try {
      var keep = {};
      Object.keys(st).forEach(function (k) { if (!SKIP[k]) keep[k] = st[k]; });
      localStorage.setItem(KEY, JSON.stringify(keep));
    } catch (e) { /* sin espacio o modo privado: seguimos sin guardar */ }
  }
  function load() {
    try { var raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  var HOLE = /\{\{\s*([\w.]+)\s*\}\}/g;
  var ONLY = /^\s*\{\{\s*([\w.]+)\s*\}\}\s*$/;

  function lookup(path, scope) {
    var parts = path.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v === null || v === undefined) return undefined;
      v = v[parts[i]];
    }
    return v;
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) {
      var v = lookup(p, scope);
      return v === undefined || v === null || v === false ? '' : String(v);
    });
  }

  function build(src, scope, out) {
    for (var n = src.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) {
        out.appendChild(document.createTextNode(n.nodeValue.indexOf('{{') >= 0 ? interp(n.nodeValue, scope) : n.nodeValue));
        continue;
      }
      if (n.nodeType !== 1) continue;
      var tag = n.localName;
      if (tag === 'sc-if') {
        var m = ONLY.exec(n.getAttribute('value') || '');
        if (m && lookup(m[1], scope)) build(n, scope, out);
        continue;
      }
      if (tag === 'sc-for') {
        var lm = ONLY.exec(n.getAttribute('list') || '');
        var list = lm ? lookup(lm[1], scope) : null;
        var as = n.getAttribute('as') || 'item';
        (list || []).forEach(function (item) {
          var child = Object.create(scope);
          child[as] = item;
          build(n, child, out);
        });
        continue;
      }
      var el = n.namespaceURI && n.namespaceURI !== 'http://www.w3.org/1999/xhtml'
        ? document.createElementNS(n.namespaceURI, n.nodeName)
        : document.createElement(tag);
      for (var i = 0; i < n.attributes.length; i++) {
        var a = n.attributes[i];
        var name = a.name;
        if (name.indexOf('hint-') === 0) continue;
        var one = ONLY.exec(a.value);
        if (name === 'onclick' || name === 'onchange' || name === 'oninput') {
          var fn = one ? lookup(one[1], scope) : null;
          if (typeof fn === 'function') el.addEventListener(name === 'onclick' ? 'click' : 'input', fn);
          continue;
        }
        if (name === 'value' && (tag === 'input' || tag === 'textarea')) {
          var val = one ? lookup(one[1], scope) : interp(a.value, scope);
          el.value = val === undefined || val === null ? '' : String(val);
          continue;
        }
        if (one) {
          var v = lookup(one[1], scope);
          if (v === undefined || v === null || v === false) continue;
          el.setAttribute(a.name, String(v));
        } else {
          el.setAttribute(a.name, a.value.indexOf('{{') >= 0 ? interp(a.value, scope) : a.value);
        }
      }
      if (tag === 'textarea') { var tv = el.value; build(n, scope, el); el.value = tv; }
      else build(n, scope, el);
      out.appendChild(el);
    }
  }

  function pathOf(node, root) {
    var path = [];
    while (node && node !== root) {
      var p = node.parentNode; if (!p) return null;
      path.unshift(Array.prototype.indexOf.call(p.childNodes, node));
      node = p;
    }
    return node === root ? path : null;
  }
  function byPath(root, path) {
    var n = root;
    for (var i = 0; i < path.length && n; i++) n = n.childNodes[path[i]];
    return n;
  }

  var app, tpl, comp, pending = false, lastView = '';
  function schedule() {
    if (pending) return;
    pending = true;
    Promise.resolve().then(render);
  }
  function render() {
    pending = false;
    var vals = comp.renderVals();
    var view = comp.state.tab + '/' + comp.state.sub;
    var focus = null;
    var ae = document.activeElement;
    if (ae && app.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
      focus = { path: pathOf(ae, app), s: ae.selectionStart, e: ae.selectionEnd };
    }
    var scrolls = Array.prototype.map.call(app.querySelectorAll('.zs'), function (z) { return z.scrollTop; });
    var frag = document.createDocumentFragment();
    build(tpl, vals, frag);
    app.replaceChildren(frag);
    var zs = app.querySelectorAll('.zs');
    if (view === lastView) {
      Array.prototype.forEach.call(zs, function (z, i) { if (scrolls[i]) z.scrollTop = scrolls[i]; });
      if (focus && focus.path) {
        var el = byPath(app, focus.path);
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
          el.focus({ preventScroll: true });
          try { el.setSelectionRange(focus.s, focus.e); } catch (e) { /* sin selección */ }
        }
      }
    }
    lastView = view;
  }

  window.startZil = function (Component) {
    app = document.getElementById('app');
    tpl = document.getElementById('tpl').content;
    comp = new Component({});
    var saved = load();
    if (saved) Object.assign(comp.state, saved);
    render();
    // Al volver a la app otro día, se redibuja con la fecha nueva.
    document.addEventListener('visibilitychange', function () { if (!document.hidden) schedule(); });
    var day = new Date().toDateString();
    setInterval(function () { var d = new Date().toDateString(); if (d !== day) { day = d; schedule(); } }, 60000);
    window.zilReset = function () {
      try { localStorage.removeItem(KEY); } catch (e) { /* nada */ }
      location.reload();
    };
  };
})();
