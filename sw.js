// Service worker, served at /main/sw.js so its scope covers the site.
// It never saves anything itself: js/offline.js fills the caches (minutes
// saved for offline, plus the next few tracks), and this answers from them.
// Anything not saved goes to the network as if this weren't here.
'use strict';

var PAGE_TIMEOUT = 4000;
// Media requests differ in headers; the server's Vary shouldn't cause a miss
var MATCH = { ignoreVary: true };

self.addEventListener('install', function() {
  self.skipWaiting();
});

self.addEventListener('activate', function(event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function(event) {
  var request = event.request,
    url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }
  if (request.mode === 'navigate') {
    if (/^\/main\/(tags|player)\//.test(url.pathname)) {
      event.respondWith(page(request, url.origin + url.pathname));
    }
  } else if (/\.mp3$/.test(url.pathname)) {
    event.respondWith(audio(request));
  } else if (/\.(css|js|woff|webp|png|jpe?g)$/.test(url.pathname)) {
    event.respondWith(caches.match(request, MATCH).then(function(saved) {
      return saved || fetch(request);
    }));
  }
});

// Player and tag pages: the live page when there's signal, the saved one when there
// isn't, or when the network takes too long
function page(request, key) {
  return caches.match(key, MATCH).then(function(saved) {
    if (!saved) {
      return fetch(request);
    }
    return new Promise(function(resolve) {
      var timer = setTimeout(function() { resolve(saved); }, PAGE_TIMEOUT);
      fetch(request).then(function(live) {
        clearTimeout(timer);
        resolve(live.status >= 500 ? saved : live);
      }, function() {
        clearTimeout(timer);
        resolve(saved);
      });
    });
  });
}

// Audio elements ask for byte ranges, and Safari won't play without a 206
function audio(request) {
  return caches.match(request.url, MATCH).then(function(saved) {
    var range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
    if (!saved) {
      return fetch(request);
    }
    if (!range || (!range[1] && !range[2])) {
      return saved;
    }
    return saved.blob().then(function(blob) {
      var size = blob.size,
        start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2])),
        end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start >= size || start > end) {
        return new Response(null, {
          status: 416,
          headers: { 'Content-Range': 'bytes */' + size }
        });
      }
      return new Response(blob.slice(start, end + 1), {
        status: 206,
        statusText: 'Partial Content',
        headers: {
          'Content-Type': 'audio/mpeg',
          'Content-Length': String(end - start + 1),
          'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
          'Accept-Ranges': 'bytes'
        }
      });
    });
  });
}
