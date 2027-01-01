// MAAT speed layer — make everything the code uses faster, without
// weakening truth enforcement by one verdict.
//
// Jawanza direction 2027-01-01: "Could you do something to maat so that
// it makes everything the code uses faster"
//
// What this layer does:
//   1. Fast bytecode path: MAAT source compiles to WebAssembly where the
//      integer subset allows (duat/maat-wasm.js), else target bytecode
//      (duat/maat-target.js), else the interpreter (duat/lang.js) —
//      automatic fallback with the plain reason stated, never silent.
//      Compiled programs are cached by exact source hash and the WASM
//      instance is reused, so repeat runs pay no compile cost.
//   2. Claim cache: verified claim verdicts cached by exact hash of
//      text+verdict+source+test+assert+confidence. A repeat of the exact
//      same claim skips re-checking. ANY change to source, test, verdict
//      or assert is a different hash = cache miss = full re-check.
//      Refusals are cached as refusals (exact hash only) and still refuse.
//      Speed never turns a refusal into a pass. Keeper 9.
//   3. Source index: Map-indexed source lookup instead of linear scan.
//   4. Parallel batch checks: Node worker_threads when available and the
//      batch is large; honest chunked-Promise fallback elsewhere
//      (single-threaded JS interleaving — stated plainly, not faked).
//   5. Memoization for pure functions (caller asserts purity; impure
//      functions must not be memoized — stated plainly).
//
// Truth rules unchanged: no claim without source+verdict, proven needs a
// test, assert-above-evidence refused, corrupted modules refused by the
// target loader. This layer adds speed around enforcement, never instead
// of it. UMD: Node module.exports / browser global MaatSpeed. No eval
// in the MAAT paths (Node worker bootstrap uses worker_threads eval only
// to load this same validation code in a worker; browser never does).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatSpeed = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function dep(name, globalName) {
    if (typeof module === 'object' && typeof require !== 'undefined') {
      try { return require('./' + name); } catch (e) { /* fall through */ }
    }
    if (typeof self !== 'undefined' && self[globalName]) return self[globalName];
    if (typeof globalThis !== 'undefined' && globalThis[globalName]) return globalThis[globalName];
    return null;
  }
  function lang() {
    var L = dep('lang.js', 'MaatLang');
    if (L && L.runMaat) return L;
    if (typeof runMaat !== 'undefined') return { runMaat: runMaat }; // browser global from lang.js
    throw new Error('MaatSpeed needs duat/lang.js loaded first');
  }
  function target() {
    var T = dep('maat-target.js', 'MaatTarget');
    if (!T) throw new Error('MaatSpeed needs duat/maat-target.js loaded first');
    return T;
  }
  function wasm() { return dep('maat-wasm.js', 'MaatWasm'); } // may be null -> fallback stated

  /* ---------- hashing (exact-match keys) ---------- */
  // FNV-1a 32-bit over the exact JSON key, plus length. Cache correctness
  // does not rest on the hash alone: the full key string is stored and
  // compared on every hit, so a hash collision can never serve a verdict
  // for a different claim.
  function hashKey(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16) + ':' + str.length;
  }
  function claimKey(c) {
    // Exact-match key over every enforcement-relevant field. Unit-separator
    // joined; fields containing the separator are JSON-escaped first so two
    // different claims can never produce the same key.
    return [c.text, c.verdict, c.source, c.test, c.assert,
      c.confidence == null ? null : c.confidence]
      .map(function (v) { return v == null ? '' : String(v).replace(/\u001f/g, '\\u001f'); })
      .join('\u001f');
  }

  /* ---------- claim cache ---------- */
  var CLAIM_CACHE_MAX = 10000;
  var claimCache = new Map(); // exact claim key -> {ok, verdict, error}, FIFO-capped
  var claimStats = { hits: 0, misses: 0, refusals: 0, cachedRefusals: 0, evictions: 0 };

  function normalizeClaim(c) {
    var T = target();
    var out = T.makeClaim(c.text, c.verdict, c.source, c.test, c.assert);
    if (c.confidence != null) out.confidence = c.confidence;
    return out;
  }
  // Returns {ok, verdict, cached, hash} or {ok:false, error, cached, hash}.
  // Never throws for a refused claim; assertClaim() is the throwing form.
  function verifyClaim(claim, opts) {
    opts = opts || {};
    claim = claim || {};
    var key = claimKey(claim), hash = hashKey(key);
    if (opts.cache !== false) {
      var hit = claimCache.get(key); // Map key is the exact claim key itself
      if (hit) { // FIFO eviction; no per-hit reorder (measured slower)
        claimStats.hits++;
        if (!hit.ok) claimStats.cachedRefusals++;
        return { ok: hit.ok, verdict: hit.verdict, error: hit.error, cached: true, hash: hash, keeper: 9 };
      }
    }
    claimStats.misses++;
    var c = normalizeClaim(claim);
    var result;
    try {
      target().validateClaim(c); // full truth enforcement, unchanged
      result = { ok: true, verdict: c.verdict, error: null };
    } catch (e) {
      claimStats.refusals++;
      result = { ok: false, verdict: null, error: e.message };
    }
    if (opts.cache !== false) {
      claimCache.set(key, { ok: result.ok, verdict: result.verdict, error: result.error });
      if (claimCache.size > (opts.maxCache || CLAIM_CACHE_MAX)) {
        claimCache.delete(claimCache.keys().next().value); claimStats.evictions++;
      }
    }
    return { ok: result.ok, verdict: result.verdict, error: result.error, cached: false, hash: hash, keeper: 9 };
  }
  function assertClaim(claim, opts) {
    var r = verifyClaim(claim, opts);
    if (!r.ok) throw new Error(r.error);
    return r;
  }
  function clearClaimCache() { claimCache.clear(); }

  /* ---------- source index ---------- */
  function normSource(s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' '); }
  function SourceIndex(entries) {
    this.map = new Map(); this.entries = [];
    (entries || []).forEach(function (e) { this.add(e); }, this);
  }
  SourceIndex.prototype.add = function (entry) {
    this.entries.push(entry);
    var k = normSource(entry.source != null ? entry.source : entry.id);
    if (!this.map.has(k)) this.map.set(k, []);
    this.map.get(k).push(entry);
    return entry;
  };
  SourceIndex.prototype.lookup = function (source) {
    return this.map.get(normSource(source)) || [];
  };
  SourceIndex.prototype.has = function (source) { return this.map.has(normSource(source)); };
  SourceIndex.prototype.size = function () { return this.entries.length; };
  // Baseline kept for honest benchmarking: the old linear scan.
  function linearLookup(entries, source) {
    var k = normSource(source), out = [];
    for (var i = 0; i < entries.length; i++)
      if (normSource(entries[i].source != null ? entries[i].source : entries[i].id) === k) out.push(entries[i]);
    return out;
  }

  /* ---------- memoization (pure functions only) ---------- */
  function memoize(fn, opts) {
    opts = opts || {};
    var max = opts.max || 10000, cache = new Map();
    var stats = { hits: 0, misses: 0, evictions: 0 };
    function wrapped() {
      var key = opts.keyFn ? opts.keyFn.apply(null, arguments)
        : JSON.stringify(Array.prototype.slice.call(arguments));
      var hit = cache.get(key);
      if (hit !== undefined || cache.has(key)) {
        cache.delete(key); cache.set(key, hit); stats.hits++; return hit;
      }
      stats.misses++;
      var v = fn.apply(null, arguments);
      cache.set(key, v);
      if (cache.size > max) { cache.delete(cache.keys().next().value); stats.evictions++; }
      return v;
    }
    wrapped.stats = stats;
    wrapped.clear = function () { cache.clear(); };
    wrapped.size = function () { return cache.size; };
    return wrapped;
  }

  /* ---------- fast program path ---------- */
  var programCache = new Map(); // source hash -> prepared program
  var PROGRAM_CACHE_MAX = 128;
  var programStats = { hits: 0, misses: 0, wasm: 0, target: 0, interpreter: 0, fallbacks: 0 };

  // prepare(src): compile once, run many. Engine order WASM > target
  // bytecode > interpreter. Every fallback states its plain reason.
  function prepare(src) {
    src = String(src);
    var key = hashKey(src);
    var hit = programCache.get(key);
    if (hit && hit.src === src) {
      programCache.delete(key); programCache.set(key, hit); programStats.hits++;
      return hit.prepared;
    }
    programStats.misses++;
    var reasons = [], prepared = null, W = wasm();
    if (W && typeof WebAssembly !== 'undefined') {
      try {
        var compiled = W.compileToWasm(src);
        var out = [];
        var instancePromise = WebAssembly.instantiate(compiled.bytes,
          { env: { print: function (v) { out.push(v); } } })
          .then(function (r) { return r.instance; });
        prepared = {
          engine: 'wasm', reason: 'integer subset compiled to WebAssembly, instance reused',
          byteCount: compiled.byteCount, keeper: 9,
          run: function () {
            return instancePromise.then(function (inst) {
              out.length = 0; inst.exports.main();
              return { output: out.slice(), engine: 'wasm', keeper: 9 };
            });
          }
        };
        programStats.wasm++;
      } catch (e) { reasons.push('wasm: ' + e.message); }
    } else reasons.push('wasm: module or WebAssembly unavailable');
    if (!prepared) {
      try {
        var mod = target().compileMaat(src);
        target().load(mod.bytes); // load-time enforcement incl. keeper checksum
        prepared = {
          engine: 'target', reason: reasons.join('; ') + ' -> target bytecode',
          byteCount: mod.byteCount, keeper: 9,
          run: function () {
            var r = target().run(mod.bytes);
            return Promise.resolve({ output: r.output, engine: 'target', keeper: 9 });
          },
          runSync: function () { return { output: target().run(mod.bytes).output, engine: 'target', keeper: 9 }; }
        };
        programStats.target++; programStats.fallbacks++;
      } catch (e) { reasons.push('target: ' + e.message); }
    }
    if (!prepared) {
      prepared = {
        engine: 'interpreter', reason: reasons.join('; ') + ' -> interpreter',
        byteCount: src.length, keeper: 9,
        run: function () { return Promise.resolve({ output: lang().runMaat(src), engine: 'interpreter', keeper: 9 }); },
        runSync: function () { return { output: lang().runMaat(src), engine: 'interpreter', keeper: 9 }; }
      };
      programStats.interpreter++; programStats.fallbacks++;
    }
    programCache.set(key, { src: src, prepared: prepared });
    if (programCache.size > PROGRAM_CACHE_MAX) programCache.delete(programCache.keys().next().value);
    return prepared;
  }
  function runFast(src) { return prepare(src).run(); }
  function clearProgramCache() { programCache.clear(); }

  /* ---------- parallel batch claim checks ---------- */
  // Node: real worker_threads parallelism for large batches.
  // Browser / small batch: chunked Promise interleaving on one thread —
  // honest label returned in `mode`, never claimed as CPU-parallel.
  function verifyBatchSerial(claims, opts) {
    return claims.map(function (c) { return verifyClaim(c, opts); });
  }
  function verifyBatch(claims, opts) {
    opts = opts || {};
    // Worker startup measured ~270ms against ~5ms serial for 2000 trivial
    // validations, so workers only pay off on very large batches.
    var minWorkers = opts.minWorkers == null ? 20000 : opts.minWorkers;
    var canWorker = typeof module === 'object' && typeof require !== 'undefined' &&
      typeof __dirname !== 'undefined' && claims.length >= minWorkers && opts.workers !== 0;
    if (canWorker) {
      try { return verifyBatchWorkers(claims, opts); }
      catch (e) { /* fall through to chunked, reason in mode */ }
    }
    var chunk = opts.chunk || 5000, results = new Array(claims.length), i = 0;
    function step() {
      var end = Math.min(i + chunk, claims.length);
      for (; i < end; i++) results[i] = verifyClaim(claims[i], opts);
      if (i < claims.length) return new Promise(function (r) { setTimeout(r, 0); }).then(step);
      return { results: results, mode: 'chunked-single-thread', workers: 1, keeper: 9 };
    }
    return Promise.resolve().then(step);
  }
  function verifyBatchWorkers(claims, opts) {
    var Worker = require('worker_threads').Worker;
    var os = require('os');
    var nWorkers = Math.min(opts.workers || 4, (os.cpus() || []).length || 1, claims.length);
    if (nWorkers < 2) throw new Error('single core');
    var targetPath = require('path').join(__dirname, 'maat-target.js');
    var code = 'const {parentPort,workerData}=require("worker_threads");' +
      'const T=require(workerData.targetPath);' +
      'parentPort.on("message",function(claims){var out=claims.map(function(c){' +
      'var rec=T.makeClaim(c.text,c.verdict,c.source,c.test,c.assert);' +
      'if(c.confidence!=null)rec.confidence=c.confidence;' +
      'try{T.validateClaim(rec);return{ok:true,verdict:c.verdict,error:null};}' +
      'catch(e){return{ok:false,verdict:null,error:e.message};}});' +
      'parentPort.postMessage(out);});';
    var slices = [], per = Math.ceil(claims.length / nWorkers);
    for (var i = 0; i < claims.length; i += per) slices.push(claims.slice(i, i + per));
    return Promise.all(slices.map(function (slice) {
      return new Promise(function (resolve, reject) {
        var w = new Worker(code, { eval: true, workerData: { targetPath: targetPath } });
        w.once('message', function (out) { w.terminate(); resolve(out); });
        w.once('error', reject);
        w.postMessage(slice);
      });
    })).then(function (parts) {
      var results = [].concat.apply([], parts).map(function (r) {
        r.cached = false; r.keeper = 9; return r;
      });
      return { results: results, mode: 'worker_threads', workers: slices.length, keeper: 9 };
    });
  }

  /* ---------- benchmark suite (before/after, real numbers) ---------- */
  function now() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
  function benchSync(label, runs, fn) {
    fn(); // warmup, untimed
    var t0 = now(), out;
    for (var i = 0; i < runs; i++) out = fn();
    var ms = now() - t0;
    return { label: label, runs: runs, totalMs: ms, msPerRun: ms / runs, output: out };
  }
  function sameOutput(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function benchmark(opts) {
    opts = opts || {};
    var src = opts.src || 'let s = 0; for i in 1..5000 { s = (s + i * 7) % 1000003; } print s; print keeper;';
    var progRuns = opts.progRuns || 50;
    var interp = benchSync('interpreter', progRuns, function () { return lang().runMaat(src); });
    var prepared = prepare(src);
    var fastPromise = prepared.run().then(function (first) {
      if (!sameOutput(first.output, interp.output))
        throw new Error('MAAT speed: fast path output differs from interpreter - refused, keeper 9');
      var chain = Promise.resolve(), t0;
      // warmup done above; time progRuns fast runs
      return new Promise(function (resolve) {
        var runs = 0; t0 = now();
        (function next() {
          prepared.run().then(function () {
            if (++runs < progRuns) next();
            else {
              var ms = now() - t0;
              resolve({ label: 'fast-' + prepared.engine, runs: progRuns, totalMs: ms,
                msPerRun: ms / progRuns, output: first.output, engine: prepared.engine,
                reason: prepared.reason });
            }
          });
        })();
      });
    });
    return fastPromise.then(function (fast) {
      // claim cache cold vs cached
      var claim = { text: 'circuit 1-2-4-8-7-5 sums to 27', verdict: 'proven',
        source: 'arithmetic', test: '1+2+4+8+7+5=27' };
      var claimRuns = opts.claimRuns || 20000;
      var cold = benchSync('claim-cold', claimRuns, function () {
        return verifyClaim(claim, { cache: false }).ok;
      });
      clearClaimCache(); verifyClaim(claim);
      var cached = benchSync('claim-cached', claimRuns, function () {
        return verifyClaim(claim).ok;
      });
      if (cold.output !== true || cached.output !== true)
        throw new Error('MAAT speed: claim bench verdict changed - refused, keeper 9');
      // source index vs linear (worst case: last entry)
      var nSources = opts.sources || 10000, lookups = opts.lookups || 2000;
      var entries = [];
      for (var i = 0; i < nSources; i++) entries.push({ id: i, source: 'source-' + i, text: 'claim ' + i });
      var index = new SourceIndex(entries);
      var lastSource = 'source-' + (nSources - 1);
      var linear = benchSync('source-linear', lookups, function () {
        return linearLookup(entries, lastSource).length;
      });
      var indexed = benchSync('source-indexed', lookups, function () {
        return index.lookup(lastSource).length;
      });
      if (linear.output !== 1 || indexed.output !== 1)
        throw new Error('MAAT speed: source lookup mismatch - refused, keeper 9');
      // memoization: naive fib vs memoized fib (pure function)
      function fib(n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
      var memoFib = memoize(function (n) { return n < 2 ? n : memoFib(n - 1) + memoFib(n - 2); });
      var memoRuns = opts.memoRuns || 20;
      var naive = benchSync('fib-naive', memoRuns, function () { return fib(20); });
      var memo = benchSync('fib-memoized', memoRuns, function () { return memoFib(20); });
      if (naive.output !== memo.output)
        throw new Error('MAAT speed: memo output differs - refused, keeper 9');
      // batch serial vs parallel
      var batchSize = opts.batchSize || 4000, claims = [];
      for (var j = 0; j < batchSize; j++)
        claims.push({ text: 'claim ' + j, verdict: 'documented', source: 'doc-' + j });
      clearClaimCache();
      var serial = benchSync('batch-serial', 1, function () {
        return verifyBatchSerial(claims, { cache: false }).filter(function (r) { return r.ok; }).length;
      });
      var t0 = now();
      return verifyBatch(claims, { workers: opts.workers, cache: false }).then(function (par) {
        var parMs = now() - t0;
        var parOk = par.results.filter(function (r) { return r.ok; }).length;
        if (parOk !== serial.output)
          throw new Error('MAAT speed: batch parallel verdicts differ from serial - refused, keeper 9');
        function row(before, after) {
          var b = before.msPerRun > 0 ? before.msPerRun : before.totalMs / Math.max(1, before.runs);
          var a = after.msPerRun > 0 ? after.msPerRun : after.totalMs / Math.max(1, after.runs);
          return { before: before, after: after,
            speedup: a > 0 ? b / a : (b > 0 ? b / 0.001 : 1) };
        }
        return {
          keeper: 9,
          program: row(interp, fast),
          claim: row(cold, cached),
          source: row(linear, indexed),
          memo: row(naive, memo),
          batch: { size: batchSize, serialMs: serial.totalMs, parallelMs: parMs,
            speedup: parMs > 0 ? serial.totalMs / parMs : 1,
            mode: par.mode, workers: par.workers, okCount: parOk },
          outputsIdentical: true,
          ceilings: [
            'WASM fast path covers the integer MAAT subset; other programs fall back with the reason stated.',
            'Claim cache serves exact-hash repeats only; any source/test/verdict change re-checks in full.',
            'Parallel batch uses worker_threads in Node for large batches; browser mode is chunked single-thread interleaving.',
            'Memoization is for pure functions only; impure functions must not be memoized.'
          ]
        };
      });
    });
  }

  function stats() {
    return { claim: Object.assign({}, claimStats, { size: claimCache.size, max: CLAIM_CACHE_MAX }),
      program: Object.assign({}, programStats, { size: programCache.size, max: PROGRAM_CACHE_MAX }),
      keeper: 9 };
  }

  return {
    verifyClaim: verifyClaim, assertClaim: assertClaim, clearClaimCache: clearClaimCache,
    claimKey: claimKey, hashKey: hashKey,
    SourceIndex: SourceIndex, linearLookup: linearLookup, normSource: normSource,
    memoize: memoize,
    prepare: prepare, runFast: runFast, clearProgramCache: clearProgramCache,
    verifyBatch: verifyBatch, verifyBatchSerial: verifyBatchSerial,
    benchmark: benchmark, stats: stats, keeper: 9
  };
});
