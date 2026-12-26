// Service worker del Calendar.
// Primero internet (siempre ves la última versión); si no hay conexión, usa la copia guardada.
// También guarda las librerías externas (Tailwind, fuentes y Firebase) para que la app abra sin internet.
// NO toca las llamadas a Firestore/Auth: esas las maneja Firebase directamente.
var PREFIX = 'calendar-' + self.registration.scope + '-';
var VERSION = PREFIX + '5';
var ARCHIVOS = [
  "./",
  "css/estilos.css",
  "html/agenda.html",
  "html/archivo.html",
  "html/planificacion.html",
  "images/apple-touch-icon.png",
  "images/favicon-32.png",
  "images/favicon.svg",
  "images/foto flores.jpg",
  "images/icon-192.png",
  "images/icon-512.png",
  "images/icon-maskable-512.png",
  "index.html",
  "js/calendario.js",
  "js/extras.js",
  "js/install.js",
  "agenda.html",
  "js/nube.js",
  "js/sw.js",
  "json/manifest.json",
  "sw.js"
];
var EXTERNOS = ['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(ARCHIVOS.map(function (a) { return c.add(a).catch(function () {}); }));
  }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.startsWith(PREFIX) && k !== VERSION; })
                             .map(function (k) { return caches.delete(k); }));
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var propio = url.origin === self.location.origin;
  if (!propio && EXTERNOS.indexOf(url.hostname) === -1) return; // Firestore, Auth, etc.: no interferir

  e.respondWith(
    fetch(propio ? new Request(req, { cache: 'no-cache' }) : req).then(function (resp) {
      if (resp && (resp.ok || resp.type === 'opaque')) {
        var copia = resp.clone();
        caches.open(VERSION).then(function (c) { c.put(req, copia); });
      }
      return resp;
    }).catch(function () {
      return caches.match(req).then(function (r) {
        if (r) return r;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (cs) {
    return cs.length ? cs[0].focus() : self.clients.openWindow('./');
  }));
});
