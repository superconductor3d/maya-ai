/* Maya offline lesson packs v13: precache classroom + audit/voice/upgrades/certificate + listening/talking/idle anim */
const CACHE='maya-v13';
const CORE=['./','./index.html','./index-backup-20261231.html','./lesson.html','./classroom.html','./audit.html','./voice.html','./upgrades.html','./certificate.html','./maya-ask.js?v=9','./anim/listening.webp','./anim/talking.webp','./anim/listening.mp4','./anim/talking.mp4','./anim/idle.mp4','./manifest.webmanifest'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(CORE.map(u=>c.add(u)))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(caches.match(e.request,{ignoreSearch:false}).then(hit=>{const net=fetch(e.request).then(r=>{if(r&&r.ok&&new URL(e.request.url).origin===location.origin){const cp=r.clone();caches.open(CACHE).then(c=>c.put(e.request,cp))}return r}).catch(()=>hit);return hit||net}))});
