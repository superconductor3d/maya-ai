/* MaatChain - blockchain provenance + execution chain for MAAT.
   Jawanza Charles, Superconductor 3D LLC. One code: MAAT. Keeper 9.

   Blockchain is how MAAT code works, not an add-on:
   - Every execution is a hash chain. Each statement/step is a block:
     prevHash, instruction, inputs, output, sector + phase from the vortex
     circuit 1-2-4-8-7-5 (block production order), flip 3-6 (branch/fork
     choice recorded in the block), keeper 9 (consensus invariant: a block
     with keeper != 9 is invalid), and a running state root.
   - A program run produces a verifiable execution chain. Deterministic
     replay from genesis reproduces the exact outputs and state root.
     A tampered block breaks the chain and the verdict is refused.
   - The state root is folded from normalized outputs only, so the same
     program run via packed/glyph, binary, or quantum paths converges on
     the same state root when the outputs agree.
   - Provenance ledger: hash-chained records (code, measurements, papers,
     universe models, execution roots) persisted in the Rodin drive /
     localStorage under the key "maat-chain.json". Only hashes are stored,
     never the record contents.
   - Solana anchoring is PREPARED, NOT SENT: anchorPayload() builds the
     SPL Memo instruction data (hash only). No private keys are held, no
     transaction is signed, sent, or paid for by this module. Sending is
     the owner's act, with the owner's wallet.

   Honest label: local hash-chain execution model. Anchoring a hash proves
   a record existed in this form at anchor time; it does not prove the
   record's claims are true. MAAT verdicts still govern truth.

   Hashing: SHA-256 via Node crypto (sync) or browser SubtleCrypto
   (addAsync/verifyAsync). The synchronous browser path uses an FNV-1a
   fallback, labeled in every block as hashAlgo "fnv1a64-fallback" - it is
   a checksum, not a cryptographic hash, and is never presented as SHA-256.

   UMD, like the other duat modules. Browser global: MaatChain. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatChain = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEEPER = 9;
  var CIRCUIT = [1, 2, 4, 8, 7, 5];
  var PHASES = { 1: 0, 2: 60, 4: 120, 8: 180, 7: 240, 5: 300 };
  var VERDICTS = ['proven', 'documented', 'probable', 'unproven', 'contradicted', 'unfalsifiable'];
  var STORAGE_KEY = 'maat-chain.json';
  var GENESIS_PREV = '0000000000000000000000000000000000000000000000000000000000000000';
  var MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'; // SPL Memo v2
  var MEMO_MAX_BYTES = 566; // unsigned memo instruction ceiling (tx packet bound)
  var MODEL_LABEL = 'local hash-chain execution model; public Solana anchoring prepared not sent';

  // ---------- canonical encoding ----------
  function canonical(v) {
    if (v === undefined) return 'null';
    if (v === null) return 'null';
    if (typeof v === 'number') {
      if (Number.isNaN(v)) return '"NaN"';
      if (!Number.isFinite(v)) return v > 0 ? '"Infinity"' : '"-Infinity"';
      return JSON.stringify(v);
    }
    if (typeof v === 'bigint') return JSON.stringify(v.toString() + 'n');
    if (typeof v === 'string' || typeof v === 'boolean') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    if (typeof v === 'object') {
      return '{' + Object.keys(v).sort().map(function (k) {
        return JSON.stringify(k) + ':' + canonical(v[k]);
      }).join(',') + '}';
    }
    return JSON.stringify(String(v));
  }

  // Output normalization so interpreter / packed / binary / quantum paths
  // converge: numeric strings become numbers, floats round to 9 decimals
  // (quantum probabilities 0.9999999999 and 1 are the same output).
  function normalizeOutput(v) {
    if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) v = Number(v);
    if (typeof v === 'number' && Number.isFinite(v)) {
      var r = Math.round(v * 1e9) / 1e9;
      return r === 0 ? 0 : r;
    }
    if (Array.isArray(v)) return v.map(normalizeOutput);
    if (v && typeof v === 'object') {
      var o = {};
      Object.keys(v).sort().forEach(function (k) { o[k] = normalizeOutput(v[k]); });
      return o;
    }
    return v === undefined ? null : v;
  }
  function normalizeOutputs(outputs) { return (outputs || []).map(normalizeOutput); }

  // ---------- hashing ----------
  var nodeCrypto = null;
  try { if (typeof require !== 'undefined') nodeCrypto = require('crypto'); } catch (e) { nodeCrypto = null; }

  function fnv1a64(str) {
    if (typeof BigInt === 'undefined') return fnv1a32(str);
    var h = 0xcbf29ce484222325n, prime = 0x100000001b3n, mask = 0xffffffffffffffffn;
    var bytes = utf8Bytes(str);
    for (var i = 0; i < bytes.length; i++) { h ^= BigInt(bytes[i]); h = (h * prime) & mask; }
    var hex = h.toString(16);
    while (hex.length < 16) hex = '0' + hex;
    return hex;
  }
  function fnv1a32(str) {
    var h = 0x811c9dc5, bytes = utf8Bytes(str);
    for (var i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193) >>> 0; }
    var hex = h.toString(16);
    while (hex.length < 8) hex = '0' + hex;
    return hex;
  }
  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var out = [], s = unescape(encodeURIComponent(str));
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }
  function base64Utf8(str) {
    var bytes = utf8Bytes(str), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    if (typeof btoa !== 'undefined') return btoa(bin);
    return Buffer.from(bin, 'binary').toString('base64');
  }
  function hexUtf8(str) {
    return Array.from(utf8Bytes(str)).map(function (b) {
      return (b < 16 ? '0' : '') + b.toString(16);
    }).join('');
  }

  // Synchronous hash: SHA-256 under Node, labeled FNV fallback in browser.
  function hashSync(str, forceFallback) {
    if (!forceFallback && nodeCrypto && nodeCrypto.createHash) {
      return { hash: nodeCrypto.createHash('sha256').update(str, 'utf8').digest('hex'), algo: 'sha256' };
    }
    if (typeof BigInt !== 'undefined') return { hash: fnv1a64(str), algo: 'fnv1a64-fallback' };
    return { hash: fnv1a32(str), algo: 'fnv1a32-fallback' };
  }
  function hashWithAlgo(str, algo) {
    if (algo === 'sha256') {
      if (nodeCrypto && nodeCrypto.createHash)
        return nodeCrypto.createHash('sha256').update(str, 'utf8').digest('hex');
      return null; // browser: needs SubtleCrypto, use verifyAsync
    }
    if (algo === 'fnv1a64-fallback') return fnv1a64(str);
    if (algo === 'fnv1a32-fallback') return fnv1a32(str);
    return null;
  }
  function subtle() {
    var c = (typeof globalThis !== 'undefined' && globalThis.crypto) ||
            (typeof self !== 'undefined' && self.crypto) || null;
    return c && c.subtle && c.subtle.digest ? c.subtle : null;
  }
  function hashAsync(str, forceFallback) {
    var s = subtle();
    if (!forceFallback && s) {
      return s.digest('SHA-256', utf8Bytes(str)).then(function (buf) {
        return {
          hash: Array.from(new Uint8Array(buf)).map(function (b) {
            return (b < 16 ? '0' : '') + b.toString(16);
          }).join(''),
          algo: 'sha256'
        };
      });
    }
    return Promise.resolve(hashSync(str, forceFallback));
  }

  // ---------- state root ----------
  // Folded from normalized outputs + sector + flip + keeper ONLY (never the
  // program text), so packed/glyph, binary, and quantum runs of the same
  // program converge on one root when outputs agree.
  function genesisRoot(forceFallback) {
    return hashSync('MAAT|keeper:9|genesis', forceFallback).hash;
  }
  function foldRoot(prevRoot, output, stepIndex, forceFallback) {
    var sector = CIRCUIT[stepIndex % CIRCUIT.length];
    var flip = stepIndex % 2 === 0 ? 3 : 6;
    return hashSync(prevRoot + '|' + canonical(normalizeOutput(output)) +
      '|sector:' + sector + '|flip:' + flip + '|keeper:9', forceFallback).hash;
  }
  function stateRootFromOutputs(outputs, forceFallback) {
    var rootHash = genesisRoot(forceFallback);
    normalizeOutputs(outputs).forEach(function (o, i) {
      rootHash = foldRoot(rootHash, o, i, forceFallback);
    });
    return rootHash;
  }

  // ---------- MAAT native glyph form (kept, never simplified away) ----------
  // Same nonary glyphs as lang.js MAAT CODE |||||| (digit d -> GLYPHS[d]).
  var GLYPHS = ['𓏺', '𓏻', '𓏼', '𓏽', '𓏾', '𓏿', '𓐀', '𓐁', '𓐂'];
  function glyphNumber(n) { // base-9 glyph form; keeper 9 = two glyphs
    n = Math.abs(Math.floor(Number(n) || 0));
    if (n === 0) return GLYPHS[0];
    var s = '';
    while (n > 0) { s = GLYPHS[n % 9] + s; n = Math.floor(n / 9); }
    return s;
  }
  function glyphHash(hex, count) { // deterministic glyph encoding of a hash
    var out = [], s = String(hex || '');
    for (var i = 0; i + 1 < s.length && out.length < (count || 18); i += 2) {
      var byte = parseInt(s.slice(i, i + 2), 16);
      if (!Number.isNaN(byte)) out.push(GLYPHS[byte % 9]);
    }
    var groups = [];
    for (var j = 0; j < out.length; j += 3) groups.push(out.slice(j, j + 3).join(''));
    return groups.join(' ');
  }
  function blockGlyphs(b) {
    return {
      index: glyphNumber(b.index),
      sector: b.sector == null ? glyphNumber(KEEPER) : GLYPHS[b.sector % 9],
      flip: b.flip == null ? '' : GLYPHS[b.flip % 9],
      keeper: glyphNumber(KEEPER),
      hash: glyphHash(b.hash),
      stateRoot: b.stateRoot ? glyphHash(b.stateRoot) : null,
      recordHash: b.recordHash ? glyphHash(b.recordHash) : null
    };
  }
  function traceGlyphs(trace) {
    var lines = ['|||||| MAAT CODE |||||| execution chain - native nonary glyph form - keeper ' +
      glyphNumber(KEEPER)];
    (trace.blocks || []).forEach(function (b) {
      var g = blockGlyphs(b);
      lines.push(g.index + ' sector ' + g.sector + ' flip ' + g.flip +
        ' keeper ' + g.keeper + ' hash ' + g.hash + ' root ' + g.stateRoot);
    });
    lines.push('state root ' + glyphHash(trace.stateRoot));
    return lines.join('\n');
  }

  // ---------- provenance ledger ----------
  function blockHashInput(b) {
    return canonical({
      index: b.index, timestamp: b.timestamp, prevHash: b.prevHash,
      recordHash: b.recordHash, type: b.type, label: b.label,
      verdict: b.verdict, keeper: b.keeper, hashAlgo: b.hashAlgo
    });
  }

  function verifyBlocks(blocks) {
    var errors = [];
    if (!Array.isArray(blocks)) return { ok: false, verdict: 'contradicted', errors: ['blocks is not an array'], blocks: 0, head: null, keeper: KEEPER };
    var prev = GENESIS_PREV;
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (!b || typeof b !== 'object') { errors.push('block ' + i + ': not an object'); continue; }
      if (b.index !== i) errors.push('block ' + i + ': index is ' + b.index);
      if (b.keeper !== KEEPER) errors.push('block ' + i + ': keeper invariant violated (keeper=' + b.keeper + ', must be 9)');
      if (b.prevHash !== prev) errors.push('block ' + i + ': prevHash does not link to previous block');
      if (VERDICTS.indexOf(b.verdict) < 0) errors.push('block ' + i + ': unknown verdict ' + b.verdict);
      var recomputed = hashWithAlgo(blockHashInput(b), b.hashAlgo);
      if (recomputed === null) {
        errors.push('block ' + i + ': ' + b.hashAlgo + ' cannot be checked synchronously here; use verifyAsync() (SubtleCrypto)');
      } else if (recomputed !== b.hash) {
        errors.push('block ' + i + ': hash mismatch (tampered or corrupted)');
      }
      prev = b.hash;
    }
    return {
      ok: errors.length === 0,
      verdict: errors.length === 0 ? 'documented' : 'contradicted',
      errors: errors, blocks: blocks.length,
      head: blocks.length ? blocks[blocks.length - 1].hash : null,
      keeper: KEEPER
    };
  }

  function createChain(opts) {
    opts = opts || {};
    var forceFallback = !!opts.forceFallback;
    var now = typeof opts.now === 'function' ? opts.now : function () { return new Date().toISOString(); };
    var blocks = [];
    var lastTrace = null;
    var loadError = null;

    // Persistence: Rodin drive (core.storage writeFile/readFile, same-origin
    // localStorage underneath) and/or localStorage key "maat-chain.json".
    var drive = null;
    function setDrive(d) {
      if (!d) return;
      drive = d.storage && d.storage.writeFile ? d.storage : (d.writeFile ? d : null);
    }
    setDrive(opts.rodin || opts.drive || null);
    var adapter = opts.storage || null; // {load():string|null, save(string)}
    var useLocal = opts.localStorage !== false && !adapter;

    function readStored() {
      if (adapter) { try { return adapter.load(); } catch (e) { return null; } }
      if (drive) {
        try { var f = drive.readFile(STORAGE_KEY); if (f && f.text) return f.text; } catch (e) {}
      }
      if (useLocal && typeof localStorage !== 'undefined') {
        try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
      }
      return null;
    }
    function persist() {
      var json = api['export']();
      if (adapter) { try { adapter.save(json); } catch (e) {} return; }
      if (drive) { try { drive.writeFile(STORAGE_KEY, json); } catch (e) {} }
      if (useLocal && typeof localStorage !== 'undefined') {
        try { localStorage.setItem(STORAGE_KEY, json); } catch (e) {}
      }
    }
    function loadStored() {
      var raw = readStored();
      if (!raw) return false;
      try {
        var parsed = JSON.parse(raw);
        var list = Array.isArray(parsed) ? parsed : parsed.blocks;
        var check = verifyBlocks(list);
        if (!check.ok) { loadError = 'stored chain refused: ' + check.errors.join('; '); return false; }
        blocks = list;
        return true;
      } catch (e) { loadError = 'stored chain unreadable: ' + e.message; return false; }
    }

    function makeBlock(record, type, label, verdict, recordHash, algo, timestamp) {
      var b = {
        index: blocks.length,
        timestamp: timestamp || now(),
        prevHash: blocks.length ? blocks[blocks.length - 1].hash : GENESIS_PREV,
        recordHash: recordHash,
        type: String(type || 'record'),
        label: String(label || ''),
        verdict: verdict,
        keeper: KEEPER,
        hashAlgo: algo,
        hash: null
      };
      b.hash = hashWithAlgo(blockHashInput(b), algo);
      return b;
    }
    function checkVerdict(v) {
      var verdict = v || 'documented';
      if (VERDICTS.indexOf(verdict) < 0)
        throw new Error('MAAT chain: unknown verdict "' + verdict + '" (one of ' + VERDICTS.join(', ') + ')');
      return verdict;
    }

    var api = {
      keeper: KEEPER,
      circuit: CIRCUIT.slice(),
      model: MODEL_LABEL,
      get loadError() { return loadError; },

      attachRodin: function (coreOrStorage) {
        setDrive(coreOrStorage);
        if (!blocks.length) loadStored();
        if (blocks.length) persist();
        return api;
      },

      // add(record, type, label[, {verdict, timestamp}]) -> block.
      // Only the record hash enters the ledger; contents stay with the owner.
      add: function (record, type, label, addOpts) {
        addOpts = addOpts || {};
        var verdict = checkVerdict(addOpts.verdict);
        var rh = hashSync(canonical(record === undefined ? null : record), forceFallback);
        var b = makeBlock(record, type, label, verdict, rh.hash, rh.algo, addOpts.timestamp);
        blocks.push(b);
        persist();
        return Object.assign({}, b);
      },
      // Browser SHA-256 path via SubtleCrypto.
      addAsync: function (record, type, label, addOpts) {
        addOpts = addOpts || {};
        var verdict = checkVerdict(addOpts.verdict);
        var ts = addOpts.timestamp || now();
        var prev = blocks.length ? blocks[blocks.length - 1].hash : GENESIS_PREV;
        return hashAsync(canonical(record === undefined ? null : record), forceFallback)
          .then(function (rh) {
            var fields = {
              index: blocks.length, timestamp: ts, prevHash: prev,
              recordHash: rh.hash, type: String(type || 'record'),
              label: String(label || ''), verdict: verdict, keeper: KEEPER, hashAlgo: rh.algo
            };
            return hashAsync(blockHashInput(fields), forceFallback).then(function (bh) {
              var b = Object.assign({}, fields, { hash: bh.hash });
              blocks.push(b);
              persist();
              return Object.assign({}, b);
            });
          });
      },

      verify: function () { return verifyBlocks(blocks); },
      verifyAsync: function () {
        var list = blocks.slice();
        var errors = [], prev = GENESIS_PREV, chain = Promise.resolve();
        list.forEach(function (b, i) {
          chain = chain.then(function () {
            if (b.index !== i) errors.push('block ' + i + ': index is ' + b.index);
            if (b.keeper !== KEEPER) errors.push('block ' + i + ': keeper invariant violated (keeper=' + b.keeper + ')');
            if (b.prevHash !== prev) errors.push('block ' + i + ': prevHash does not link to previous block');
            prev = b.hash;
            var sync = hashWithAlgo(blockHashInput(b), b.hashAlgo);
            if (sync !== null) {
              if (sync !== b.hash) errors.push('block ' + i + ': hash mismatch (tampered or corrupted)');
              return null;
            }
            return hashAsync(blockHashInput(b)).then(function (r) {
              if (r.hash !== b.hash) errors.push('block ' + i + ': hash mismatch (tampered or corrupted)');
            });
          });
        });
        return chain.then(function () {
          return {
            ok: errors.length === 0,
            verdict: errors.length === 0 ? 'documented' : 'contradicted',
            errors: errors, blocks: list.length,
            head: list.length ? list[list.length - 1].hash : null, keeper: KEEPER
          };
        });
      },

      // Does this record match a block's recordHash? (contents never stored)
      verifyRecord: function (record, blockOrIndex) {
        var b = typeof blockOrIndex === 'number' ? blocks[blockOrIndex] : blockOrIndex;
        if (!b) return { ok: false, verdict: 'contradicted', errors: ['no such block'] };
        var recomputed = hashWithAlgo(canonical(record === undefined ? null : record), b.hashAlgo);
        if (recomputed === null)
          return { ok: false, verdict: 'unfalsifiable', errors: ['sha256 record check needs verifyRecordAsync in browser'] };
        var ok = recomputed === b.recordHash;
        return { ok: ok, verdict: ok ? 'documented' : 'contradicted', recordHash: b.recordHash, recomputed: recomputed };
      },

      blocks: function () { return blocks.map(function (b) { return Object.assign({}, b); }); },
      length: function () { return blocks.length; },
      head: function () { return blocks.length ? Object.assign({}, blocks[blocks.length - 1]) : null; },

      'export': function () {
        return JSON.stringify({
          format: 'maat-chain/1', keeper: KEEPER, circuit: CIRCUIT.slice(),
          model: MODEL_LABEL, exportedAt: now(), blocks: blocks
        }, null, 2);
      },
      // Import refuses a tampered chain and leaves the current ledger intact.
      'import': function (json) {
        var parsed = typeof json === 'string' ? JSON.parse(json) : json;
        var list = Array.isArray(parsed) ? parsed : parsed && parsed.blocks;
        var check = verifyBlocks(list);
        if (!check.ok)
          throw new Error('MAAT chain import refused (verdict contradicted): ' + check.errors.join('; '));
        blocks = list.map(function (b) { return Object.assign({}, b); });
        persist();
        return { ok: true, verdict: 'documented', blocks: blocks.length, head: check.head, keeper: KEEPER };
      },

      // ---- provenance helpers ----
      anchorCode: function (source, label) {
        return api.add({ kind: 'code', source: String(source) }, 'code',
          label || 'MAAT program source', { verdict: 'documented' });
      },
      anchorMeasurement: function (record, label) {
        var verdict = record && typeof record === 'object' && record.verdict ? record.verdict : 'documented';
        return api.add({ kind: 'measurement', record: record }, 'measurement',
          label || 'measurement record', { verdict: verdict });
      },
      anchorPaper: function (hash, label) {
        if (!hash || typeof hash !== 'string' || !hash.trim())
          throw new Error('MAAT chain: anchorPaper needs the paper hash (non-empty string)');
        return api.add({ kind: 'paper', paperHash: hash.trim() }, 'paper',
          label || 'paper hash', { verdict: 'documented' });
      },
      anchorUniverse: function (modelJson, label) {
        var model = typeof modelJson === 'string' ? modelJson : canonical(modelJson);
        // A universe model is a simulation record, not a demonstrated claim.
        return api.add({ kind: 'universe-model', model: model }, 'universe',
          label || 'universe model', { verdict: 'unproven' });
      },

      // Self-simplify generations (coordinator: maat.selfLoop() each Run).
      // One ledger record per generation, type "generation", sizes kept,
      // source stored as hash only, glyph form preserved as count + hash.
      // Honest: a generation that grew is recorded simpler:false, not hidden.
      anchorGeneration: function (gen, label) {
        gen = gen || {};
        var source = gen.source != null ? String(gen.source) : null;
        var bytes = gen.bytes != null ? Number(gen.bytes)
          : (source != null ? utf8Bytes(source).length : null);
        if (bytes == null || Number.isNaN(bytes))
          throw new Error('MAAT chain: generation record needs source or bytes size');
        var glyphs = gen.glyphs != null ? Number(gen.glyphs)
          : (gen.glyphText != null
            ? Array.from(String(gen.glyphText)).filter(function (ch) {
                return GLYPHS.indexOf(ch) >= 0;
              }).length : null);
        var prevBytes = gen.prevBytes != null ? Number(gen.prevBytes) : null;
        var record = {
          kind: 'generation',
          generation: gen.generation != null ? Number(gen.generation) : null,
          bytes: bytes,
          prevBytes: prevBytes,
          deltaBytes: prevBytes != null ? bytes - prevBytes : null,
          simpler: prevBytes != null ? bytes < prevBytes : null,
          glyphs: glyphs,
          sourceHash: source != null ? hashSync(source, forceFallback).hash
            : (gen.sourceHash || null),
          glyphHash: gen.glyphText != null
            ? hashSync(String(gen.glyphText), forceFallback).hash
            : (gen.glyphHash || null),
          stateRoot: gen.stateRoot || null
        };
        var block = api.add(record, 'generation',
          label || ('generation ' + (record.generation != null ? record.generation : '?') +
            ' - ' + bytes + ' bytes' + (glyphs != null ? ', ' + glyphs + ' glyphs' : '')),
          { verdict: 'documented' });
        block.generation = record;
        return block;
      },
      // Chain a whole self-simplify run: one execution block per generation
      // (circuit order, flip, keeper 9, state root), glyph preserved, and
      // optionally one provenance ledger record per generation.
      traceGenerations: function (generations, genOpts) {
        genOpts = genOpts || {};
        var prevBytes = null;
        var steps = (generations || []).map(function (gen, i) {
          var source = gen.source != null ? String(gen.source) : null;
          var bytes = gen.bytes != null ? Number(gen.bytes)
            : (source != null ? utf8Bytes(source).length : null);
          var glyphCount = gen.glyphs != null ? Number(gen.glyphs)
            : (gen.glyphText != null
              ? Array.from(String(gen.glyphText)).filter(function (ch) {
                  return GLYPHS.indexOf(ch) >= 0;
                }).length : null);
          var step = {
            instruction: 'generation ' + (gen.generation != null ? gen.generation : i) +
              ' simplify',
            input: { prevBytes: prevBytes },
            output: {
              generation: gen.generation != null ? Number(gen.generation) : i,
              bytes: bytes,
              deltaBytes: prevBytes != null && bytes != null ? bytes - prevBytes : null,
              simpler: prevBytes != null && bytes != null ? bytes < prevBytes : null,
              glyphs: glyphCount,
              sourceHash: source != null ? hashSync(source, forceFallback).hash
                : (gen.sourceHash || null)
            }
          };
          if (bytes != null) prevBytes = bytes;
          return step;
        });
        var trace = api.traceExecution(
          genOpts.program || 'maat.selfLoop() generations',
          { steps: steps }, { anchor: !!genOpts.anchor,
            label: genOpts.label || 'self-simplify generations' });
        if (genOpts.anchorEach) {
          var pb = null;
          (generations || []).forEach(function (gen, i) {
            api.anchorGeneration(Object.assign({}, gen, {
              generation: gen.generation != null ? gen.generation : i,
              prevBytes: gen.prevBytes != null ? gen.prevBytes : pb,
              stateRoot: trace.stateRoot
            }));
            var b = gen.bytes != null ? Number(gen.bytes)
              : (gen.source != null ? utf8Bytes(String(gen.source)).length : null);
            if (b != null) pb = b;
          });
        }
        return trace;
      },

      // ---- execution chain: blockchain is how MAAT code works ----
      // traceExecution(program, runFn | outputs | {outputs, instructions} |
      //   {steps:[{instruction, input, output, branch}] } [, opts])
      // opts: {instructions, branches, inputs, anchor:boolean, label}
      // Logical time only (no wall clock in hashes): same program + same
      // outputs => identical chain, every replay, every machine.
      traceExecution: function (program, runFnOrOutputs, traceOpts) {
        traceOpts = traceOpts || {};
        var data = typeof runFnOrOutputs === 'function'
          ? runFnOrOutputs(program) : runFnOrOutputs;
        var steps = normalizeTraceInput(data, traceOpts);
        var programText = String(program == null ? '' : program);
        var programHash = hashSync(programText, forceFallback);
        var algo = programHash.algo;
        var statements = splitStatements(programText);
        var execBlocks = [];
        var rootHash = genesisRoot(forceFallback);

        function pushBlock(fields) {
          var b = Object.assign({
            index: execBlocks.length,
            logicalTime: execBlocks.length,
            prevHash: execBlocks.length ? execBlocks[execBlocks.length - 1].hash : GENESIS_PREV,
            keeper: KEEPER, hashAlgo: algo, hash: null
          }, fields);
          b.hash = hashWithAlgo(canonical({
            index: b.index, logicalTime: b.logicalTime, prevHash: b.prevHash,
            instruction: b.instruction, inputs: b.inputs, output: b.output,
            sector: b.sector, phase: b.phase, flip: b.flip, branch: b.branch,
            keeper: b.keeper, stateRoot: b.stateRoot, hashAlgo: b.hashAlgo
          }), algo);
          execBlocks.push(b);
          return b;
        }

        pushBlock({
          instruction: 'genesis: program loaded',
          inputs: { programHash: programHash.hash },
          output: null, sector: null, phase: null, flip: 3, branch: null,
          stateRoot: rootHash
        });

        var outputs = [];
        steps.forEach(function (step, i) {
          var sector = CIRCUIT[i % CIRCUIT.length];
          var branch = step.branch != null ? step.branch
            : (traceOpts.branches && traceOpts.branches[i] != null ? traceOpts.branches[i] : null);
          var flip = branch === 3 || branch === 6 ? branch : (i % 2 === 0 ? 3 : 6);
          var instruction = step.instruction ||
            (traceOpts.instructions && traceOpts.instructions[i]) ||
            (statements.length === steps.length ? statements[i] : 'step ' + i + ' (output event)');
          if (branch === null && /\b(if|else|flip|timeline|while|for|loop)\b/.test(instruction))
            branch = 'branch-path-recorded';
          var output = normalizeOutput(step.output);
          outputs.push(output);
          rootHash = foldRoot(rootHash, output, i, forceFallback);
          pushBlock({
            instruction: String(instruction),
            inputs: step.input !== undefined ? step.input
              : (traceOpts.inputs && traceOpts.inputs[i] !== undefined ? traceOpts.inputs[i]
                : { prevOutput: i === 0 ? null : outputs[i - 1] }),
            output: output, sector: sector, phase: PHASES[sector],
            flip: flip, branch: branch, stateRoot: rootHash
          });
        });

        var trace = {
          format: 'maat-execution-chain/1',
          model: MODEL_LABEL,
          program: programText, programHash: programHash.hash,
          keeper: KEEPER, circuit: CIRCUIT.slice(),
          steps: steps.length, outputs: outputs,
          blocks: execBlocks, stateRoot: rootHash,
          verdict: 'documented'
        };
        trace.glyph = {
          header: '|||||| MAAT CODE ||||||',
          stateRoot: glyphHash(rootHash),
          keeper: glyphNumber(KEEPER),
          blocks: execBlocks.map(blockGlyphs),
          text: traceGlyphs(trace)
        };
        lastTrace = trace;
        if (traceOpts.anchor) {
          api.add({
            kind: 'execution', programHash: programHash.hash,
            stateRoot: rootHash, steps: steps.length, outputs: outputs
          }, 'execution', traceOpts.label || 'MAAT execution chain',
            { verdict: 'documented' });
        }
        return trace;
      },

      verifyExecution: function (trace) { return verifyExecution(trace, forceFallback); },

      // Deterministic replay from genesis: re-verify every block, re-fold
      // the state root, reproduce outputs. Optionally re-run the program
      // (opts {program, runFn}) and require identical normalized outputs.
      // A tampered block breaks the chain: replay is refused, verdict
      // contradicted. Nothing is "repaired" silently.
      replay: function (trace, replayOpts) {
        replayOpts = replayOpts || {};
        var check = verifyExecution(trace, forceFallback);
        if (!check.ok) {
          return {
            ok: false, verdict: 'contradicted', refused: true,
            errors: check.errors, outputs: null, stateRoot: null, keeper: KEEPER
          };
        }
        var result = {
          ok: true, verdict: 'documented', refused: false, errors: [],
          outputs: check.outputs, stateRoot: check.stateRoot,
          blocks: check.blocks, keeper: KEEPER
        };
        if (typeof replayOpts.runFn === 'function') {
          var rerun = replayOpts.runFn(
            replayOpts.program != null ? replayOpts.program : trace.program);
          var rerunOutputs = normalizeOutputs(
            Array.isArray(rerun) ? rerun : (rerun && (rerun.outputs || rerun.output)) || []);
          result.rerunOutputs = rerunOutputs;
          result.rerunMatches = canonical(rerunOutputs) === canonical(check.outputs);
          if (!result.rerunMatches) {
            result.ok = false;
            result.verdict = 'contradicted';
            result.errors.push('replay divergence: re-run outputs differ from chained outputs');
          }
        }
        return result;
      },

      // Current state root: last execution trace if any, else ledger head,
      // else the keeper genesis root.
      stateRoot: function () {
        if (lastTrace) return lastTrace.stateRoot;
        if (blocks.length) return blocks[blocks.length - 1].hash;
        return genesisRoot(forceFallback);
      },
      lastTrace: function () { return lastTrace; },
      // MAAT native glyph form of a trace (default: last execution).
      glyphText: function (trace) {
        var t = trace || lastTrace;
        if (!t) throw new Error('MAAT chain: no execution chain traced yet');
        return traceGlyphs(t);
      },

      // ---- Solana anchor: prepared, never sent ----
      // anchorPayload([blockIndex]) -> SPL Memo instruction payload carrying
      // hashes only. No keys, no signing, no sending, no spending here.
      anchorPayload: function (blockIndex) {
        if (!blocks.length)
          throw new Error('MAAT chain: nothing to anchor yet (ledger is empty)');
        var b = blockIndex == null ? blocks[blocks.length - 1] : blocks[blockIndex];
        if (!b) throw new Error('MAAT chain: no block at index ' + blockIndex);
        var memo = buildMemo(b);
        return {
          status: 'prepared-not-sent',
          label: 'Prepared Solana anchor - NOT sent. No private key held, ' +
            'no transaction signed, sent, or paid for by MAAT.',
          network: 'solana-mainnet-beta (sender chooses; devnet works for a test anchor)',
          program: 'SPL Memo v2',
          programId: MEMO_PROGRAM_ID,
          memo: memo,
          memoBytes: utf8Bytes(memo).length,
          memoMaxBytes: MEMO_MAX_BYTES,
          instruction: {
            programId: MEMO_PROGRAM_ID,
            keys: [], // memo with no signer accounts; add the sender as signer
                      // account only if signer attribution is wanted
            dataUtf8: memo,
            dataBase64: base64Utf8(memo),
            dataHex: hexUtf8(memo)
          },
          blockIndex: b.index, blockHash: b.hash, recordHash: b.recordHash,
          type: b.type, verdict: b.verdict, keeper: KEEPER,
          hashAlgo: b.hashAlgo,
          hashNote: b.hashAlgo === 'sha256'
            ? 'SHA-256 hash anchored; record contents are not in the memo.'
            : 'WARNING: ' + b.hashAlgo + ' is a fallback checksum, not SHA-256. ' +
              'Re-anchor from Node or via addAsync (SubtleCrypto) for a cryptographic hash.',
          sendInstructions: [
            'Owner sends with the owner wallet only. This module never holds keys.',
            'Build one transaction with a single instruction: programId above, ' +
              'keys [], data = UTF-8 bytes of memo (dataBase64/dataHex provided).',
            'With @solana/web3.js: new TransactionInstruction({ programId: new PublicKey(programId), keys: [], data: Buffer.from(memo, "utf8") }); ' +
              'fee payer is the sender wallet; a memo-only transaction costs the base network fee.',
            'Record the resulting transaction signature next to this payload; ' +
              'the signature is the public proof handle.'
          ],
          verification: {
            explorerTx: 'https://explorer.solana.com/tx/<TRANSACTION_SIGNATURE>',
            explorerSearch: 'https://explorer.solana.com/search?q=<TRANSACTION_SIGNATURE_OR_SENDER_ADDRESS>',
            instructions: [
              'After sending, open explorerTx with the real signature: the memo ' +
                'text appears in the transaction instruction/logs.',
              'Compare the memo hash fields against this ledger block (blockHash, recordHash).',
              'Read-only RPC alternative: getSignaturesForAddress on the sender ' +
                'address returns a memo field for memo transactions.',
              'Memo text alone is not searchable on Solana Explorer; the ' +
                'transaction signature (or sender address) is the lookup key.'
            ]
          }
        };
      }
    };

    loadStored();
    return api;
  }

  function buildMemo(b) {
    var base = 'MAAT1|keeper:9|block:' + b.index + '|hash:' + b.hash +
      '|record:' + b.recordHash + '|type:' + b.type + '|verdict:' + b.verdict +
      '|ts:' + b.timestamp;
    var label = String(b.label || '').replace(/[|\r\n]+/g, ' ').trim();
    if (!label) return base;
    var memo = base + '|label:' + label;
    while (utf8Bytes(memo).length > MEMO_MAX_BYTES && label.length) {
      label = label.slice(0, -1);
      memo = base + '|label:' + label;
    }
    return memo;
  }

  function splitStatements(program) {
    return String(program).split(';').map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length > 0; });
  }
  function normalizeTraceInput(data, traceOpts) {
    if (data == null) return [];
    if (Array.isArray(data)) {
      return data.map(function (o) {
        return o && typeof o === 'object' && ('output' in o || 'instruction' in o)
          ? o : { output: o };
      });
    }
    if (Array.isArray(data.steps)) return data.steps;
    var outputs = data.outputs || data.output || [];
    return outputs.map(function (o, i) {
      return {
        output: o,
        instruction: data.instructions && data.instructions[i],
        input: data.inputs && data.inputs[i],
        branch: data.branches && data.branches[i]
      };
    });
  }

  function verifyExecution(trace, forceFallback) {
    var errors = [];
    var t = typeof trace === 'string' ? safeParse(trace) : trace;
    if (!t || !Array.isArray(t.blocks))
      return { ok: false, verdict: 'contradicted', errors: ['not an execution chain'], outputs: null, stateRoot: null, blocks: 0, keeper: KEEPER };
    var prev = GENESIS_PREV;
    var rootHash = genesisRoot(forceFallback);
    var outputs = [];
    t.blocks.forEach(function (b, i) {
      if (!b || typeof b !== 'object') { errors.push('block ' + i + ': not an object'); return; }
      if (b.index !== i) errors.push('block ' + i + ': index is ' + b.index);
      if (b.keeper !== KEEPER)
        errors.push('block ' + i + ': keeper consensus invariant violated (keeper=' + b.keeper + ', must be 9); block invalid');
      if (b.prevHash !== prev) errors.push('block ' + i + ': prevHash does not link to previous block');
      if (i === 0) {
        if (b.stateRoot !== rootHash) errors.push('genesis block: state root is not the keeper genesis root');
      } else {
        var step = i - 1;
        var sector = CIRCUIT[step % CIRCUIT.length];
        if (b.sector !== sector)
          errors.push('block ' + i + ': sector ' + b.sector + ' breaks circuit production order (expected ' + sector + ')');
        if (b.phase !== PHASES[sector])
          errors.push('block ' + i + ': phase ' + b.phase + ' does not match sector ' + sector);
        if (b.flip !== 3 && b.flip !== 6)
          errors.push('block ' + i + ': flip ' + b.flip + ' is not 3 or 6');
        else if (b.branch == null && b.flip !== (step % 2 === 0 ? 3 : 6))
          errors.push('block ' + i + ': flip register out of sequence (expected ' + (step % 2 === 0 ? 3 : 6) + ')');
        rootHash = foldRoot(rootHash, b.output, step, forceFallback);
        if (b.stateRoot !== rootHash)
          errors.push('block ' + i + ': state root mismatch (output or order tampered)');
        outputs.push(normalizeOutput(b.output));
      }
      var recomputed = hashWithAlgo(canonical({
        index: b.index, logicalTime: b.logicalTime, prevHash: b.prevHash,
        instruction: b.instruction, inputs: b.inputs, output: b.output,
        sector: b.sector, phase: b.phase, flip: b.flip, branch: b.branch,
        keeper: b.keeper, stateRoot: b.stateRoot, hashAlgo: b.hashAlgo
      }), b.hashAlgo);
      if (recomputed === null)
        errors.push('block ' + i + ': ' + b.hashAlgo + ' cannot be checked synchronously here');
      else if (recomputed !== b.hash)
        errors.push('block ' + i + ': hash mismatch (tampered or corrupted)');
      prev = b.hash;
    });
    if (t.stateRoot && t.stateRoot !== rootHash)
      errors.push('chain state root does not match re-folded root');
    return {
      ok: errors.length === 0,
      verdict: errors.length === 0 ? 'documented' : 'contradicted',
      errors: errors, outputs: outputs, stateRoot: rootHash,
      blocks: t.blocks.length, keeper: KEEPER
    };
  }
  function safeParse(s) { try { return JSON.parse(s); } catch (e) { return null; } }

  // ---------- singleton + module surface ----------
  var defaultChain = createChain();

  var BUILTIN_SIGNATURES = [
    'maat.chain.add(type, label, recordText) -> "block N anchored locally, hash <prefix>, keeper 9"',
    'maat.chain.code(source, label) -> anchor program source hash',
    'maat.chain.measurement(recordText, label) -> anchor measurement record hash',
    'maat.chain.paper(hash, label) -> anchor paper hash',
    'maat.chain.universe(modelJson, label) -> anchor universe model hash (verdict unproven)',
    'maat.chain.trace(program) -> run program, chain every step, return "steps N, state root <prefix>, keeper 9"',
    'maat.chain.replay() -> replay last execution chain from genesis, return verdict + state root (refused if tampered)',
    'maat.chain.stateRoot() -> current execution state root (or ledger head)',
    'maat.chain.verify() -> verify provenance ledger, return verdict + block count',
    'maat.chain.head() -> latest ledger block summary',
    'maat.chain.blocks() -> ledger block count and types',
    'maat.chain.export() -> ledger JSON (maat-chain/1)',
    'maat.chain.import(json) -> import ledger JSON; tampered chain refused',
    'maat.chain.anchor() -> Solana memo payload summary, labeled prepared-not-sent',
    'maat.chain.glyph() -> last execution chain in MAAT native glyph form (|||||| MAAT CODE ||||||, per-block sector/flip/keeper/hash/state-root glyphs)',
    'maat.chain.generation(n, bytes, glyphs) -> ledger record type generation (coordinator: maat.selfLoop() calls anchorGeneration/traceGenerations each Run; one execution block + one ledger record per generation, glyph preserved)',
    'maat.chain.keeper() -> 9'
  ];

  return {
    createChain: createChain,
    defaultChain: defaultChain,
    KEEPER: KEEPER, CIRCUIT: CIRCUIT.slice(), PHASES: Object.assign({}, PHASES),
    VERDICTS: VERDICTS.slice(), STORAGE_KEY: STORAGE_KEY,
    MEMO_PROGRAM_ID: MEMO_PROGRAM_ID, MEMO_MAX_BYTES: MEMO_MAX_BYTES,
    MODEL_LABEL: MODEL_LABEL, BUILTIN_SIGNATURES: BUILTIN_SIGNATURES,
    GLYPHS: GLYPHS.slice(), glyphNumber: glyphNumber, glyphHash: glyphHash,
    blockGlyphs: blockGlyphs, traceGlyphs: traceGlyphs,
    canonical: canonical, normalizeOutput: normalizeOutput,
    normalizeOutputs: normalizeOutputs,
    hashSync: hashSync, hashAsync: hashAsync,
    stateRootFromOutputs: stateRootFromOutputs,
    verifyBlocks: verifyBlocks, verifyExecution: verifyExecution,
    // singleton convenience (coordinator builtins call these)
    add: function () { return defaultChain.add.apply(null, arguments); },
    addAsync: function () { return defaultChain.addAsync.apply(null, arguments); },
    verify: function () { return defaultChain.verify(); },
    verifyAsync: function () { return defaultChain.verifyAsync(); },
    verifyRecord: function () { return defaultChain.verifyRecord.apply(null, arguments); },
    blocks: function () { return defaultChain.blocks(); },
    head: function () { return defaultChain.head(); },
    'export': function () { return defaultChain['export'](); },
    'import': function (json) { return defaultChain['import'](json); },
    anchorCode: function () { return defaultChain.anchorCode.apply(null, arguments); },
    anchorMeasurement: function () { return defaultChain.anchorMeasurement.apply(null, arguments); },
    anchorPaper: function () { return defaultChain.anchorPaper.apply(null, arguments); },
    anchorUniverse: function () { return defaultChain.anchorUniverse.apply(null, arguments); },
    anchorGeneration: function () { return defaultChain.anchorGeneration.apply(null, arguments); },
    traceGenerations: function () { return defaultChain.traceGenerations.apply(null, arguments); },
    anchorPayload: function () { return defaultChain.anchorPayload.apply(null, arguments); },
    traceExecution: function () { return defaultChain.traceExecution.apply(null, arguments); },
    replay: function () { return defaultChain.replay.apply(null, arguments); },
    stateRoot: function () { return defaultChain.stateRoot(); },
    attachRodin: function (c) { return defaultChain.attachRodin(c); }
  };
});
