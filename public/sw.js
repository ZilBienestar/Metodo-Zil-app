/* Método ZIL · recibe los avisos aunque la app esté cerrada. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: 'Método ZIL', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Método ZIL', {
    body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: d.tag || undefined, data: abrir(d.tag),
    requireInteraction: true, renotify: !!d.tag, silent: false, vibrate: [400, 150, 400, 150, 800]
  }));
});
/* La alerta viene como "usuaria|evento|hora|aviso": de ahí sale el día y la hora para abrir el calendario. */
function abrir(tag) {
  var p = String(tag || '').split('|'); if (p[1] === 'inv') return { url: '/?inv=1', inv: 1 }; var at = +p[2];
  if (p.length < 4 || !at) return { url: '/' };
  var t = new Date(at); var o = { d: t.toISOString().slice(0, 10), h: t.getUTCHours(), m: t.getUTCMinutes() };
  return { url: '/?zd=' + o.d + '&zh=' + o.h + '&zm=' + o.m, open: o };
}
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var data = e.notification.data || { url: '/' };
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if ('focus' in list[i]) { if (data.open) list[i].postMessage({ zilOpen: data.open }); if (data.inv) list[i].postMessage({ zilInv: 1 }); return list[i].focus(); } }
    return self.clients.openWindow(data.url || '/');
  }));
});
