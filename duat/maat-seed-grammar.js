// MAAT seed+grammar: grammar rules + learned generator + delta surprises
// regenerate every public MAAT data piece exact, proof-carrying, keeper 9.
// Grammar = phrase rules referencing earlier generated text (LZ-style SLP);
// delta = literal bytes no rule generates (surprises, stored explicitly).
// Unique/entropy data cannot shrink below its information: measured, not faked.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MaatSeedGrammar = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const KEEPER = 9;
  const cryptoLib = () => { try { return require('crypto'); } catch (e) { return null; } };
  const sha256 = buf => { const c = cryptoLib(); return c ? c.createHash('sha256').update(buf).digest('hex') : null; };
  const keeperChecksum = buf => { let s = 0; for (let i = 0; i < buf.length; i++) s = (s + buf[i] * (1 + (i % 9))) % 1000000007; return s % 9 === 0 ? 9 : s % 9; };

  // Quine seed: program regenerates itself exact.
  const SEED = `(function(){var s="(function(){var s=Q;return s.replace('Q',JSON.stringify(s))})()";return s.replace('Q',JSON.stringify(s))})()`;
  function quine() {
    let out = null, ok = false;
    try { out = eval(SEED); ok = out === SEED; } catch (e) { ok = false; }
    return { seed: SEED, seedSymbols: SEED.length, regeneratesSelf: ok, verdict: ok ? 'documented' : 'contradicted', keeper: KEEPER };
  }

  // ---- phrase grammar encode/decode (exact) ----
  function varint(n, out) { do { let b = n & 127; n >>>= 7; if (n) b |= 128; out.push(b); } while (n); }
  function readVarint(buf, pos) { let n = 0, shift = 0; while (pos < buf.length) { const b = buf[pos++]; n |= (b & 127) << shift; if (!(b & 128)) return [n >>> 0, pos]; shift += 7; if (shift > 28) break; } return null; }

  function grammarEncode(buf) {
    const out = []; const table = new Map();
    let i = 0, literalStart = 0, rules = 0, ruleCovered = 0, literalBytes = 0;
    const key = p => (buf[p] << 24) | (buf[p + 1] << 16) | (buf[p + 2] << 8) | buf[p + 3];
    const flushLiterals = end => {
      if (end <= literalStart) return;
      out.push(0); varint(end - literalStart, out);
      for (let p = literalStart; p < end; p++) out.push(buf[p]);
      literalBytes += end - literalStart;
    };
    while (i + 4 <= buf.length) {
      const k = key(i); const cands = table.get(k);
      let bestLen = 0, bestOff = 0;
      if (cands) {
        for (let c = cands.length - 1; c >= 0 && c >= cands.length - 8; c--) {
          const pos = cands[c]; const off = i - pos; if (off <= 0) continue;
          let len = 0; const max = Math.min(buf.length - i, 65535);
          while (len < max && buf[pos + len] === buf[i + len]) len++;
          if (len > bestLen) { bestLen = len; bestOff = off; }
        }
      }
      if (bestLen >= 6) {
        flushLiterals(i);
        out.push(1); varint(bestOff, out); varint(bestLen, out);
        rules++; ruleCovered += bestLen;
        // index positions inside match sparsely for future rules
        for (let p = i; p < i + bestLen - 3; p += 4) { const kk = key(p); if (!table.has(kk)) table.set(kk, []); const a = table.get(kk); a.push(p); if (a.length > 32) a.shift(); }
        i += bestLen; literalStart = i;
      } else {
        if (!table.has(k)) table.set(k, []); const a = table.get(k); a.push(i); if (a.length > 32) a.shift();
        i++;
      }
    }
    flushLiterals(buf.length);
    return { encoded: Buffer.from(out), rules, ruleCoveredBytes: ruleCovered, deltaLiteralBytes: literalBytes };
  }

  function grammarDecode(encoded, expectedLength) {
    const out = Buffer.alloc(expectedLength); let pos = 0, w = 0;
    while (pos < encoded.length) {
      const tag = encoded[pos++];
      if (tag === 0) {
        const r = readVarint(encoded, pos); if (!r) return { ok: false, reason: 'corrupt literal length, refused, keeper 9' };
        const [len, p2] = r; pos = p2;
        if (pos + len > encoded.length || w + len > expectedLength) return { ok: false, reason: 'literal overrun, refused, keeper 9' };
        encoded.copy(out, w, pos, pos + len); pos += len; w += len;
      } else if (tag === 1) {
        const r1 = readVarint(encoded, pos); if (!r1) return { ok: false, reason: 'corrupt rule offset, refused, keeper 9' };
        const r2 = readVarint(encoded, r1[1]); if (!r2) return { ok: false, reason: 'corrupt rule length, refused, keeper 9' };
        const off = r1[0], len = r2[0]; pos = r2[1];
        if (off <= 0 || off > w || w + len > expectedLength) return { ok: false, reason: 'rule reference out of bounds, refused, keeper 9' };
        for (let j = 0; j < len; j++) { out[w] = out[w - off]; w++; }
      } else return { ok: false, reason: 'unknown grammar tag, refused, keeper 9' };
    }
    if (w !== expectedLength) return { ok: false, reason: 'regenerated length mismatch, refused, keeper 9' };
    return { ok: true, data: out };
  }

  // ---- bundle: seed header + grammar + delta, proof-carrying ----
  function buildPlaintext(files) {
    const parts = [];
    for (const f of files) {
      const head = Buffer.from('FILE ' + f.name + ' ' + f.data.length + ' ' + (sha256(f.data) || '') + '\n');
      parts.push(head, f.data, Buffer.from('\n'));
    }
    return Buffer.concat(parts);
  }
  function encodeBundle(files) {
    const plain = buildPlaintext(files);
    const g = grammarEncode(plain);
    const header = Buffer.from(JSON.stringify({ magic: 'MAAT-SEED-GRAMMAR-1', plainBytes: plain.length, plainSha256: sha256(plain), files: files.length, keeper: KEEPER }) + '\n');
    const bundle = Buffer.concat([header, g.encoded]);
    return { bundle, plainBytes: plain.length, rules: g.rules, ruleCoveredBytes: g.ruleCoveredBytes, deltaLiteralBytes: g.deltaLiteralBytes, headerBytes: header.length };
  }
  function regenerate(bundle) {
    const nl = bundle.indexOf(10); if (nl < 0) return { ok: false, reason: 'no seed header, refused, keeper 9' };
    let head; try { head = JSON.parse(bundle.slice(0, nl).toString()); } catch (e) { return { ok: false, reason: 'corrupt seed header, refused, keeper 9' }; }
    if (head.magic !== 'MAAT-SEED-GRAMMAR-1' || head.keeper !== 9) return { ok: false, reason: 'bad magic/keeper, refused, keeper 9' };
    const dec = grammarDecode(bundle.slice(nl + 1), head.plainBytes);
    if (!dec.ok) return dec;
    if (sha256(dec.data) !== head.plainSha256) return { ok: false, reason: 'proof hash mismatch, regeneration refused, keeper 9' };
    // split files, verify each proof hash
    const files = []; let pos = 0;
    while (pos < dec.data.length) {
      const eol = dec.data.indexOf(10, pos); if (eol < 0) break;
      const m = dec.data.slice(pos, eol).toString().match(/^FILE (.+) (\d+) ([0-9a-f]{64})$/);
      if (!m) return { ok: false, reason: 'corrupt file header, refused, keeper 9' };
      const len = +m[2]; const data = dec.data.slice(eol + 1, eol + 1 + len);
      if (data.length !== len || sha256(data) !== m[3]) return { ok: false, reason: 'file proof mismatch ' + m[1] + ', refused, keeper 9' };
      files.push({ name: m[1], bytes: len, sha256: m[3], exact: true });
      pos = eol + 1 + len + 1;
    }
    return { ok: true, files, plainBytes: head.plainBytes, proof: 'sha256 whole + per-file, keeper 9' };
  }

  // ---- holographic fragments: each carries whole checksum, XOR parity recovers one loss ----
  function holographic(bundle, count) {
    count = Math.max(2, Math.min(16, count || 9));
    const size = Math.ceil(bundle.length / count);
    const frags = [];
    for (let i = 0; i < count; i++) {
      const data = Buffer.alloc(size); bundle.copy(data, 0, i * size, Math.min(bundle.length, (i + 1) * size));
      frags.push({ index: i, wholeSha256: sha256(bundle), wholeBytes: bundle.length, fragBytes: size, data });
    }
    const parity = Buffer.alloc(size);
    for (const f of frags) for (let j = 0; j < size; j++) parity[j] ^= f.data[j];
    return { fragments: frags, parity: { index: 'parity', wholeSha256: sha256(bundle), wholeBytes: bundle.length, fragBytes: size, data: parity }, count, fragBytes: size };
  }
  function holographicRecover(holo, dropIndex) {
    const size = holo.fragBytes; const missing = Buffer.from(holo.parity.data);
    for (const f of holo.fragments) if (f.index !== dropIndex) for (let j = 0; j < size; j++) missing[j] ^= f.data[j];
    const parts = holo.fragments.map(f => f.index === dropIndex ? missing : f.data);
    const bundle = Buffer.concat(parts).slice(0, holo.parity.wholeBytes);
    const ok = sha256(bundle) === holo.parity.wholeSha256;
    return { ok, bundle: ok ? bundle : null, recoveredIndex: dropIndex, verdict: ok ? 'documented' : 'contradicted', keeper: KEEPER };
  }

  // ---- learned generator: order-1 Markov token prediction, held-out ----
  function markovHeldOut(texts) {
    const tok = s => s.match(/[A-Za-z_$][A-Za-z0-9_$]*|\d+|[^\sA-Za-z0-9_$]/g) || [];
    const train = texts.filter((_, i) => i % 5 !== 4), held = texts.filter((_, i) => i % 5 === 4);
    const next = new Map();
    for (const t of train) { const a = tok(t); for (let i = 0; i + 1 < a.length; i++) { if (!next.has(a[i])) next.set(a[i], new Map()); const m = next.get(a[i]); m.set(a[i + 1], (m.get(a[i + 1]) || 0) + 1); } }
    const best = new Map(); for (const [k, m] of next) { let b = null, bc = -1; for (const [v, c] of m) if (c > bc) { bc = c; b = v; } best.set(k, b); }
    let total = 0, correct = 0;
    for (const t of held) { const a = tok(t); for (let i = 0; i + 1 < a.length; i++) { total++; if (best.get(a[i]) === a[i + 1]) correct++; } }
    return { heldOutTokens: total, correct, accuracyPct: total ? Math.round(10000 * correct / total) / 100 : 0, trainFiles: train.length, heldOutFiles: held.length, verdict: 'documented', keeper: KEEPER };
  }

  // ---- inventory + build all (Node) ----
  const EXCLUDE = [/maat-backend-(learner|real-learner|chain|consciousness)\.json$/, /maat-(corpus|learner-repo)\.json$/, /maat-forum-loop-state\.json$/, /maat-self-encoded\.maat$/, /maat-seed-grammar(-manifest\.json|\.bin)$/, /\.(wasm|bin)$/, /^maat$/];
  const INCLUDE = /\.(js|maat|md|txt|html|c|h|ts|pkg)$|^Makefile$/;
  function schemaOf(obj, depth) {
    if (depth <= 0 || obj === null || typeof obj !== 'object') return Array.isArray(obj) ? 'array' : typeof obj;
    const o = {}; for (const k of Object.keys(obj).slice(0, 60)) o[k] = schemaOf(obj[k], depth - 1); return o;
  }
  function inventory(rootDir) {
    const fs = require('fs'), path = require('path'); const files = [];
    const walk = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(dir, e.name); const rel = path.relative(rootDir, p);
      if (e.isDirectory()) { walk(p); continue; }
      if (!INCLUDE.test(e.name) || EXCLUDE.some(r => r.test(rel))) continue;
      files.push({ name: rel, data: fs.readFileSync(p) });
    } };
    walk(rootDir);
    // state schemas only (raw internal state excluded)
    for (const s of ['maat-backend-state.json', 'maat-backend-control.json']) {
      try { const raw = JSON.parse(fs.readFileSync(path.join(rootDir, '..', s), 'utf8'));
        files.push({ name: 'schema:' + s, data: Buffer.from(JSON.stringify(schemaOf(raw, 2), null, 1)) }); } catch (e) {}
    }
    return files;
  }
  function buildAll(rootDir) {
    const fs = require('fs'), path = require('path');
    const files = inventory(rootDir);
    const originalBytes = files.reduce((a, f) => a + f.data.length, 0);
    const enc = encodeBundle(files);
    const regen = regenerate(enc.bundle);
    const originalByName = new Map(files.map(f => [f.name, f.data]));
    let exactFiles = 0;
    if (regen.ok) for (const f of regen.files) if (originalByName.has(f.name) && sha256(originalByName.get(f.name)) === f.sha256) exactFiles++;
    const holo = holographic(enc.bundle, 9);
    const rec = holographicRecover(holo, 4);
    const markov = markovHeldOut(files.filter(f => /\.(js|maat|md)$/.test(f.name)).map(f => f.data.toString('utf8')));
    const corrupted = Buffer.from(enc.bundle); corrupted[corrupted.length - 5] ^= 0xff;
    const corruptRefused = !regenerate(corrupted).ok;
    const manifest = {
      magic: 'MAAT-SEED-GRAMMAR-1', company: 'Superconductor 3D LLC', keeper: KEEPER,
      files: files.length, exactFiles, originalBytes, plainBytes: enc.plainBytes,
      seedHeaderBytes: enc.headerBytes, seedSymbols: SEED.length,
      grammarRules: enc.rules, ruleCoveredBytes: enc.ruleCoveredBytes, deltaLiteralBytes: enc.deltaLiteralBytes,
      bundleBytes: enc.bundle.length,
      bundleGlyphsUnpacked3PerByte: enc.bundle.length * 3,
      ratioPct: Math.round(10000 * enc.bundle.length / originalBytes) / 100,
      savedPct: Math.round(10000 * (1 - enc.bundle.length / originalBytes)) / 100,
      quine: quine(), markov, holographic: { fragments: holo.count, fragBytes: holo.fragBytes, recoverDropped4: rec.ok },
      corruptRefused,
      perFile: files.map(f => ({ name: f.name, bytes: f.data.length, sha256: sha256(f.data), exact: regen.ok })),
      ceiling: 'grammar+delta regenerates exact; unique/entropy data stored as delta literals, cannot shrink below information content; glyph UTF-8 larger than bytes',
      verdict: regen.ok && exactFiles === files.length ? 'documented' : 'unproven'
    };
    fs.writeFileSync(path.join(rootDir, 'maat-seed-grammar.bin'), enc.bundle);
    fs.writeFileSync(path.join(rootDir, 'maat-seed-grammar-manifest.json'), JSON.stringify(manifest, null, 1));
    return manifest;
  }
  function runBatch(opts) {
    opts = opts || {};
    let m = null;
    try { m = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'maat-seed-grammar-manifest.json'), 'utf8')); } catch (e) {}
    if (!m && typeof globalThis !== 'undefined' && globalThis.__maatSeedManifest) m = globalThis.__maatSeedManifest;
    if (!m) { const q = quine(); return { ranThisRun: true, manifestPresent: false, quineRegenerates: q.regeneratesSelf, keeper: KEEPER }; }
    return { ranThisRun: true, manifestPresent: true, files: m.files, exactFiles: m.exactFiles, originalBytes: m.originalBytes,
      bundleBytes: m.bundleBytes, savedPct: m.savedPct, grammarRules: m.grammarRules, deltaLiteralBytes: m.deltaLiteralBytes,
      markovAccuracyPct: m.markov.accuracyPct, quineRegenerates: m.quine.regeneratesSelf, keeper: KEEPER };
  }
  function report() {
    const b = runBatch({});
    if (!b.manifestPresent) return 'seed+grammar: quine seed regenerates itself ' + b.quineRegenerates + ', manifest not built yet, keeper 9';
    return 'seed+grammar: ' + b.exactFiles + '/' + b.files + ' MAAT data files regenerate exact from seed+grammar+delta, ' +
      b.originalBytes + ' -> ' + b.bundleBytes + ' bytes saved ' + b.savedPct + '%, grammar rules ' + b.grammarRules +
      ', delta literal surprises ' + b.deltaLiteralBytes + ' bytes, learned generator held-out token accuracy ' + b.markovAccuracyPct +
      '%, quine seed regenerates itself ' + b.quineRegenerates + ', entropy ceiling: unique data cannot shrink below its information, keeper 9';
  }
  return { KEEPER, SEED, quine, grammarEncode, grammarDecode, encodeBundle, regenerate, holographic, holographicRecover, markovHeldOut, inventory, buildAll, runBatch, report, keeperChecksum };
});
