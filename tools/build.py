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

# Versión en las ventanitas internas para que el celular no muestre una copia vieja guardada.
import time as _t
_V = str(int(_t.time()))
assert "'/yo-extra.html?s='" in logic and 'src="/hoy.html"' in markup
logic = logic.replace("'/yo-extra.html?s='", "'/yo-extra.html?v=" + _V + "&s='")
markup = markup.replace('src="/hoy.html"', 'src="/hoy.html?v=' + _V + '"')

# Ajustes: agregar "Empezar de cero" para borrar los datos de prueba de este celular.
old_settings = "const settings = ['Notificaciones', 'Recordatorios', 'Privacidad', 'Ayuda'].map((l) => ({ l: l }));"
assert old_settings in logic, 'no encontré la lista de Ajustes'
logic = logic.replace(old_settings, """const settings = ['Notificaciones', 'Recordatorios', 'Privacidad', 'Ayuda'].map((l) => ({ l: l, go: l === 'Notificaciones' ? () => set({ sub: 'notif' }) : l === 'Recordatorios' ? () => set({ sub: 'record' }) : () => {} }))
      .concat([{ l: 'Cambiar mi contraseña', go: () => { if (window.zilCambiarClave) window.zilCambiarClave(); } }])
      .concat([{ l: 'Empezar de cero (borrar mi progreso)', go: () => { if (!window.confirm('¿Borrar todo tu progreso y empezar de cero? No se puede deshacer.')) return; const w = window.prompt('Para estar segura, escribe la palabra BORRAR (en mayúsculas). Se borran tus finanzas, metas, diario, recuerdos y todo lo demás.'); if (w === null) return; if (['BORRAR', 'DELETE'].indexOf(String(w).trim()) < 0) { window.alert('No escribiste BORRAR, así que no se borró nada. 🌿'); return; } window.zilReset(); } }]);""")
old_btn = '<sc-for list="{{ settings }}" as="o" hint-placeholder-count="4">\n            <button type="button" style='
assert old_btn in markup, 'no encontré el botón de Ajustes'
markup = markup.replace(old_btn, '<sc-for list="{{ settings }}" as="o" hint-placeholder-count="4">\n            <button type="button" onClick="{{ o.go }}" style=')

# Candados: los pone la coach desde su panel (public/coach.html). Sin datos, los de siempre.
old_locked = "const LOCKED = { habitos: 1, conciencia: 1 };"
assert old_locked in logic, 'no encontré los candados'
logic = logic.replace(old_locked, "const LOCKED = window.zilCandados || { habitos: 1, conciencia: 1 };")

# Nombre, correo y cerrar sesión de la usuaria que entró.
for a, b in [('Hola, [NOMBRE]', 'Hola, {{ zilName }}'), ('>[NOMBRE]<', '>{{ zilName }}<'), ('[correo@ejemplo.com]', '{{ zilEmail }}')]:
    assert a in markup, a
    markup = markup.replace(a, b)
logout_btn = '<button type="button" style="border: 0; background: #FFFFFF; padding: 0 16px; min-height: 56px; display: flex; align-items: center; text-align: left; font-size: 16px; font-weight: 700; color: #B5543A">Cerrar sesión</button>'
assert logout_btn in markup, 'no encontré Cerrar sesión'
markup = markup.replace(logout_btn, logout_btn.replace('<button type="button" ', '<button type="button" onClick="{{ zilLogout }}" '))

perfil_btn = '''<button type="button" style="border: 0; border-bottom: 1px solid #EFE4D4; background: #FFFFFF; padding: 0 16px; min-height: 56px; display: flex; align-items: center; justify-content: space-between; text-align: left; font-size: 16px; font-weight: 600; color: #33241B">
            <span>Mi perfil</span>'''
assert perfil_btn in markup, 'no encontré Mi perfil'
markup = markup.replace(perfil_btn, perfil_btn.replace('<button type="button" ', '<button type="button" onClick="{{ zilProfile }}" ', 1))

