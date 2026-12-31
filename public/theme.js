/* Método ZIL · Apariencia: "fem" (colores originales, cálidos) o "masc" (azules, acero, verde azulado, caqui).
   Cambia los colores al vuelo sin tocar el diseño: cada color #RRGGBB se transforma. Sirve igual dentro de las ventanitas. */
(function () {
  var cache = {}, mode = 'fem';
  /* Colores que ZIL quiere tal cual en Sereno: Ingresos (verde azulado) y Gastos (azul) de Finanzas. */
  var PIN = { '#C9D2A4': '#A3D3D1', '#5A6036': '#35615F', '#EFBCA9': '#AECAEA', '#A34A30': '#39669A' };
  function hex2hsl(h) { var r = parseInt(h.substr(1, 2), 16) / 255, g = parseInt(h.substr(3, 2), 16) / 255, b = parseInt(h.substr(5, 2), 16) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, s = 0, hh = 0, d = mx - mn;
    if (d) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh *= 60; }
    return [hh, s, l]; }
  function hsl2hex(h, s, l) { h = ((h % 360) + 360) % 360 / 360; var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    function f(t) { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
    var c = [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(function (v) { var x = Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16); return x.length < 2 ? '0' + x : x; });
    return '#' + c.join('').toUpperCase(); }
  function masc(hex) { var u = hex.toUpperCase(); if (cache[u]) return cache[u];
    var a = hex2hsl(u), h = a[0], s = a[1], l = a[2], nh, ns;
    if (s < 0.06 || u === '#FFFFFF') { cache[u] = u === '#FFFFFF' ? u : hsl2hex(212, Math.min(s, 0.06), l); return cache[u]; }
    var warm = h < 58 || h >= 330;
    /* Pedido de ZIL (31 dic): menos azul. Los pasteles (tarjetas, bolitas) ya no se vuelven todos gris azulado:
       cafés/arena se quedan cálidos, verdes -> caqui arena, rosados -> azul suave, lilas -> gris azulado. Solo el fondo de la página va azulado.
       Para volver a como estaba: MENOS_AZUL = false. */
    var MENOS_AZUL = true;
    if (MENOS_AZUL && PIN[u]) { cache[u] = PIN[u]; return cache[u]; }
    if (MENOS_AZUL && l > 0.74 && l <= 0.935) {
      if (h >= 10 && h < 58) { nh = h < 44 ? h - 4 : 40; ns = s * 0.55; }        /* pasteles café, durazno, amarillo -> arena/café claro */
      else if (h < 10 || h >= 330) { nh = 210; ns = s * 0.55; }                  /* rosados -> azul suave */
      else if (h < 170) { nh = 40; ns = s * 0.5; }                               /* verdes -> caqui arena */
      else if (h < 270) { nh = h; ns = s * 0.7; }
      else { nh = 215; ns = s * 0.45; }                                          /* lilas -> gris azulado */
      cache[u] = hsl2hex(nh, Math.min(1, ns), l); return cache[u]; }
    if (warm && l > 0.86) { nh = 210; ns = s * 0.35; }           /* fondos claros cálidos -> gris azulado claro */
    else if (h < 22 || h >= 330) { nh = 212; ns = s * 0.85; }     /* rojos, rosados -> azul */
    else if (h < 44) { nh = h - 2; ns = s * 0.85; }               /* cafés y terracotas: se quedan cálidos (acento café) */
    else if (h < 58) { nh = 38; ns = s * 0.85; }                  /* amarillos -> mostaza */
    else if (h < 170) { nh = 176 + (h - 58) * 0.08; ns = Math.min(1, s * 1.05); } /* verdes -> verde azulado */
    else if (h < 270) { nh = h; ns = s * 0.85; }                  /* azules: se quedan */
    else { nh = 228; ns = s * 0.8; }                              /* lilas -> índigo */
    cache[u] = hsl2hex(nh, Math.min(1, ns), l); return cache[u]; }
  function conv(str) { return mode === 'masc' && str ? String(str).replace(/#[0-9a-fA-F]{6}\b/g, masc) : str; }
  var ATTRS = ['style', 'fill', 'stroke', 'stop-color'];
  function fixEl(el) { if (!el || el.nodeType !== 1 || (el.hasAttribute && el.hasAttribute('data-zkeep'))) return;
    for (var i = 0; i < ATTRS.length; i++) { var n = ATTRS[i], v = el.getAttribute(n); if (v == null || v.indexOf('#') < 0) continue;
      var k = '__zt_' + n, ko = '__zo_' + n; if (el[k] === v) continue;
      el[ko] = v; var nv = conv(v); el[k] = nv; if (nv !== v) el.setAttribute(n, nv); } }
  function restoreEl(el) { for (var i = 0; i < ATTRS.length; i++) { var n = ATTRS[i], ko = '__zo_' + n; if (el[ko] != null && el.getAttribute(n) === el['__zt_' + n]) el.setAttribute(n, el[ko]); el[ko] = null; el['__zt_' + n] = null; } }
  function walk(root, fn) { if (root.nodeType === 1) fn(root); var all = root.querySelectorAll ? root.querySelectorAll('[style],[fill],[stroke],[stop-color]') : []; for (var i = 0; i < all.length; i++) fn(all[i]); }
  function fixStyles(doc) { Array.prototype.forEach.call(doc.querySelectorAll('style'), function (st) {
      if (st.__zo == null) st.__zo = st.textContent; var want = mode === 'masc' ? conv(st.__zo) : st.__zo; if (st.textContent !== want) st.textContent = want; }); }
  function applyDoc(doc) { try {
      fixStyles(doc);
      if (mode === 'masc') walk(doc.body || doc.documentElement, fixEl); else walk(doc.body || doc.documentElement, restoreEl);
      if (!doc.__zobs && window.MutationObserver) { doc.__zobs = new MutationObserver(function (ms) { if (mode !== 'masc') return;
          for (var i = 0; i < ms.length; i++) { var m = ms[i]; if (m.type === 'attributes') fixEl(m.target); else for (var j = 0; j < m.addedNodes.length; j++) { var nd = m.addedNodes[j]; if (nd.nodeType === 1) { if (nd.tagName === 'STYLE') fixStyles(doc); else walk(nd, fixEl); } } } });
        doc.__zobs.observe(doc.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ATTRS }); }
      var mc = doc.querySelector('meta[name="theme-color"]'); if (mc) { if (mc.__zo == null) mc.__zo = mc.getAttribute('content'); mc.setAttribute('content', mode === 'masc' ? conv(mc.__zo) : mc.__zo); }
    } catch (e) { /* nada */ } }
  window.zilTheme = {
    conv: conv,
    mode: function () { return mode; },
    set: function (m) { m = m === 'masc' ? 'masc' : 'fem'; if (m === mode && document.__ztDone) return; mode = m; document.__ztDone = 1;
      try { localStorage.setItem('zil-theme', m); } catch (e) { /* nada */ }
      applyDoc(document);
      Array.prototype.forEach.call(document.querySelectorAll('iframe'), function (f) { try { if (f.contentWindow && f.contentWindow.zilThemeChild) f.contentWindow.zilThemeChild(m); } catch (e) { /* nada */ } }); },
    applyDoc: applyDoc
  };
  /* Dentro de una ventanita: toma el modo de la app principal */
  window.zilThemeChild = function (m) { mode = m === 'masc' ? 'masc' : 'fem'; applyDoc(document); };
  var start = 'fem'; try { start = (window.parent && window.parent !== window && window.parent.zilTheme) ? window.parent.zilTheme.mode() : (localStorage.getItem('zil-theme') || 'fem'); } catch (e) { /* nada */ }
  mode = start;
  if (window.parent && window.parent !== window) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { applyDoc(document); }); else applyDoc(document); }
  else { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { if (mode === 'masc') applyDoc(document); }); else if (mode === 'masc') applyDoc(document); }
})();
