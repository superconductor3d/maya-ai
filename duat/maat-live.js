/* MaatLive - LIVE Maya + 3D Forge adapter for MAAT. Jawanza Charles.
   UMD: browser global MaatLive + Node module.exports. No dependencies.

   WHAT THIS IS
   - mayaLive.ask/teach: calls the REAL live Maya brain — the same two
     Supabase edge functions Maya's own page (maya-ai/index.html, brainOnce/
     brainAnswer) races: POST JSON {message, prompt}, reply in
     {reply|text|response}, NO auth/apikey header (the functions are called
     unauthenticated from the browser; provider keys live server-side).
     vortex.html is same-origin with index.html (superconductor3d.github.io),
     so the Origin header — and therefore the CORS verdict — is identical to
     the one live Maya already works under. No secret is needed or stored here.
   - Honest fallback: any failure (offline, timeout, HTTP error, busy/empty
     reply, demo limit) returns the local teaching generator, ALWAYS labeled
     "local fallback, live Maya unreachable: <reason>". Never passed off as live.
   - Demo limit: live Maya's page caps guests at 15 questions/day via
     localStorage 'mayaDemo' (owner/Google-signed-in exempt via 'mayaOwner' /
     'maya_google_token'). This adapter shares that exact counter so MAAT code
     cannot bypass it. Each live call also costs real provider quota — that is
     why ask/teach are async and single-flight per identical prompt.
   - forgeLive: shared 3D scene on the Rodin drive, format-compatible with
     duat/lang.js universe model + forge state (see KEYS). Object CRUD mirrors
     SCENE_BUILTINS (forge.add/select/move/scale/color/delete/duplicate/undo).

   RODIN DRIVE KEYS (files inside rodin-core storage, persisted same-origin
   under the single localStorage key 'rodin-core-storage-v1', 512x128B):
     'universe-model.json'  JSON array of scene objects (lang.js sceneSave format)
     'forge-model.json'     forge state {name,explode,window,layers,spin,universe,zoom,era,screen}
     'forge-model.stl'      ASCII STL text of the scene
     'forge-model.obj'      Wavefront OBJ text of the scene
     'maya-lesson.txt'      last mayaLive.teach() lesson text (live or labeled fallback)
   Storage resolution: opts.rodinStorage > opts.rodinCore.storage >
   global rodinCore().storage (SAME instance lang.js uses — required, two core
   instances would clobber each other's persisted directory) >
   RodinCore.createCore().storage > localStorage shim ('maat-live-drive:<file>'
   keys, NOT shared with lang.js) > in-memory. adapter.storageKind says which.

   MAAT BUILTIN SIGNATURES for the coordinator (adapter.builtins()):
     'maya.ask'    (question)        -> string   [queued, see async note]
     'maya.teach'  (topic)           -> string   [queued, see async note]
     'maya.live'   ()                -> 1 if last ask/teach reached live Maya, else 0
     'forge.save'  ()                -> string   scene+state -> Rodin drive
     'forge.load'  ()                -> string   Rodin drive -> scene+state (corruption refused)
     'forge.export'()                -> string   checksummed scene JSON envelope
     'forge.import'(json)            -> string   envelope | bare array | {model,objects}
   Existing lang.js builtins (forge.add/move/... maya.teach local) are untouched;
   coordinator decides whether maya.teach routes here or stays local.
   ASYNC NOTE: the MAAT interpreter (runMaat) is synchronous — a builtin cannot
   await. So 'maya.ask'/'maya.teach' builtins return an immediate placeholder
   string "[maya.ask queued #n — live Maya thinking…]" and queue the promise;
   after runMaat returns, coordinator does:
       const lines = await adapter.drain();  // append to notebook output
   drain() resolves in queue order to "Maya (live): …" or the labeled fallback.
   If the interpreter ever goes async, call adapter.mayaLive.ask(q) directly —
   it returns Promise<{text, live, reason, endpoint}>.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatLive = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ENDPOINTS = [
    'https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-ai',
    'https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-gemini'
  ];
  var KEYS = {
    universe: 'universe-model.json', forgeState: 'forge-model.json',
    stl: 'forge-model.stl', obj: 'forge-model.obj', lesson: 'maya-lesson.txt',
    rodinLocalStorage: 'rodin-core-storage-v1',
    demo: 'mayaDemo', owner: 'mayaOwner', googleToken: 'maya_google_token'
  };
  var DEMO_LIMIT = 15, MAX_PROMPT = 4000, MAX_OBJECTS = 500;
  var LY_PER_UNIT = 171000000; // matches lang.js universe model

  function checksum9(str) { // keeper checksum, same rule as rodin-core
    var s = 0; for (var i = 0; i < str.length; i++) s += str.charCodeAt(i) & 0xff;
    var r = s % 9; return r === 0 ? 9 : r;
  }
  function strongChecksum(str) { // FNV-1a 32-bit + keeper digit; checksum9 alone collides 1-in-9
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i) & 0xff; h = Math.imul(h, 0x01000193); }
    return 'k' + checksum9(str) + '-' + (h >>> 0).toString(16);
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isNum(n) { return typeof n === 'number' && isFinite(n); }

  // Local teaching generator: same spirit/labeling as lang.js MAYA_BUILTINS.
  var LESSONS = {
    keeper: 'Keeper 9, mad simple: double any number in the circuit and you run 1-2-4-8-7-5 forever. Double 9? 18, root 9. It never moves — the still point everything else spins around.',
    circuit: 'Circuit, mad simple: start at 1, keep doubling, add the digits. 1, 2, 4, 8, 7, 5, back to 1. Six steps — that is the loop AND the Rodin coil winding in one move.',
    flip: 'Flip 3-6, mad simple: 3 doubles to 6, 6 doubles to 12, root 3. Back and forth forever, never touching 9. That is the branch in MAAT code.'
  };
  function localLesson(topic) {
    var t = String(topic || 'keeper').toLowerCase();
    var key = Object.keys(LESSONS).find(function (k) { return t.indexOf(k) >= 0; });
    if (key) return LESSONS[key];
    return 'Lesson on "' + topic + '", mad simple: break it into pieces, name what is proven, name what is theory, test the smallest piece first. No claim without a source and a verdict — that is the MAAT way, and it works on any topic.';
  }

  function resolveStorage(opts) {
    if (opts.rodinStorage) return { kind: 'rodin-drive (injected)', s: opts.rodinStorage };
    if (opts.rodinCore && opts.rodinCore.storage) return { kind: 'rodin-drive (injected core)', s: opts.rodinCore.storage };
    if (typeof globalThis !== 'undefined' && typeof globalThis.rodinCore === 'function') {
      try { return { kind: 'rodin-drive (shared lang.js core)', s: globalThis.rodinCore().storage }; } catch (e) {}
    }
    if (typeof globalThis !== 'undefined' && globalThis.RodinCore && globalThis.RodinCore.createCore) {
      try { return { kind: 'rodin-drive (own core — pass shared core to avoid clobber)', s: globalThis.RodinCore.createCore().storage }; } catch (e) {}
    }
    var ls = opts.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (ls) return { kind: 'localStorage shim (not shared with lang.js)', s: {
      readFile: function (name) { var v = ls.getItem('maat-live-drive:' + name); return v == null ? null : { text: v }; },
      writeFile: function (name, data) { ls.setItem('maat-live-drive:' + name, String(data)); }
    } };
    var mem = {};
    return { kind: 'memory (not persistent)', s: {
      readFile: function (name) { return name in mem ? { text: mem[name] } : null; },
      writeFile: function (name, data) { mem[name] = String(data); }
    } };
  }

  // ---- scene validation: corruption is refused, never half-applied ----
  function validateObjects(arr) {
    if (!Array.isArray(arr)) throw new Error('scene refused: objects is not an array');
    if (arr.length > MAX_OBJECTS) throw new Error('scene refused: ' + arr.length + ' objects > cap ' + MAX_OBJECTS);
    var ids = {}, names = {};
    return arr.map(function (o, i) {
      if (!o || typeof o !== 'object') throw new Error('scene refused: object #' + i + ' is not an object');
      var name = String(o.name == null ? '' : o.name).trim();
      var type = String(o.type == null ? '' : o.type).trim();
      if (!name) throw new Error('scene refused: object #' + i + ' has no name');
      if (!type) throw new Error('scene refused: "' + name + '" has no type');
      ['x', 'y', 'z', 'scale'].forEach(function (k) {
        if (!isNum(+o[k]) || o[k] === '' || o[k] == null) throw new Error('scene refused: "' + name + '" ' + k + ' is not a finite number');
      });
      var id = o.id == null ? i + 1 : +o.id;
      if (!isNum(id) || id < 1 || Math.trunc(id) !== id) throw new Error('scene refused: "' + name + '" id is not a positive integer');
      if (ids[id]) throw new Error('scene refused: duplicate id ' + id);
      if (names[name.toLowerCase()]) throw new Error('scene refused: duplicate name "' + name + '"');
      ids[id] = 1; names[name.toLowerCase()] = 1;
      return { id: id, name: name, type: type, x: +o.x, y: +o.y, z: +o.z,
               scale: Math.max(0.1, +o.scale), color: String(o.color || '#f5c542') };
    });
  }
  function validateForgeState(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('forge state refused: not an object');
    function clamp(v, lo, hi, dflt) { v = +v; return isNum(v) ? Math.max(lo, Math.min(hi, v)) : dflt; }
    return {
      name: String(o.name || 'rodin-core'),
      explode: clamp(o.explode, 0, 100, 18), window: clamp(o.window, 0, 100, 55),
      layers: Math.trunc(clamp(o.layers, 1, 5, 4)), spin: clamp(o.spin, 0, 100, 35),
      universe: o.universe == null ? null : String(o.universe),
      zoom: clamp(o.zoom, 0, 4, 1), era: o.era == null ? null : o.era,
      screen: String(o.screen || 'universe')
    };
  }
  function defaultScene() { // identical seed to lang.js universeScene()
    return { selected: 'Milky Way', history: [], objects: [
      { id: 1, name: 'Milky Way', type: 'galaxy', x: 33, y: 14, z: 0, scale: 1, color: '#22c55e' },
      { id: 2, name: 'Andromeda', type: 'galaxy', x: 52, y: 26, z: -18, scale: 1.2, color: '#79c0ff' },
      { id: 3, name: 'Local Group', type: 'cluster', x: 40, y: 18, z: -8, scale: 3, color: '#7ee787' },
      { id: 4, name: 'Virgo Cluster', type: 'cluster', x: 120, y: 60, z: -70, scale: 5, color: '#f5c542' },
      { id: 5, name: 'Filament A', type: 'filament', x: -90, y: 80, z: 60, scale: 8, color: '#a5f3c5' },
      { id: 6, name: 'Bootes Void', type: 'void', x: -150, y: -70, z: -40, scale: 9, color: '#8b949e' },
      { id: 7, name: 'CMB Shell', type: 'shell', x: 0, y: 0, z: 0, scale: 27.2, color: '#e8b06a' }
    ] };
  }

  function create(opts) {
    opts = opts || {};
    var fetchFn = opts.fetch !== undefined ? opts.fetch : (typeof fetch !== 'undefined' ? fetch : null); // explicit fetch:null disables live calls
    var endpoints = opts.endpoints || ENDPOINTS;
    var timeoutMs = opts.timeoutMs || 25000; // same as index.html brainOnce
    var ls = opts.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
    var respectDemo = opts.respectDemoLimit !== false;
    var lessonFn = opts.localLesson || localLesson;
    var store = resolveStorage(opts);
    var storage = store.s;
    var queue = [], queueSeq = 0, inFlight = {};
    var lastLive = null; // true/false/null(never asked)

    function readDrive(name) {
      var f = storage.readFile(name);
      if (!f) return null;
      return typeof f === 'string' ? f : f.text;
    }
    function demoGate() { // returns reason string if blocked, else null; shares Maya's counter
      if (!respectDemo || !ls) return null;
      try {
        if (ls.getItem(KEYS.owner) || ls.getItem(KEYS.googleToken)) return null;
        var today = new Date().toDateString();
        var dc = JSON.parse(ls.getItem(KEYS.demo) || '{}');
        if (dc.day !== today) dc = { day: today, n: 0 };
        dc.n++;
        ls.setItem(KEYS.demo, JSON.stringify(dc));
        if (dc.n > DEMO_LIMIT) return 'demo limit ' + DEMO_LIMIT + '/day reached (shared mayaDemo counter)';
      } catch (e) { /* counter unreadable: do not block, do not fake */ }
      return null;
    }
    function brainOnce(url, prompt) {
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var to = ctl ? setTimeout(function () { ctl.abort(); }, timeoutMs) : null;
      var req = { method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ message: prompt, prompt: prompt }) };
      if (ctl) req.signal = ctl.signal;
      return Promise.resolve(fetchFn(url, req)).then(function (r) {
        if (to) clearTimeout(to);
        if (!r || !r.ok) throw new Error('HTTP ' + (r ? r.status : 'no response') + ' from ' + url.split('/').pop());
        return r.json();
      }).then(function (d) {
        var t = String((d && (d.reply || d.text || d.response)) || '').trim();
        if (!t || /busy|unavailable|not configured|missing prompt/i.test(t)) {
          throw new Error('empty/busy reply from ' + url.split('/').pop());
        }
        return { text: t, endpoint: url };
      }, function (e) {
        if (to) clearTimeout(to);
        if (e && (e.name === 'AbortError' || /abort/i.test(e.message || ''))) {
          throw new Error('timeout after ' + timeoutMs + 'ms (' + url.split('/').pop() + ')');
        }
        throw e;
      });
    }
    function askLive(prompt) {
      // Race both brains like index.html brainAnswer (Promise.any); first good reply wins.
      var attempts = endpoints.map(function (u) { return brainOnce(u, prompt); });
      if (Promise.any) return Promise.any(attempts).catch(function (agg) {
        var reasons = (agg && agg.errors ? agg.errors : [agg]).map(function (e) { return e.message || String(e); });
        throw new Error(reasons.join('; '));
      });
      return attempts[0]; // ancient runtime: first endpoint only
    }
    function mayaCall(kind, input) {
      var raw = String(input == null ? '' : input).trim();
      var prompt = kind === 'teach'
        ? 'Teach me about "' + (raw || 'keeper') + '" mad simple, real talk, like you explain hard topics how people actually talk. Short.'
        : raw;
      if (!prompt) return Promise.resolve(fallback(kind, raw, 'empty question'));
      if (prompt.length > MAX_PROMPT) prompt = prompt.slice(0, MAX_PROMPT);
      var flightKey = kind + ':' + prompt;
      if (inFlight[flightKey]) return inFlight[flightKey]; // single-flight: no double quota burn
      var p = (function () {
        if (!fetchFn) return Promise.resolve(fallback(kind, raw, 'no fetch in this runtime'));
        var blocked = demoGate();
        if (blocked) return Promise.resolve(fallback(kind, raw, blocked));
        return askLive(prompt).then(function (r) {
          lastLive = true;
          var out = { text: r.text, live: true, reason: null, endpoint: r.endpoint, kind: kind };
          if (kind === 'teach') { try { storage.writeFile(KEYS.lesson, r.text); } catch (e) {} }
          return out;
        }, function (e) { return fallback(kind, raw, e.message || String(e)); });
      })();
      inFlight[flightKey] = p;
      p.then(function () { delete inFlight[flightKey]; }, function () { delete inFlight[flightKey]; });
      return p;
    }
    function fallback(kind, raw, reason) {
      lastLive = false;
      var lesson = lessonFn(raw || 'keeper');
      var text = 'local fallback, live Maya unreachable: ' + reason + ' — ' + lesson;
      if (kind === 'teach') { try { storage.writeFile(KEYS.lesson, text); } catch (e) {} }
      return { text: text, live: false, reason: reason, endpoint: null, kind: kind };
    }

    // ---- forgeLive scene ----
    var scene = defaultScene();
    var forgeState = validateForgeState({});
    function snapshot() {
      scene.history.push(JSON.stringify(scene.objects));
      if (scene.history.length > 30) scene.history.shift();
    }
    function find(name) {
      return scene.objects.find(function (o) { return o.name.toLowerCase() === String(name).toLowerCase(); }) || null;
    }
    var forgeLive = {
      scene: function () { return clone(scene); },
      state: function () { return clone(forgeState); },
      list: function () { return clone(scene.objects); },
      get: function (name) { var o = find(name); return o ? clone(o) : null; },
      add: function (type, x, y, z, scale, name, color) {
        if (scene.objects.length >= MAX_OBJECTS) throw new Error('scene full: cap ' + MAX_OBJECTS);
        var id = scene.objects.reduce(function (m, o) { return Math.max(m, o.id); }, 0) + 1;
        var obj = validateObjects([{ id: id, name: name || (String(type || 'galaxy') + ' ' + id),
          type: type || 'galaxy', x: +x || 0, y: +y || 0, z: +z || 0, scale: +scale || 1, color: color }])[0];
        if (find(obj.name)) throw new Error('duplicate name "' + obj.name + '"');
        snapshot(); scene.objects.push(obj); scene.selected = obj.name;
        return clone(obj);
      },
      select: function (name) { var o = find(name); if (!o) return null; scene.selected = o.name; return clone(o); },
      move: function (name, x, y, z) {
        var o = find(name); if (!o) return null;
        if (![x, y, z].every(function (v) { return isNum(+v) && v !== '' && v != null; })) throw new Error('move refused: non-finite coordinate');
        snapshot(); o.x = +x; o.y = +y; o.z = +z; scene.selected = o.name; return clone(o);
      },
      scale: function (name, s) { var o = find(name); if (!o) return null; snapshot(); o.scale = Math.max(0.1, +s || 1); return clone(o); },
      color: function (name, c) { var o = find(name); if (!o) return null; snapshot(); o.color = String(c); return clone(o); },
      remove: function (name) {
        var i = scene.objects.findIndex(function (o) { return o.name.toLowerCase() === String(name).toLowerCase(); });
        if (i < 0) return null; snapshot(); return clone(scene.objects.splice(i, 1)[0]);
      },
      duplicate: function (name) {
        var o = find(name); if (!o) return null;
        return forgeLive.add(o.type, o.x + 18, o.y + 12, o.z, o.scale, o.name + ' copy', o.color);
      },
      undo: function () {
        var prev = scene.history.pop(); if (!prev) return false;
        scene.objects = validateObjects(JSON.parse(prev)); return true;
      },
      setState: function (patch) { forgeState = validateForgeState(Object.assign({}, forgeState, patch || {})); return clone(forgeState); },
      exportJSON: function () { // checksummed envelope; importJSON also accepts lang.js formats
        var body = { model: 'maat-live-scene', version: 1, lyPerUnit: LY_PER_UNIT,
                     selected: scene.selected, objects: clone(scene.objects), forge: clone(forgeState) };
        body.checksum = strongChecksum(JSON.stringify(body.objects) + JSON.stringify(body.forge) + String(body.selected));
        return JSON.stringify(body, null, 1);
      },
      importJSON: function (json) { // corruption refused; current scene untouched on failure
        var parsed;
        try { parsed = typeof json === 'string' ? JSON.parse(json) : json; }
        catch (e) { throw new Error('import refused: invalid JSON (' + e.message + ')'); }
        var objects, selected = null, state = null;
        if (Array.isArray(parsed)) { objects = validateObjects(parsed); } // lang.js sceneSave format
        else if (parsed && parsed.model === 'maat-live-scene') {
          objects = validateObjects(parsed.objects);
          state = validateForgeState(parsed.forge || {});
          var expect = strongChecksum(JSON.stringify(objects) + JSON.stringify(state) + String(parsed.selected));
          if (parsed.checksum !== expect) throw new Error('import refused: checksum mismatch (file ' + parsed.checksum + ', computed ' + expect + ')');
          selected = parsed.selected;
        } else if (parsed && parsed.model === 'maat-universe') { // lang.js forge.export json
          objects = validateObjects(parsed.objects);
        } else throw new Error('import refused: unknown scene format');
        snapshot();
        scene.objects = objects;
        scene.selected = selected && find(selected) ? selected : (objects[0] ? objects[0].name : null);
        if (state) forgeState = state;
        return clone(scene);
      },
      exportSTL: function () {
        var stl = 'solid maat-forge-' + forgeState.name + '\n';
        scene.objects.filter(function (o) { return o.type !== 'shell'; }).forEach(function (o) {
          var r = 6 * o.scale;
          stl += 'facet normal 0 0 0\nouter loop\n' +
            'vertex ' + (o.x - r) + ' ' + o.y + ' ' + o.z + '\n' +
            'vertex ' + (o.x + r) + ' ' + o.y + ' ' + o.z + '\n' +
            'vertex ' + o.x + ' ' + (o.y + r) + ' ' + o.z + '\nendloop\nendfacet\n';
        });
        return stl + 'endsolid maat-forge-' + forgeState.name + '\n';
      },
      exportOBJ: function () {
        return '# MAAT universe model\n' + scene.objects.map(function (o) {
          return '# ' + o.name + ' ' + o.type + '\nv ' + o.x + ' ' + o.y + ' ' + o.z;
        }).join('\n') + '\n';
      },
      save: function () { // -> Rodin drive keys, lang.js-compatible formats
        storage.writeFile(KEYS.universe, JSON.stringify(scene.objects));
        storage.writeFile(KEYS.forgeState, JSON.stringify(forgeState));
        var mesh = {};
        try { storage.writeFile(KEYS.stl, forgeLive.exportSTL()); mesh.stl = true; } catch (e) { mesh.stl = false; }
        try { storage.writeFile(KEYS.obj, forgeLive.exportOBJ()); mesh.obj = true; } catch (e) { mesh.obj = false; }
        return { objects: scene.objects.length, mesh: mesh, storage: store.kind };
      },
      load: function () { // corruption refused; current scene untouched on failure
        var rawU = readDrive(KEYS.universe), rawF = readDrive(KEYS.forgeState);
        if (rawU == null && rawF == null) throw new Error('load refused: no ' + KEYS.universe + ' / ' + KEYS.forgeState + ' on Rodin drive');
        var objects = null, state = null;
        if (rawU != null) {
          var parsed; try { parsed = JSON.parse(rawU); } catch (e) { throw new Error('load refused: ' + KEYS.universe + ' is corrupt JSON'); }
          objects = validateObjects(Array.isArray(parsed) ? parsed : parsed.objects);
        }
        if (rawF != null) {
          var pf; try { pf = JSON.parse(rawF); } catch (e) { throw new Error('load refused: ' + KEYS.forgeState + ' is corrupt JSON'); }
          state = validateForgeState(pf);
        }
        if (objects) { snapshot(); scene.objects = objects; scene.selected = objects[0] ? objects[0].name : null; }
        if (state) forgeState = state;
        return clone(scene);
      }
    };

    var mayaLive = {
      ask: function (q) { return mayaCall('ask', q); },
      teach: function (topic) { return mayaCall('teach', topic); },
      lastLive: function () { return lastLive; },
      endpoints: endpoints.slice()
    };

    function queueMaya(kind, input) {
      var n = ++queueSeq;
      queue.push(mayaCall(kind, input).then(function (r) {
        return r.live ? 'Maya (live): ' + r.text : 'Maya ' + r.text;
      }));
      return '[maya.' + kind + ' queued #' + n + ' — live Maya thinking…]';
    }

    return {
      mayaLive: mayaLive, forgeLive: forgeLive, storageKind: store.kind,
      pendingCount: function () { return queue.length; },
      drain: function () { var q = queue; queue = []; return Promise.all(q); },
      builtins: function () {
        return {
          'maya.ask': function (q) { return queueMaya('ask', q); },
          'maya.teach': function (t) { return queueMaya('teach', t); },
          'maya.live': function () { return lastLive ? 1 : 0; },
          'forge.save': function () { var r = forgeLive.save(); return 'forge saved: ' + r.objects + ' objects -> ' + KEYS.universe + ' + ' + KEYS.forgeState + (r.mesh.stl ? ' + ' + KEYS.stl : ' (STL skipped: drive full)') + (r.mesh.obj ? ' + ' + KEYS.obj : ' (OBJ skipped: drive full)') + ' [' + r.storage + ']'; },
          'forge.load': function () { var s = forgeLive.load(); return 'forge loaded: ' + s.objects.length + ' objects from Rodin drive, selected ' + s.selected; },
          'forge.export': function () { return forgeLive.exportJSON(); },
          'forge.import': function (json) { var s = forgeLive.importJSON(String(json)); return 'forge imported: ' + s.objects.length + ' objects, selected ' + s.selected; }
        };
      }
    };
  }

  var defaultAdapter = null;
  function def() { if (!defaultAdapter) defaultAdapter = create({}); return defaultAdapter; }

  return {
    VERSION: 1, ENDPOINTS: ENDPOINTS, KEYS: KEYS, DEMO_LIMIT: DEMO_LIMIT,
    create: create, localLesson: localLesson, checksum9: checksum9,
    validateObjects: validateObjects, validateForgeState: validateForgeState,
    get mayaLive() { return def().mayaLive; },
    get forgeLive() { return def().forgeLive; },
    builtins: function () { return def().builtins(); },
    drain: function () { return def().drain(); }
  };
});
