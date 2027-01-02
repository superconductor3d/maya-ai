/* Maya offline lesson packs v8: precache classroom + audit/voice/upgrades/certificate, network-first with cache fallback. */
var C='maya-v8-packs';
var ASSETS=['./','index.html','lesson.html','game.html','flashcards.html','battle.html','certificate.html','maya-audit.js','maya-voice.js','maya-upgrades.js'];
self.addEventListener('install',function(e){self.skipWaiting();e.waitUntil(caches.open(C).then(function(c){return c.addAll(ASSETS)}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==C}).map(function(k){return caches.delete(k)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){if(e.request.method!=='GET')return;e.respondWith(fetch(e.request).then(function(r){var copy=r.clone();caches.open(C).then(function(c){c.put(e.request,copy)});return r}).catch(function(){return caches.match(e.request,{ignoreSearch:true})}))});
