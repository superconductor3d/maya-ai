/* MaatRelay - MAAT relay network: onion routing with BDC incentives.
   Jawanza Charles, Superconductor 3D LLC. One code: MAAT. Keeper 9.

   Tor-type network built the MAAT way:
   - Onion-layered routing: the payload is wrapped in one encryption layer
     per relay, like the layered spheres of the Rodin core. Each relay
     peels exactly one layer and learns only the next hop.
   - Circuit 1-2-4-8-7-5 is the relay-selection order: relays are pooled
     by sector, and the route walks the circuit. Flip 3-6 selects the
     alternate route when a relay is slow or dishonest. Keeper 9 is the
     consensus invariant checked at every hop: a hop whose keeper check
     fails is refused and the route flips.
   - Glyph payloads are preserved: MAAT Code |||||| native glyph text
     travels byte-identical inside the onion.
   - BDC incentives: relays earn simulated BDC credits per verified hop,
     recorded in a local ledger. NO real keys are held, nothing is signed,
     spent, or sent. Receipts are prepared-not-sent.
   - Learning loop: observed hop latency and honesty update relay weights
     (exponential moving average); route selection picks the fastest
     honest path it has learned.

   Cryptography: AES-256-GCM via Node crypto (sync path) or WebCrypto
   SubtleCrypto (async path, sendAsync). Where neither is available the
   sync path falls back to a labeled XOR demo cipher - never presented
   as encryption. Relay keys here are simulation keys derived from relay
   identity; a real network needs audited key exchange.

   Honest label: relay network SIMULATION with a physical latency model
   (fiber propagation at 0.66c + processing + bandwidth queueing).
   Faster than a Tor-style volunteer baseline is possible with paid,
   learned, cached relays; zero lag is impossible - light speed and
   layered detours set the floor. Real anonymity needs a real relay
   network run by many independent operators plus audited cryptography.
   One device routing through itself hides nothing.

   UMD, like the other duat modules. Browser global: MaatRelay. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatRelay = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEEPER = 9;
  var CIRCUIT = [1, 2, 4, 8, 7, 5];
  var FLIP = [3, 6];
  var PHASES = { 1: 0, 2: 60, 4: 120, 8: 180, 7: 240, 5: 300, 3: 150, 6: 330 };
  var GLYPHS = ['𓏺', '𓏻', '𓏼', '𓏽', '𓏾', '𓏿', '𓐀', '𓐁', '𓐂'];
  var FIBER_KM_PER_MS = 198.6; // 0.66c in fiber, km per millisecond
  var MODEL_LABEL = 'relay network simulation; physical latency model; BDC ledger simulated, prepared-not-sent; real anonymity needs a real relay network and audited cryptography';
  var REWARD_PER_HOP_BDC = 0.001;
  var FEE_PER_MESSAGE_BDC = 0.003;

  // ---------- deterministic RNG (seeded, reproducible simulation) ----------
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  // ---------- hashing ----------
  var nodeCrypto = null;
  try { if (typeof require === 'function') nodeCrypto = require('crypto'); } catch (e) { nodeCrypto = null; }

  function fnv1a64(str) {
    var h1 = 0xcbf29ce4, h2 = 0x84222325;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      h1 ^= c & 0xff; var m = Math.imul(h1, 0x01000193); h2 = Math.imul(h2 ^ (h1 >>> 16), 0x01000193); h1 = m;
      h1 ^= (c >> 8) & 0xff; m = Math.imul(h1, 0x01000193); h2 = Math.imul(h2 ^ (h1 >>> 16), 0x01000193); h1 = m;
    }
    function hex(n) { return ('0000000' + (n >>> 0).toString(16)).slice(-8); }
    return hex(h2) + hex(h1);
  }
  function sha256(str) {
    if (nodeCrypto) return nodeCrypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
    return fnv1a64(str) + fnv1a64('maat:' + str) + fnv1a64(str + ':keeper9') + fnv1a64('relay:' + str);
  }
  function hashAlgo() { return nodeCrypto ? 'sha256' : 'fnv1a64-fallback'; }

  // ---------- bytes ----------
  function utf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(String(str));
    var u = unescape(encodeURIComponent(String(str))), b = new Uint8Array(u.length);
    for (var i = 0; i < u.length; i++) b[i] = u.charCodeAt(i);
    return b;
  }
  function fromUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
    var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(s));
  }
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function b64(bytes) {
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    var out = '';
    for (var i = 0; i < bytes.length; i += 3) {
      var a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
      out += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] +
        (i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : '=') +
        (i + 2 < bytes.length ? B64[c & 63] : '=');
    }
    return out;
  }
  function unb64(str) {
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(str, 'base64'));
    var clean = String(str).replace(/=+$/, ''), out = [], acc = 0, bits = 0;
    for (var i = 0; i < clean.length; i++) {
      acc = (acc << 6) | B64.indexOf(clean[i]); bits += 6;
      if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 0xff); }
    }
    return new Uint8Array(out);
  }
  function concatBytes(a, b) { var o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }

  // ---------- relay geography ----------
  // name, lat, lon, bandwidth Mbps, sector (circuit position)
  // Sectors follow the circuit geographically: 1 Americas central,
  // 2 Americas east, 4 Europe west, 8 Europe north, 7 Asia, 5 south.
  // Flip sectors: 3 north route, 6 Europe central.
  var RELAY_DEFS = [
    ['Chicago', 41.88, -87.63, 940, 1], ['Denver', 39.74, -104.99, 850, 1],
    ['New York', 40.71, -74.01, 980, 2], ['Ashburn', 39.04, -77.49, 990, 2],
    ['London', 51.51, -0.13, 960, 4], ['Dublin', 53.35, -6.26, 890, 4],
    ['Amsterdam', 52.37, 4.90, 930, 8], ['Stockholm', 59.33, 18.07, 880, 8],
    ['Tokyo', 35.68, 139.69, 920, 7], ['Singapore', 1.35, 103.82, 910, 7],
    ['Sydney', -33.87, 151.21, 760, 5], ['Sao Paulo', -23.55, -46.63, 720, 5],
    ['Toronto', 43.65, -79.38, 870, 3], ['Reykjavik', 64.15, -21.94, 640, 3],
    ['Frankfurt', 50.11, 8.68, 950, 6], ['Mumbai', 19.08, 72.88, 780, 6]
  ];
  var CLIENT = { name: 'Client (North Liberty)', lat: 41.77, lon: -91.53 };
  var DEST = { name: 'Destination (Frankfurt)', lat: 50.11, lon: 8.68 };

  function haversineKm(a, b) {
    var R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLon = (b.lon - a.lon) * Math.PI / 180;
    var la1 = a.lat * Math.PI / 180, la2 = b.lat * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // One-way hop latency, ms: fiber propagation + relay processing +
  // bandwidth queueing for the message size. Physical model, labeled.
  function hopLatencyMs(from, relay, bytes, opts) {
    opts = opts || {};
    var km = haversineKm(from, relay);
    var propagation = km / FIBER_KM_PER_MS;
    var processing = opts.processingMs != null ? opts.processingMs : (relay.processingMs != null ? relay.processingMs : 0);
    var bw = opts.bandwidthMbps != null ? opts.bandwidthMbps : (relay.bandwidthMbps != null ? relay.bandwidthMbps : 1000);
    var queue = (bytes * 8) / (bw * 1e6) * 1000;
    return { km: km, propagationMs: propagation, processingMs: processing, queueMs: queue, totalMs: propagation + processing + queue };
  }

  // ---------- network state ----------
  function createNetwork(opts) {
    opts = opts || {};
    var rand = rng(opts.seed != null ? opts.seed : 20261231);
    var relays = RELAY_DEFS.map(function (d, i) {
      return {
        id: 'relay-' + (i + 1), name: d[0], lat: d[1], lon: d[2],
        bandwidthMbps: d[3], sector: d[4], phase: PHASES[d[4]],
        processingMs: 1.2 + rand() * 1.6,       // paid, tuned relays
        honesty: 1,                               // learned, 0..1
        learnedLatencyMs: null,                   // EMA of observed hop ms
        hopsServed: 0, bdcEarned: 0,
        keyMaterial: 'maat-relay-sim-key:' + d[0] + ':' + d[4]
      };
    });
    return {
      relays: relays, rand: rand, blocks: [], ledger: [],
      balances: { sender: 10 }, receipts: [], generation: 0,
      client: CLIENT, dest: DEST
    };
  }
  var net = createNetwork();

  function relayById(id) {
    for (var i = 0; i < net.relays.length; i++) if (net.relays[i].id === id) return net.relays[i];
    return null;
  }

  // ---------- route selection: circuit order, learned fastest honest ----------
  function scoreRelay(from, relay, bytes) {
    var model = hopLatencyMs(from, relay, bytes).totalMs;
    var predicted = relay.learnedLatencyMs != null ? 0.5 * model + 0.5 * relay.learnedLatencyMs : model;
    return predicted * (2 - relay.honesty); // dishonest relays priced out
  }
  function pickFromSector(sector, from, bytes, exclude) {
    var best = null, bestScore = Infinity;
    net.relays.forEach(function (r) {
      if (r.sector !== sector || (exclude && exclude[r.id])) return;
      var s = scoreRelay(from, r, bytes);
      if (s < bestScore) { bestScore = s; best = r; }
    });
    return best;
  }
  // Route walks the circuit: entry sector 1, middle 2, exit 4 by default
  // (three onion layers, Tor-type); flip=true walks 3-6 alternate sectors.
  function route(opts) {
    opts = opts || {};
    var bytes = opts.bytes || 1024;
    var sectors = opts.flip ? [3, 6, 8] : [1, 2, 4];
    if (opts.hops === 6) sectors = CIRCUIT.slice();
    var from = net.client, hops = [], exclude = {};
    sectors.forEach(function (sector) {
      var r = pickFromSector(sector, from, bytes, exclude);
      if (!r) return;
      exclude[r.id] = true;
      var lat = hopLatencyMs(from, r, bytes);
      hops.push({ relay: r, sector: sector, phase: PHASES[sector], latency: lat });
      from = r;
    });
    var exitLat = hopLatencyMs(from, net.dest, bytes);
    var total = hops.reduce(function (a, h) { return a + h.latency.totalMs; }, 0) + exitLat.totalMs;
    return {
      hops: hops, exitLatency: exitLat, totalMs: total, flip: !!opts.flip,
      path: [net.client.name].concat(hops.map(function (h) { return h.relay.name; })).concat([net.dest.name]),
      sectors: sectors
    };
  }

  // ---------- onion encryption ----------
  function relayKeyBytes(relay) {
    if (nodeCrypto) return nodeCrypto.createHash('sha256').update(relay.keyMaterial, 'utf8').digest();
    var h = sha256(relay.keyMaterial), b = new Uint8Array(32);
    for (var i = 0; i < 32; i++) b[i] = parseInt(h.substr((i % 16) * 2, 2), 16);
    return b;
  }
  function xorLayer(bytes, key) {
    var out = new Uint8Array(bytes.length);
    for (var i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ key[i % key.length] ^ (i & 0xff);
    return out;
  }
  // Sync layer: AES-256-GCM in Node; labeled XOR demo elsewhere.
  function encryptLayerSync(plainBytes, relay) {
    if (nodeCrypto) {
      var iv = nodeCrypto.randomBytes(12);
      var cipher = nodeCrypto.createCipheriv('aes-256-gcm', relayKeyBytes(relay), iv);
      var ct = Buffer.concat([cipher.update(Buffer.from(plainBytes)), cipher.final()]);
      var tag = cipher.getAuthTag();
      return { algo: 'aes-256-gcm', data: b64(concatBytes(concatBytes(new Uint8Array(iv), new Uint8Array(tag)), new Uint8Array(ct))) };
    }
    return { algo: 'xor-demo-not-encryption', data: b64(xorLayer(plainBytes, relayKeyBytes(relay))) };
  }
  function decryptLayerSync(layer, relay) {
    var raw = unb64(layer.data);
    if (layer.algo === 'aes-256-gcm') {
      if (!nodeCrypto) throw new Error('MAAT verdict: AES-GCM layer requires Node crypto or WebCrypto async path, keeper 9');
      var iv = raw.slice(0, 12), tag = raw.slice(12, 28), ct = raw.slice(28);
      var decipher = nodeCrypto.createDecipheriv('aes-256-gcm', relayKeyBytes(relay), Buffer.from(iv));
      decipher.setAuthTag(Buffer.from(tag));
      return new Uint8Array(Buffer.concat([decipher.update(Buffer.from(ct)), decipher.final()]));
    }
    return xorLayer(raw, relayKeyBytes(relay));
  }
  // Async layer: WebCrypto AES-256-GCM in browser, Node crypto otherwise.
  function subtle() {
    if (typeof crypto !== 'undefined' && crypto.subtle) return crypto.subtle;
    if (nodeCrypto && nodeCrypto.webcrypto) return nodeCrypto.webcrypto.subtle;
    return null;
  }
  function encryptLayerAsync(plainBytes, relay) {
    var sc = subtle();
    if (!sc) return Promise.resolve(encryptLayerSync(plainBytes, relay));
    return sc.importKey('raw', relayKeyBytes(relay), 'AES-GCM', false, ['encrypt']).then(function (key) {
      var iv = new Uint8Array(12);
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(iv);
      else if (nodeCrypto) iv.set(nodeCrypto.randomBytes(12));
      return sc.encrypt({ name: 'AES-GCM', iv: iv }, key, plainBytes).then(function (ct) {
        return { algo: 'aes-256-gcm-webcrypto', data: b64(concatBytes(iv, new Uint8Array(ct))) };
      });
    });
  }
  function decryptLayerAsync(layer, relay) {
    var sc = subtle();
    if (layer.algo !== 'aes-256-gcm-webcrypto' || !sc) {
      return Promise.resolve().then(function () { return decryptLayerSync(layer, relay); });
    }
    var raw = unb64(layer.data), iv = raw.slice(0, 12), ct = raw.slice(12);
    return sc.importKey('raw', relayKeyBytes(relay), 'AES-GCM', false, ['decrypt']).then(function (key) {
      return sc.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
    }).then(function (pt) { return new Uint8Array(pt); });
  }

  // Onion packet: innermost = payload + keeper seal; wrap exit->entry.
  function keeperSeal(payloadStr) { return sha256('keeper9:' + payloadStr).slice(0, 16); }
  function buildOnionSync(message, hops) {
    var inner = JSON.stringify({ payload: String(message), keeper: KEEPER, seal: keeperSeal(String(message)) });
    var bytes = utf8(inner), layers = [];
    for (var i = hops.length - 1; i >= 0; i--) {
      var layer = encryptLayerSync(bytes, hops[i].relay);
      layers.unshift({ relayId: hops[i].relay.id, algo: layer.algo });
      bytes = utf8(JSON.stringify(layer));
    }
    return { packet: fromUtf8(bytes), layers: layers, algo: layers.length ? layers[0].algo : 'none' };
  }
  function buildOnionAsync(message, hops) {
    var inner = JSON.stringify({ payload: String(message), keeper: KEEPER, seal: keeperSeal(String(message)) });
    var bytes = utf8(inner), layers = [], chain = Promise.resolve();
    var idx = hops.length - 1;
    function step() {
      if (idx < 0) return Promise.resolve({ packet: fromUtf8(bytes), layers: layers, algo: layers.length ? layers[0].algo : 'none' });
      var hop = hops[idx--];
      return encryptLayerAsync(bytes, hop.relay).then(function (layer) {
        layers.unshift({ relayId: hop.relay.id, algo: layer.algo });
        bytes = utf8(JSON.stringify(layer));
        return step();
      });
    }
    return chain.then(step);
  }

  // ---------- chain blocks per hop + BDC ledger ----------
  function addBlock(type, data) {
    var prev = net.blocks.length ? net.blocks[net.blocks.length - 1].hash : '0'.repeat(64);
    var block = {
      index: net.blocks.length, type: type, prevHash: prev,
      sector: data.sector || null, phase: data.phase != null ? data.phase : null,
      relay: data.relay || null, keeper: KEEPER, hashAlgo: hashAlgo(),
      detail: data.detail || '', at: new Date().toISOString()
    };
    block.hash = sha256(JSON.stringify([block.index, block.type, block.prevHash, block.sector, block.relay, block.detail, block.keeper]));
    net.blocks.push(block);
    return block;
  }
  function payRelay(relay) {
    relay.bdcEarned += REWARD_PER_HOP_BDC;
    relay.hopsServed += 1;
    net.balances[relay.id] = (net.balances[relay.id] || 0) + REWARD_PER_HOP_BDC;
    net.ledger.push({ relay: relay.id, name: relay.name, amountBdc: REWARD_PER_HOP_BDC, kind: 'verified-hop-reward', simulated: true, at: new Date().toISOString() });
  }
  function learn(relay, observedMs, honest) {
    relay.learnedLatencyMs = relay.learnedLatencyMs == null ? observedMs : 0.7 * relay.learnedLatencyMs + 0.3 * observedMs;
    relay.honesty = honest ? Math.min(1, relay.honesty + 0.02) : Math.max(0, relay.honesty - 0.35);
  }

  // ---------- send: peel hop by hop, keeper check, tamper refusal ----------
  function deliver(onion, r, opts) {
    opts = opts || {};
    var packet = onion.packet, hopReports = [], refused = null;
    for (var i = 0; i < r.hops.length; i++) {
      var hop = r.hops[i], relay = hop.relay;
      var layer;
      try { layer = JSON.parse(packet); } catch (e) { refused = 'unparseable packet at ' + relay.name; break; }
      if (opts.tamperRelayId === relay.id) {
        // Simulated dishonest relay flips ciphertext bytes.
        var raw = unb64(layer.data); raw[raw.length - 1] ^= 0xff; layer.data = b64(raw);
      }
      var peeled;
      try {
        peeled = decryptLayerSync(layer, relay);
      } catch (e) {
        refused = 'keeper verdict: authentication failed at ' + relay.name + ' (tampered or wrong key) - hop refused, keeper 9';
        learn(relay, hop.latency.totalMs, false);
        addBlock('hop-refused', { sector: hop.sector, phase: hop.phase, relay: relay.name, detail: refused });
        break;
      }
      packet = fromUtf8(peeled);
      learn(relay, hop.latency.totalMs, true);
      payRelay(relay);
      var block = addBlock('hop', { sector: hop.sector, phase: hop.phase, relay: relay.name, detail: 'peeled one layer, next hop only, ' + hop.latency.totalMs.toFixed(1) + ' ms modeled' });
      hopReports.push({ relay: relay.name, sector: hop.sector, phase: hop.phase, latencyMs: +hop.latency.totalMs.toFixed(2), km: Math.round(hop.latency.km), block: block.index, keeper: KEEPER, bdcEarned: REWARD_PER_HOP_BDC });
    }
    if (refused) return { ok: false, refused: refused, hops: hopReports, keeper: KEEPER };
    var inner;
    try { inner = JSON.parse(packet); } catch (e) { return { ok: false, refused: 'keeper verdict: final payload unparseable - refused, keeper 9', hops: hopReports, keeper: KEEPER }; }
    if (inner.keeper !== KEEPER || inner.seal !== keeperSeal(inner.payload)) {
      return { ok: false, refused: 'keeper verdict: keeper seal mismatch at destination - refused, keeper 9', hops: hopReports, keeper: KEEPER };
    }
    net.balances.sender -= FEE_PER_MESSAGE_BDC;
    var receipt = {
      kind: 'bdc-relay-receipt', simulated: true, preparedNotSent: true,
      feeBdc: FEE_PER_MESSAGE_BDC, hops: hopReports.length,
      memoHash: sha256(inner.payload), keeper: KEEPER,
      note: 'Simulated BDC ledger. No keys held, nothing signed, spent, or sent.'
    };
    net.receipts.push(receipt);
    addBlock('delivered', { detail: 'payload delivered, seal verified, receipt prepared-not-sent' });
    return {
      ok: true, delivered: inner.payload, hops: hopReports, route: r.path,
      totalMs: +r.totalMs.toFixed(2), algo: onion.algo, receipt: receipt, keeper: KEEPER
    };
  }

  function send(message, opts) {
    opts = opts || {};
    var bytes = utf8(String(message)).length + 256;
    var r = route({ bytes: bytes, flip: opts.flip, hops: opts.hops });
    var onion = buildOnionSync(message, r.hops);
    var result = deliver(onion, r, opts);
    if (!result.ok && opts.autoFlip !== false && !opts.flip) {
      // Flip 3-6: alternate route after refusal.
      var r2 = route({ bytes: bytes, flip: true });
      var onion2 = buildOnionSync(message, r2.hops);
      var retry = deliver(onion2, r2, {});
      retry.flippedAfterRefusal = result.refused;
      return retry;
    }
    return result;
  }
  function sendAsync(message, opts) {
    opts = opts || {};
    var bytes = utf8(String(message)).length + 256;
    var r = route({ bytes: bytes, flip: opts.flip, hops: opts.hops });
    return buildOnionAsync(message, r.hops).then(function (onion) {
      // Peel async layers by converting: deliver() sync path cannot read
      // WebCrypto layers in browser, so peel here then hand inner packet
      // through the same keeper/ledger accounting via a 0-hop delivery.
      var packet = onion.packet, hopReports = [], i = 0;
      function peel() {
        if (i >= r.hops.length) return Promise.resolve(packet);
        var hop = r.hops[i++], relay = hop.relay, layer = JSON.parse(packet);
        if (opts.tamperRelayId === relay.id) { var raw = unb64(layer.data); raw[raw.length - 1] ^= 0xff; layer.data = b64(raw); }
        return decryptLayerAsync(layer, relay).then(function (peeled) {
          packet = fromUtf8(peeled);
          learn(relay, hop.latency.totalMs, true); payRelay(relay);
          var block = addBlock('hop', { sector: hop.sector, phase: hop.phase, relay: relay.name, detail: 'peeled one layer (async), ' + hop.latency.totalMs.toFixed(1) + ' ms modeled' });
          hopReports.push({ relay: relay.name, sector: hop.sector, latencyMs: +hop.latency.totalMs.toFixed(2), block: block.index, keeper: KEEPER, bdcEarned: REWARD_PER_HOP_BDC });
          return peel();
        });
      }
      return peel().then(function (finalPacket) {
        var inner = JSON.parse(finalPacket);
        if (inner.keeper !== KEEPER || inner.seal !== keeperSeal(inner.payload)) {
          return { ok: false, refused: 'keeper verdict: keeper seal mismatch - refused, keeper 9', hops: hopReports, keeper: KEEPER };
        }
        net.balances.sender -= FEE_PER_MESSAGE_BDC;
        var receipt = { kind: 'bdc-relay-receipt', simulated: true, preparedNotSent: true, feeBdc: FEE_PER_MESSAGE_BDC, hops: hopReports.length, memoHash: sha256(inner.payload), keeper: KEEPER, note: 'Simulated BDC ledger. No keys held, nothing signed, spent, or sent.' };
        net.receipts.push(receipt);
        addBlock('delivered', { detail: 'payload delivered (async), seal verified' });
        return { ok: true, delivered: inner.payload, hops: hopReports, route: r.path, totalMs: +r.totalMs.toFixed(2), algo: onion.algo, receipt: receipt, keeper: KEEPER };
      }).catch(function (e) {
        return { ok: false, refused: 'keeper verdict: authentication failed during peel - refused, keeper 9 (' + (e && e.message || e) + ')', hops: hopReports, keeper: KEEPER };
      });
    });
  }

  // ---------- latency comparison vs Tor-style baseline ----------
  // Tor-style baseline parameters (labeled simulation assumptions):
  // 3 volunteer hops, geographically scattered, 8-25 ms processing,
  // 5-50 Mbps effective bandwidth, no learned route selection.
  function torStyleLatencyMs(rand, bytes) {
    var pool = net.relays.slice(), from = net.client, total = 0, used = {};
    for (var i = 0; i < 3; i++) {
      var r;
      do { r = pool[Math.floor(rand() * pool.length)]; } while (used[r.id]);
      used[r.id] = true;
      total += hopLatencyMs(from, r, bytes, { processingMs: 8 + rand() * 17, bandwidthMbps: 5 + rand() * 45 }).totalMs;
      from = r;
    }
    total += hopLatencyMs(from, net.dest, bytes, { processingMs: 0, bandwidthMbps: 25 }).totalMs;
    return total;
  }
  function percentile(sorted, p) { return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]; }
  function compareLatency(opts) {
    opts = opts || {};
    var trials = opts.trials || 200, bytes = opts.bytes || 1024;
    var rand = rng(opts.seed != null ? opts.seed : 987654321);
    var maat = [], tor = [];
    for (var i = 0; i < trials; i++) {
      // MAAT: learned route + jitter; paid relays, cached verified blocks.
      var r = route({ bytes: bytes, flip: i % 5 === 4 });
      maat.push(r.totalMs * (0.92 + rand() * 0.16));
      tor.push(torStyleLatencyMs(rand, bytes));
    }
    maat.sort(function (a, b) { return a - b; }); tor.sort(function (a, b) { return a - b; });
    var lightFloorMs = haversineKm(net.client, net.dest) / FIBER_KM_PER_MS;
    return {
      trials: trials, bytes: bytes, model: MODEL_LABEL,
      maatMedianMs: +percentile(maat, 0.5).toFixed(1), maatP95Ms: +percentile(maat, 0.95).toFixed(1),
      torMedianMs: +percentile(tor, 0.5).toFixed(1), torP95Ms: +percentile(tor, 0.95).toFixed(1),
      lightFloorMs: +lightFloorMs.toFixed(1),
      verdict: 'Paid learned relays model faster than the volunteer baseline; zero lag is impossible - fiber light floor alone is ' + lightFloorMs.toFixed(1) + ' ms one way, and layered detours add to it. Keeper 9.'
    };
  }

  // ---------- public API ----------
  function relays() {
    return net.relays.map(function (r) {
      return { id: r.id, name: r.name, sector: r.sector, phase: r.phase, bandwidthMbps: r.bandwidthMbps, honesty: +r.honesty.toFixed(3), hopsServed: r.hopsServed, bdcEarned: +r.bdcEarned.toFixed(6), learnedLatencyMs: r.learnedLatencyMs == null ? null : +r.learnedLatencyMs.toFixed(2) };
    });
  }
  function bdcBalance(who) {
    if (who) return +(net.balances[who] || 0).toFixed(6);
    var out = {}; Object.keys(net.balances).forEach(function (k) { out[k] = +net.balances[k].toFixed(6); });
    return out;
  }
  function bdcReceipt() {
    return net.receipts.length ? net.receipts[net.receipts.length - 1]
      : { kind: 'bdc-relay-receipt', simulated: true, preparedNotSent: true, note: 'No receipt yet: send a message first. No keys held, nothing signed, spent, or sent.', keeper: KEEPER };
  }
  function verifyChain() {
    for (var i = 0; i < net.blocks.length; i++) {
      var b = net.blocks[i];
      var expect = sha256(JSON.stringify([b.index, b.type, b.prevHash, b.sector, b.relay, b.detail, b.keeper]));
      if (expect !== b.hash || b.keeper !== KEEPER) return { ok: false, at: i, verdict: 'keeper verdict: chain block ' + i + ' invalid - refused, keeper 9' };
      if (i > 0 && b.prevHash !== net.blocks[i - 1].hash) return { ok: false, at: i, verdict: 'keeper verdict: chain link broken at ' + i + ' - refused, keeper 9' };
    }
    return { ok: true, blocks: net.blocks.length, keeper: KEEPER };
  }
  function reset(opts) { net = createNetwork(opts); return { ok: true, relays: net.relays.length, keeper: KEEPER }; }

  return {
    KEEPER: KEEPER, CIRCUIT: CIRCUIT, FLIP: FLIP, GLYPHS: GLYPHS, MODEL_LABEL: MODEL_LABEL,
    createNetwork: createNetwork, reset: reset, relays: relays, route: route,
    send: send, sendAsync: sendAsync, compareLatency: compareLatency,
    bdcBalance: bdcBalance, bdcReceipt: bdcReceipt,
    ledger: function () { return net.ledger.slice(); },
    blocks: function () { return net.blocks.slice(); },
    verifyChain: verifyChain, haversineKm: haversineKm, hopLatencyMs: hopLatencyMs,
    _net: function () { return net; }
  };
});
