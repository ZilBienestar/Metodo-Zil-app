"""Convierte el diseño (tools/diseno-opcion8.dc.html) en la app publicable (public/index.html).

Uso:  python3 tools/build.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = (ROOT / 'tools' / 'diseno-opcion8.dc.html').read_text(encoding='utf-8')
runtime = (ROOT / 'tools' / 'runtime.js').read_text(encoding='utf-8')

xdc = re.search(r'<x-dc>(.*)</x-dc>', src, re.S).group(1)
helmet = re.search(r'<helmet>(.*?)</helmet>', xdc, re.S).group(1)
markup = xdc.replace(re.search(r'<helmet>.*?</helmet>', xdc, re.S).group(0), '').strip()
markup = re.sub(r'<!--.*?-->', '', markup, flags=re.S)
logic = re.search(r'<script type="text/x-dc"[^>]*>(.*?)</script>', src, re.S).group(1)

# Ajustes: agregar "Empezar de cero" para borrar los datos de prueba de este celular.
old_settings = "const settings = ['Notificaciones', 'Recordatorios', 'Privacidad', 'Ayuda'].map((l) => ({ l: l }));"
assert old_settings in logic, 'no encontré la lista de Ajustes'
logic = logic.replace(old_settings, """const settings = ['Notificaciones', 'Recordatorios', 'Privacidad', 'Ayuda'].map((l) => ({ l: l, go: () => {} }))
      .concat([{ l: 'Empezar de cero (borrar mis datos de este celular)', go: () => { if (window.confirm('¿Borrar todo lo que marcaste en este celular y empezar de cero?')) window.zilReset(); } }]);""")
old_btn = '<sc-for list="{{ settings }}" as="o" hint-placeholder-count="4">\n            <button type="button" style='
assert old_btn in markup, 'no encontré el botón de Ajustes'
markup = markup.replace(old_btn, '<sc-for list="{{ settings }}" as="o" hint-placeholder-count="4">\n            <button type="button" onClick="{{ o.go }}" style=')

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
</style>
</head>
<body>
<div id="app"></div>
<template id="tpl">
{markup}
</template>
<script>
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