PERFIL = '''<template id="perfil-tpl">
<div class="zp" role="dialog" aria-modal="true" aria-labelledby="zp-title">
  <div class="zp-in">
    <div class="zp-top">
      <button type="button" id="zp-back" class="zp-round" aria-label="Volver"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#33241B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg></button>
      <span class="zp-backtxt">Volver</span>
    </div>
    <h1 id="zp-title">Mi <span>perfil</span></h1>
    <p id="zp-msg" class="zp-msg" role="status" hidden></p>

    <div id="zp-view">
      <div class="zp-card">
        <button type="button" class="zp-row zp-rowb" data-zf="nombre"><span>Nombre</span><b id="zp-v-nombre"></b><i aria-hidden="true">›</i></button>
        <button type="button" class="zp-row zp-rowb" data-zf="edad"><span>Edad</span><b id="zp-v-edad"></b><i aria-hidden="true">›</i></button>
        <button type="button" class="zp-row zp-rowb" data-zf="email"><span>Correo</span><b id="zp-v-email"></b><i aria-hidden="true">›</i></button>
        <button type="button" class="zp-row zp-rowb" data-zf="clave"><span>Contraseña</span><b>••••••••</b><i aria-hidden="true">›</i></button>
      </div>
      <!-- antes: un solo botón para editar todo junto. Ahora cada fila abre su ventanita. -->
      <button type="button" id="zp-edit" class="zp-main" hidden>Editar mi información</button>
      <p class="zp-help">Toca lo que quieras cambiar.</p>
    </div>

    <form id="zp-form" class="zp-card zp-form" hidden novalidate>
      <label for="zp-nombre">Nombre</label>
      <input id="zp-nombre" type="text" autocomplete="name">
      <label for="zp-edad">Edad</label>
      <input id="zp-edad" type="number" inputmode="numeric" min="1" max="120">
      <label for="zp-email">Correo</label>
      <input id="zp-email" type="email" autocomplete="email" autocapitalize="off" spellcheck="false">
      <label for="zp-pass">Nueva contraseña <small>(déjala vacía si no la cambias)</small></label>
      <input id="zp-pass" type="password" autocomplete="new-password">
      <label for="zp-pass2">Repite la nueva contraseña</label>
      <input id="zp-pass2" type="password" autocomplete="new-password">
      <div class="zp-btns">
        <button type="button" id="zp-cancel" class="zp-ghost">Cancelar</button>
        <button type="submit" id="zp-send" class="zp-main">Enviar código</button>
      </div>
    </form>

    <form id="zp-code" class="zp-card zp-form" hidden novalidate>
      <p class="zp-codehelp">Te mandamos un código a <b id="zp-code-email"></b>. Escríbelo aquí para guardar los cambios.</p>
      <label for="zp-otp">Código</label>
      <input id="zp-otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10">
      <div class="zp-btns">
        <button type="button" id="zp-resend" class="zp-ghost">Reenviar código</button>
        <button type="submit" id="zp-confirm" class="zp-main">Confirmar</button>
      </div>
    </form>
  </div>
</div>
</template>'''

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
    <button type="button" id="login-forgot" class="zil-link">Olvidé mi contraseña</button>
    <div id="login-code" hidden class="zil-code"><div class="zil-cbox" role="dialog" aria-modal="true" aria-labelledby="login-ctit">
      <button type="button" id="login-back" class="zil-back">‹ Volver</button>
      <h2 id="login-ctit" class="zil-ch">Revisa tu correo 🔐</h2>
      <p class="zil-ctx"><span>Te mandamos un código a</span> <b id="login-cmail"></b><span>. Escríbelo aquí para entrar.</span></p>
      <label for="login-otp">Código</label>
      <input id="login-otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456">
      <label class="zil-rem"><input type="checkbox" id="login-rem" checked> Recordar en este aparato (no volver a pedir)</label>
      <p id="login-cerr" class="zil-err" role="alert" hidden></p>
      <button id="login-cbtn" type="submit">Entrar</button>
      <button type="button" id="login-resend" class="zil-link">Mandar otro código</button>
      <p class="zil-note" style="margin:0">Si no lo ves, revisa en spam o promociones.</p>
    </div></div>
    <p class="zil-note">¿No tienes cuenta? Pídesela a tu coach.</p>
  </form>
