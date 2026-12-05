"""Convierte el diseño (tools/diseno-opcion8.dc.html) en la app publicable (public/index.html).

Uso:  python3 tools/build.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = (ROOT / 'tools' / 'diseno-opcion8.dc.html').read_text(encoding='utf-8')
runtime = (ROOT / 'tools' / 'runtime.js').read_text(encoding='utf-8')
import json
config = json.loads((ROOT / 'tools' / 'config.json').read_text(encoding='utf-8'))

xdc = re.search(r'<x-dc>(.*)</x-dc>', src, re.S).group(1)
helmet = re.search(r'<helmet>(.*?)</helmet>', xdc, re.S).group(1)
markup = xdc.replace(re.search(r'<helmet>.*?</helmet>', xdc, re.S).group(0), '').strip()
markup = re.sub(r'<!--.*?-->', '', markup, flags=re.S)
logic = re.search(r'<script type="text/x-dc"[^>]*>(.*?)</script>', src, re.S).group(1)

# Ajustes: agregar "Empezar de cero" para borrar los datos de prueba de este celular.
old_settings = "const settings = ['Notificaciones', 'Recordatorios', 'Privacidad', 'Ayuda'].map((l) => ({ l: l }));"
assert old_settings in logic, 'no encontré la lista de Ajustes'
logic = logic.replace(old_settings, """const settings = ['Notificaciones', 'Recordatorios', 'Privacidad', 'Ayuda'].map((l) => ({ l: l, go: () => {} }))
      .concat([{ l: 'Empezar de cero (borrar mi progreso)', go: () => { if (window.confirm('¿Borrar todo tu progreso y empezar de cero? No se puede deshacer.')) window.zilReset(); } }]);""")
old_btn = '<sc-for list="{{ settings }}" as="o" hint-placeholder-count="4">\n            <button type="button" style='
assert old_btn in markup, 'no encontré el botón de Ajustes'
markup = markup.replace(old_btn, '<sc-for list="{{ settings }}" as="o" hint-placeholder-count="4">\n            <button type="button" onClick="{{ o.go }}" style=')

# Nombre, correo y cerrar sesión de la usuaria que entró.
for a, b in [('Hola, [NOMBRE]', 'Hola, {{ zilName }}'), ('>[NOMBRE]<', '>{{ zilName }}<'), ('[correo@ejemplo.com]', '{{ zilEmail }}')]:
    assert a in markup, a
    markup = markup.replace(a, b)
logout_btn = '<button type="button" style="border: 0; background: #FFFFFF; padding: 0 16px; min-height: 56px; display: flex; align-items: center; text-align: left; font-size: 16px; font-weight: 700; color: #B5543A">Cerrar sesión</button>'
assert logout_btn in markup, 'no encontré Cerrar sesión'
markup = markup.replace(logout_btn, logout_btn.replace('<button type="button" ', '<button type="button" onClick="{{ zilLogout }}" '))

LOGIN = '''<template id="login-tpl">
<div class="zil-login">
  <form id="login-form" class="zil-card" novalidate>
    <span class="zil-z" aria-hidden="true">Z</span>
    <h1>Método <span>ZIL</span></h1>
    <p class="zil-sub">Tu bienestar, paso a paso</p>
    <label for="login-email">Correo</label>
    <input id="login-email" type="email" autocomplete="username" inputmode="email" autocapitalize="off" spellcheck="false">
    <label for="login-pass">Contraseña</label>
    <input id="login-pass" type="password" autocomplete="current-password">
    <p id="login-err" class="zil-err" role="alert" hidden></p>
    <button id="login-btn" type="submit">Entrar</button>
    <p class="zil-note">¿No tienes cuenta? Pídesela a tu coach.</p>
  </form>
</div>
</template>'''

page = f"""<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Método ZIL</title>
<meta name="theme-color" content="#F7F0E6">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Método ZIL">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
{helmet.strip()}
<style>
html,body{{height:100%;margin:0;background:#F7F0E6;-webkit-text-size-adjust:100%}}
#app{{height:100%}}
#app>div{{width:100%!important;max-width:520px;height:100%!important;margin:0 auto}}
#app .zs{{padding-top:env(safe-area-inset-top,0px)}}
#app nav{{margin-bottom:calc(16px + env(safe-area-inset-bottom,0px))!important}}
input,textarea{{font-size:16px!important}}
button{{-webkit-tap-highlight-color:transparent}}
.zil-login{{min-height:100%;display:flex;align-items:center;justify-content:center;padding:24px 20px calc(24px + env(safe-area-inset-bottom,0px));box-sizing:border-box;font-family:'Outfit',system-ui,sans-serif;color:#33241B}}
.zil-card{{width:100%;max-width:380px;display:flex;flex-direction:column;gap:8px}}
.zil-z{{width:72px;height:72px;border-radius:50%;background:#C9973B;color:#fff;font-weight:700;font-size:32px;display:flex;align-items:center;justify-content:center;align-self:center;margin-bottom:6px}}
.zil-card h1{{margin:0;text-align:center;font-family:'DM Serif Display',Georgia,serif;font-weight:400;font-size:38px;line-height:1.05}}
.zil-card h1 span{{color:#A34A30}}
.zil-sub{{margin:0 0 14px;text-align:center;color:#6E5A4B;font-size:16px}}
.zil-card label{{font-size:14px;font-weight:600;color:#5B4739;margin-top:6px}}
.zil-card input{{border:2px solid #E2D2BC;border-radius:14px;background:#FFFDF9;min-height:50px;padding:0 14px;color:#33241B;font-family:inherit;box-sizing:border-box;width:100%}}
.zil-card input:focus{{outline:none;border-color:#C9973B}}
.zil-card button{{margin-top:12px;border:0;border-radius:999px;background:#9C4A2F;color:#fff;font-family:inherit;font-weight:700;font-size:17px;min-height:52px;cursor:pointer}}
.zil-card button:disabled{{opacity:.7}}
.zil-err{{margin:6px 0 0;background:#F2D9CE;color:#7A2E1C;border-radius:12px;padding:10px 12px;font-size:14px;font-weight:600}}
.zil-note{{margin:10px 0 0;text-align:center;color:#8A7563;font-size:14px}}
.zil-loading{{height:100%;display:flex;align-items:center;justify-content:center;font-family:'Outfit',system-ui,sans-serif;color:#6E5A4B;font-size:16px}}
#zil-status{{position:fixed;left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top,0px));background:#33241B;color:#F7F0E6;font:600 13px 'Outfit',system-ui,sans-serif;padding:8px 14px;border-radius:999px;z-index:9;max-width:90vw;text-align:center}}
</style>
</head>
<body>
<div id="app"></div>
<p id="zil-status" role="status" hidden></p>
{LOGIN}
<template id="tpl">
{markup}
</template>
<script>
window.ZIL_CONFIG = {json.dumps(config)};
{runtime}
</script>
<script>
{logic.strip()}
startZil(Component);
</script>
</body>
</html>
"""

out = ROOT / 'public'
out.mkdir(exist_ok=True)
(out / 'index.html').write_text(page, encoding='utf-8')
print('listo:', out / 'index.html', len(page), 'bytes')