</div>
</template>'''

page = f"""<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<title>Método ZIL</title>
<meta name="theme-color" content="#F7F0E6">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Método ZIL">
<link rel="manifest" href="/manifest.webmanifest">
<script src="/i18n-en.js"></script>
<script src="/theme.js"></script>
<link rel="icon" href="/icon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
{helmet.strip()}
<script>
/* La app no se agranda ni se achica con los dedos; solo el mapa de Mi 2027 (que va en su propio marco). */
(function(){{var no=function(e){{e.preventDefault();}};
document.addEventListener('gesturestart',no,{{passive:false}});document.addEventListener('gesturechange',no,{{passive:false}});document.addEventListener('gestureend',no,{{passive:false}});
document.addEventListener('touchmove',function(e){{if(e.touches&&e.touches.length>1)e.preventDefault();}},{{passive:false}});
document.addEventListener('wheel',function(e){{if(e.ctrlKey)e.preventDefault();}},{{passive:false}});
}})();
</script>
<style>
html,body{{height:100%;margin:0;background:#F7F0E6;-webkit-text-size-adjust:100%;touch-action:pan-x pan-y}}
button,a,input,select,textarea,label{{touch-action:manipulation}}
#app{{height:100%}}
#app>div{{width:100%!important;max-width:520px;height:100%!important;margin:0 auto}}
/* Tablet y pantallas grandes: la app se abre y las tarjetas se acomodan en más columnas */
@media (min-width:700px){{#app>div{{max-width:820px}}.zgrid{{grid-template-columns:repeat(3,minmax(0,1fr))!important}}}}
@media (min-width:1100px){{#app>div{{max-width:1000px}}.zgrid{{grid-template-columns:repeat(4,minmax(0,1fr))!important}}}}
#app .zs{{padding-top:env(safe-area-inset-top,0px)}}
#app nav{{margin-bottom:calc(16px + env(safe-area-inset-bottom,0px))!important}}
input,textarea{{font-size:16px!important}}
button{{-webkit-tap-highlight-color:transparent}}
.zil-login{{min-height:100%;display:flex;align-items:center;justify-content:center;padding:24px 20px calc(24px + env(safe-area-inset-bottom,0px));box-sizing:border-box;font-family:'Outfit',system-ui,sans-serif;color:#33241B}}
.zil-card{{width:100%;max-width:380px;display:flex;flex-direction:column;gap:8px}}
.zil-z{{width:72px;height:72px;border-radius:50%;background:#6B7043;color:#fff;font-weight:700;font-size:32px;display:flex;align-items:center;justify-content:center;align-self:center;margin-bottom:6px}}
.zil-card h1{{margin:0;text-align:center;font-family:'DM Serif Display',Georgia,serif;font-weight:400;font-size:38px;line-height:1.05}}
.zil-card h1 span{{color:#A34A30}}
.zil-sub{{margin:0 0 14px;text-align:center;color:#6E5A4B;font-size:16px}}
.zil-card label{{font-size:14px;font-weight:600;color:#5B4739;margin-top:6px}}
.zil-card input{{border:2px solid #E2D2BC;border-radius:14px;background:#FFFDF9;min-height:50px;padding:0 14px;color:#33241B;font-family:inherit;box-sizing:border-box;width:100%}}
.zil-card input:focus{{outline:none;border-color:#C9973B}}
.zil-card button{{margin-top:12px;border:0;border-radius:999px;background:#9C4A2F;color:#fff;font-family:inherit;font-weight:700;font-size:17px;min-height:52px;cursor:pointer}}
.zil-card button:disabled{{opacity:.7}}
.zil-card button[hidden],.zil-code[hidden]{{display:none}}
.zil-code{{position:fixed;inset:0;z-index:50;background:rgba(46,32,22,.45);display:flex;align-items:center;justify-content:center;padding:18px;overflow-y:auto;box-sizing:border-box}}
.zil-cbox{{position:relative;width:100%;max-width:380px;margin:auto;background:#FBF6EE;border-radius:26px;padding:58px 20px 18px;display:flex;flex-direction:column;gap:8px;box-shadow:0 18px 40px rgba(46,32,22,.3);box-sizing:border-box}}
.zil-card .zil-rem{{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:600;color:#5B4739;margin-top:4px;text-align:left}}
.zil-card .zil-rem input{{flex:0 0 22px;width:22px;height:22px;min-height:0;margin:0;padding:0;accent-color:#6B7043}}
.zil-ch{{margin:0;font-family:'DM Serif Display',Georgia,serif;font-weight:400;font-size:28px;color:#33241B}}
.zil-ctx{{margin:0;font-size:15px;line-height:1.45;color:#33241B}}
.zil-card .zil-back{{position:absolute;top:12px;left:12px;margin:0;width:auto;min-height:38px;padding:0 14px;border:0;border-radius:999px;background:#EFE4D4;color:#5B4739;font-weight:700;font-size:14px}}
.zil-card .zil-link{{margin-top:0;background:transparent;color:#6E5A4B;border:0;text-decoration:underline;font-size:15px;min-height:44px}}
.zil-card input[readonly]{{opacity:.65}}
.zil-err{{margin:6px 0 0;background:#F2D9CE;color:#7A2E1C;border-radius:12px;padding:10px 12px;font-size:14px;font-weight:600}}
.zil-note{{margin:10px 0 0;text-align:center;color:#8A7563;font-size:14px}}
.zil-loading{{height:100%;display:flex;align-items:center;justify-content:center;font-family:'Outfit',system-ui,sans-serif;color:#6E5A4B;font-size:16px}}
.zp [hidden]{{display:none!important}}
.env-wrap{{display:flex;flex-direction:column;align-items:center;gap:18px;padding:40px 0 8px}}
.env{{position:relative;width:min(320px,84vw);aspect-ratio:3/2;border:0;background:none;padding:0;cursor:pointer;perspective:900px}}
.env:focus-visible{{outline:3px solid #C9973B;outline-offset:6px;border-radius:12px}}
.env-back{{position:absolute;inset:0;border-radius:10px;background:linear-gradient(160deg,#E9BFA8,#DDA88E);box-shadow:0 14px 28px rgba(120,70,40,.22)}}
.env-paper{{position:absolute;left:7%;right:7%;top:6%;height:84%;z-index:1;border-radius:4px;background:#FFFBF3;display:flex;justify-content:center;padding-top:14px;box-sizing:border-box}}
.env-paper-t{{font-family:'DM Serif Display',Georgia,serif;font-size:22px;color:#A34A30}}
.env-front{{position:absolute;inset:0;z-index:2;border-radius:10px;clip-path:polygon(0 0,50% 56%,100% 0,100% 100%,0 100%);background:linear-gradient(170deg,#F6DCCB,#F0CDB8 60%,#E8BEA6)}}
.env-flap{{position:absolute;left:0;right:0;top:0;height:60%;z-index:3;clip-path:polygon(0 0,100% 0,50% 100%);background:linear-gradient(180deg,#F2D3BF,#E6B79E);transform-origin:top center;border-radius:10px 10px 0 0}}
.env-seal{{position:absolute;left:50%;top:60%;transform:translate(-50%,-50%);z-index:4;width:58px;height:58px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#8A9158,#5A6036);box-shadow:inset 0 0 0 4px rgba(255,255,255,.18),0 3px 8px rgba(74,42,24,.3);display:flex;align-items:center;justify-content:center;font-family:'Dancing Script',cursive;font-size:30px;color:#F4DCC8}}
.env-to{{position:absolute;left:0;right:0;bottom:10%;z-index:4;text-align:center;font-family:'DM Serif Display',Georgia,serif;font-size:21px;color:#A34A30}}
.env-flower{{position:absolute;right:-10px;bottom:-12px;width:56px;height:56px;z-index:5}}
.env-hint{{font-size:15px;font-weight:600;color:#6E5A4B;text-align:center;max-width:300px;line-height:1.4}}
@keyframes zFlap{{0%{{transform:rotateX(0);z-index:3}}49%{{z-index:3}}50%{{z-index:0}}100%{{transform:rotateX(180deg);z-index:0}}}}
@keyframes zPaper{{from{{transform:translateY(0)}}to{{transform:translateY(-62%)}}}}
@keyframes zFade{{from{{opacity:1}}to{{opacity:0}}}}
@keyframes zIn{{from{{opacity:0;transform:translateY(16px)}}to{{opacity:1;transform:none}}}}
.env.opening .env-flap{{animation:zFlap .55s ease forwards}}
.env.opening .env-seal{{animation:zFade .2s ease forwards}}
.env.opening .env-paper{{animation:zPaper .65s ease .45s forwards}}
.letter-in{{animation:zIn .5s ease}}
@media (prefers-reduced-motion: reduce){{.env.opening .env-flap,.env.opening .env-paper,.env.opening .env-seal,.letter-in{{animation:none}}}}
.zp{{position:fixed;inset:0;background:#F7F0E6;z-index:8;overflow-y:auto;font-family:'Outfit',system-ui,sans-serif;color:#33241B}}
.zp-in{{max-width:520px;margin:0 auto;padding:calc(20px + env(safe-area-inset-top,0px)) 20px calc(32px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:14px;box-sizing:border-box}}
.zp-top{{display:flex;align-items:center;gap:8px}}
.zp-round{{width:44px;height:44px;border-radius:50%;border:0;background:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(51,36,27,.08);cursor:pointer}}
.zp-backtxt{{font-size:14px;font-weight:600;color:#6E5A4B}}
.zp h1{{margin:0;font-family:'DM Serif Display',Georgia,serif;font-weight:400;font-size:32px}}
.zp h1 span{{color:#C9973B}}
.zp-card{{background:#fff;border-radius:22px;box-shadow:0 4px 14px rgba(51,36,27,.06);overflow:hidden}}
.zp-row{{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:0 16px;min-height:56px;border-bottom:1px solid #EFE4D4}}
.zp-row:last-child{{border-bottom:0}}
.zp-rowb{{width:100%;border-left:0;border-right:0;border-top:0;background:#fff;font-family:inherit;color:#33241B;cursor:pointer;text-align:left}}
.zp-rowb b{{margin-left:auto}}
.zp-rowb i{{font-style:normal;font-size:22px;color:#8A7563;margin-left:4px}}
.zp-rowb:active{{background:#FBF6EE}}
.zp-row span{{color:#6E5A4B;font-size:15px}}
.zp-row b{{font-size:16px;font-weight:600;text-align:right;overflow-wrap:anywhere}}
.zp-form{{padding:16px;display:flex;flex-direction:column;gap:6px}}
.zp-form label{{font-size:14px;font-weight:600;color:#5B4739;margin-top:6px}}
.zp-form small{{font-weight:500;color:#8A7563}}
.zp-form input{{border:2px solid #E2D2BC;border-radius:14px;background:#FFFDF9;min-height:48px;padding:0 14px;color:#33241B;font-family:inherit;box-sizing:border-box;width:100%}}
.zp-form input:focus{{outline:none;border-color:#C9973B}}
.zp-btns{{display:flex;gap:10px;margin-top:12px;flex-wrap:wrap}}
.zp-main{{flex:1 1 auto;border:0;border-radius:999px;background:#9C4A2F;color:#fff;font-family:inherit;font-weight:700;font-size:16px;min-height:50px;padding:0 20px;cursor:pointer}}
.zp-ghost{{flex:1 1 auto;border:2px solid #9C4A2F;border-radius:999px;background:transparent;color:#9C4A2F;font-family:inherit;font-weight:700;font-size:16px;min-height:50px;padding:0 18px;cursor:pointer}}
.zp-main:disabled,.zp-ghost:disabled{{opacity:.6}}
.zp-help,.zp-codehelp{{margin:0;color:#6E5A4B;font-size:14px;line-height:1.45}}
.zp-msg{{margin:0;border-radius:14px;padding:10px 12px;font-size:14px;font-weight:600;line-height:1.4}}
.zp-msg.ok{{background:#E3E1CC;color:#3E4224}}
.zp-msg.err{{background:#F2D9CE;color:#7A2E1C}}
#zil-status{{position:fixed;left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top,0px));background:#33241B;color:#F7F0E6;font:600 13px 'Outfit',system-ui,sans-serif;padding:8px 14px;border-radius:999px;z-index:9;max-width:90vw;text-align:center}}
</style>
</head>
<body>
<div id="app"></div>
<p id="zil-status" role="status" hidden></p>
{LOGIN}
{PERFIL}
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
