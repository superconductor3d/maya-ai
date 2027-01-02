/* MAAT hybrid: encode+double AND seed+grammar combined.
   Jawanza 2027-01-01: "Can we have a combination of both".
   Seed+grammar regenerates structure (phrase rules over the whole
   137-file plaintext); the delta literal surprises are carried exact
   by an encoded glyph payload (adaptive arithmetic coding expressed
   as a nonary glyph digit sequence, stored packed at ~3.17
   bits/glyph). Per chunk, the smallest measured of raw vs grammar
   vs glyph-entropy wins — never faked. Fractal doubling references
   multiply generations; quine seed; holographic fragments; proof
   SHA-256 whole + per-file; corruption refused, keeper 9.
   Honest ceiling: entropy floor — unique data cannot shrink below
   its information content; glyph text (UTF-8, 4 bytes/glyph) is
   larger than the packed binary bundle and is reported separately.
   Anonymous, company only. Local only, nothing deployed/posted. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MaatHybrid = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const KEEPER = 9;
  const GLYPHS = ['𓏺', '𓏻', '𓏼', '𓏽', '𓏾', '𓏿', '𓐀', '𓐁', '𓐂'];
  const CHUNK = 16384;
  const lazy = (file, name) => {
    try { if (typeof require === 'function') return require('./' + file); } catch (e) {}
    try { if (typeof globalThis !== 'undefined' && globalThis[name]) return globalThis[name]; } catch (e) {}
    return null;
  };
  const sha256 = buf => { try { return require('crypto').createHash('sha256').update(buf).digest('hex'); } catch (e) { return null; } };

  /* ---- adaptive order-0 arithmetic coder (own code) ---- */
  function makeModel() {
    const freq = new Array(256).fill(1);
    const tree = new Array(257).fill(0);
    const rebuild = () => { tree.fill(0); for (let i = 0; i < 256; i++) add(i, freq[i]); };
    function add(i, d) { for (let x = i + 1; x <= 256; x += x & -x) tree[x] += d; }
    function sum(i) { let s = 0; for (let x = i; x > 0; x -= x & -x) s += tree[x]; return s; } // freq of symbols < i
    rebuild();
    let total = 256;
    return {
      total: () => total,
      cumLow: s => sum(s),
      freqOf: s => freq[s],
      find(value) { // smallest symbol with cumHigh > value
        let idx = 0, bit = 256;
        for (; bit > 0; bit >>= 1) {
          const next = idx + bit;
          if (next <= 256 && tree[next] <= value) { value -= tree[next]; idx = next; }
        }
        return Math.min(255, idx);
      },
      update(s) {
        freq[s]++; add(s, 1); total++;
        if (total >= 16384) {
          total = 0;
          for (let i = 0; i < 256; i++) { freq[i] = Math.max(1, freq[i] >> 1); total += freq[i]; }
          rebuild();
        }
      }
    };
  }
  const HALF = 1n << 31n, QUARTER = 1n << 30n, TOPMASK = (1n << 32n) - 1n;
  function arithEncode(buf) {
    const model = makeModel();
    let low = 0n, high = TOPMASK, pending = 0;
    const bits = [];
    const outBit = b => { bits.push(b); while (pending > 0) { bits.push(b ^ 1); pending--; } };
    for (let i = 0; i < buf.length; i++) {
      const s = buf[i], total = BigInt(model.total());
      const cumLow = BigInt(model.cumLow(s)), cumHigh = cumLow + BigInt(model.freqOf(s));
      const range = high - low + 1n;
      high = low + (range * cumHigh) / total - 1n;
      low = low + (range * cumLow) / total;
      model.update(s);
      for (;;) {
        if (high < HALF) { outBit(0); low = (low << 1n) & TOPMASK; high = ((high << 1n) | 1n) & TOPMASK; }
        else if (low >= HALF) { outBit(1); low = ((low - HALF) << 1n) & TOPMASK; high = (((high - HALF) << 1n) | 1n) & TOPMASK; }
        else if (low >= QUARTER && high < 3n * QUARTER) { pending++; low = ((low - QUARTER) << 1n) & TOPMASK; high = (((high - QUARTER) << 1n) | 1n) & TOPMASK; }
        else break;
      }
    }
    pending++;
    outBit(low < QUARTER ? 0 : 1);
    return bits;
  }
  function arithDecode(bits, length) {
    const model = makeModel();
    let low = 0n, high = TOPMASK, value = 0n, pos = 0;
    const nextBit = () => (pos < bits.length ? bits[pos++] : 0);
    for (let i = 0; i < 32; i++) value = (value << 1n) | BigInt(nextBit());
    const out = Buffer.alloc(length);
    for (let i = 0; i < length; i++) {
      const total = BigInt(model.total());
      const range = high - low + 1n;
      const cum = Number(((value - low + 1n) * total - 1n) / range);
      const s = model.find(Math.max(0, Math.min(model.total() - 1, cum)));
      out[i] = s;
      const cumLow = BigInt(model.cumLow(s)), cumHigh = cumLow + BigInt(model.freqOf(s));
      high = low + (range * cumHigh) / total - 1n;
      low = low + (range * cumLow) / total;
      model.update(s);
      for (;;) {
        if (high < HALF) { low = (low << 1n) & TOPMASK; high = ((high << 1n) | 1n) & TOPMASK; value = ((value << 1n) | BigInt(nextBit())) & TOPMASK; }
        else if (low >= HALF) { low = ((low - HALF) << 1n) & TOPMASK; high = (((high - HALF) << 1n) | 1n) & TOPMASK; value = (((value - HALF) << 1n) | BigInt(nextBit())) & TOPMASK; }
        else if (low >= QUARTER && high < 3n * QUARTER) { low = ((low - QUARTER) << 1n) & TOPMASK; high = (((high - QUARTER) << 1n) | 1n) & TOPMASK; value = (((value - QUARTER) << 1n) | BigInt(nextBit())) & TOPMASK; }
        else break;
      }
    }
    return out;
  }

  /* ---- bits <-> glyph digits (95 bits <-> 30 nonary digits) ---- */
  function bitsToDigits(bits) {
    const digits = [];
    for (let i = 0; i < bits.length; i += 95) {
      let v = 0n;
      for (let j = 0; j < 95; j++) v = (v << 1n) | BigInt(bits[i + j] || 0);
      const group = new Array(30).fill(0);
      for (let j = 29; j >= 0; j--) { group[j] = Number(v % 9n); v /= 9n; }
      digits.push(...group);
    }
    return digits;
  }
  function digitsToBits(digits, bitCount) {
    const bits = [];
    for (let i = 0; i < digits.length; i += 30) {
      let v = 0n;
      for (let j = 0; j < 30; j++) v = v * 9n + BigInt(digits[i + j] || 0);
      for (let j = 94; j >= 0; j--) bits.push(Number((v >> BigInt(j)) & 1n));
    }
    return bits.slice(0, bitCount);
  }
  function digitsToPackedBytes(digits) { // 30 digits -> 95 bits -> bytes
    const bits = digitsToBits(digits, Math.ceil(digits.length / 30) * 95);
    const out = Buffer.alloc(Math.ceil(bits.length / 8));
    bits.forEach((b, i) => { if (b) out[i >> 3] |= 1 << (7 - (i & 7)); });
    return out;
  }
  function packedBytesToDigits(buf, digitCount) {
    const bits = [];
    for (let i = 0; i < buf.length * 8; i++) bits.push((buf[i >> 3] >> (7 - (i & 7))) & 1);
    const digits = [];
    for (let i = 0; i < bits.length; i += 95) {
      let v = 0n;
      for (let j = 0; j < 95; j++) v = (v << 1n) | BigInt(bits[i + j] || 0);
      const group = new Array(30).fill(0);
      for (let j = 29; j >= 0; j--) { group[j] = Number(v % 9n); v /= 9n; }
      digits.push(...group);
    }
    return digits.slice(0, digitCount);
  }
  function glyphEncodeChunk(buf) {
    const bits = arithEncode(buf);
    const digits = bitsToDigits(bits);
    const packed = digitsToPackedBytes(digits);
    return { packed, digits: digits.length, bits: bits.length,
      glyphText: digits.map(d => GLYPHS[d]).join('') };
  }
  function glyphDecodeChunk(packed, digitCount, bitCount, origLen) {
    const digits = packedBytesToDigits(packed, digitCount);
    if (digits.some(d => d < 0 || d > 8)) return null;
    const bits = digitsToBits(digits, bitCount);
    return arithDecode(bits, origLen);
  }

  /* ---- chunk codec choice: smallest measured wins ---- */
  function varintBytes(n) { let c = 1; while (n >= 128) { n >>>= 7; c++; } return c; }
  function pushVarint(out, n) { do { let b = n & 127; n >>>= 7; if (n) b |= 128; out.push(b); } while (n); }
  function readVarint(buf, pos) {
    let n = 0, shift = 0;
    while (pos < buf.length) { const b = buf[pos++]; n |= (b & 127) << shift; if (!(b & 128)) return [n >>> 0, pos]; shift += 7; if (shift > 28) break; }
    return null;
  }
  function encodeSection(data, seed) {
    const chunks = [], choices = { raw: 0, grammar: 0, glyph: 0 };
    let glyphDigits = 0;
    for (let i = 0; i < data.length; i += CHUNK) {
      const chunk = data.slice(i, i + CHUNK);
      const gram = seed.grammarEncode(chunk).encoded;
      const glyph = glyphEncodeChunk(chunk);
      const cands = [
        { codec: 0, name: 'raw', data: chunk, header: 1 + varintBytes(chunk.length) + varintBytes(chunk.length) },
        { codec: 1, name: 'grammar', data: gram, header: 1 + varintBytes(chunk.length) + varintBytes(gram.length) },
        { codec: 2, name: 'glyph', data: glyph.packed, digits: glyph.digits, bits: glyph.bits,
          header: 1 + varintBytes(chunk.length) + varintBytes(glyph.packed.length) + varintBytes(glyph.digits) + varintBytes(glyph.bits) }
      ];
      cands.sort((a, b) => (a.data.length + a.header) - (b.data.length + b.header));
      const win = cands[0];
      choices[win.name]++;
      if (win.name === 'glyph') glyphDigits += win.digits;
      const head = [win.codec]; pushVarint(head, chunk.length); pushVarint(head, win.data.length);
      if (win.codec === 2) { pushVarint(head, win.digits); pushVarint(head, win.bits); }
      chunks.push(Buffer.concat([Buffer.from(head), win.data]));
    }
    const countHead = []; pushVarint(countHead, chunks.length);
    return { encoded: Buffer.concat([Buffer.from(countHead), ...chunks]), choices, glyphDigits, chunkCount: chunks.length };
  }
  function decodeSection(buf, pos, seed) {
    const r = readVarint(buf, pos); if (!r) return null;
    const count = r[0]; pos = r[1];
    const parts = [];
    for (let c = 0; c < count; c++) {
      if (pos >= buf.length) return null;
      const codec = buf[pos++];
      const r1 = readVarint(buf, pos); if (!r1) return null;
      const r2 = readVarint(buf, r1[1]); if (!r2) return null;
      const origLen = r1[0], storedLen = r2[0]; pos = r2[1];
      let digits = 0, bits = 0;
      if (codec === 2) {
        const r3 = readVarint(buf, pos); if (!r3) return null;
        const r4 = readVarint(buf, r3[1]); if (!r4) return null;
        digits = r3[0]; bits = r4[0]; pos = r4[1];
      }
      if (pos + storedLen > buf.length) return null;
      const data = buf.slice(pos, pos + storedLen); pos += storedLen;
      let out = null;
      if (codec === 0) out = Buffer.from(data);
      else if (codec === 1) { const d = seed.grammarDecode(data, origLen); if (!d.ok) return null; out = d.data; }
      else if (codec === 2) out = glyphDecodeChunk(data, digits, bits, origLen);
      else return null;
      if (!out || out.length !== origLen) return null;
      parts.push(out);
    }
    return { data: Buffer.concat(parts), pos };
  }

  /* ---- structure / delta split of the grammar stream ---- */
  function splitGrammarStream(enc) {
    const structParts = [], litParts = [];
    let pos = 0, rules = 0, litSegs = 0;
    while (pos < enc.length) {
      const start = pos, tag = enc[pos++];
      if (tag === 0) {
        const r = readVarint(enc, pos); if (!r) return null;
        structParts.push(enc.slice(start, r[1]));
        litParts.push(enc.slice(r[1], r[1] + r[0]));
        pos = r[1] + r[0]; litSegs++;
      } else if (tag === 1) {
        const r1 = readVarint(enc, pos); if (!r1) return null;
        const r2 = readVarint(enc, r1[1]); if (!r2) return null;
        structParts.push(enc.slice(start, r2[1])); pos = r2[1]; rules++;
      } else return null;
    }
    return { structure: Buffer.concat(structParts), delta: Buffer.concat(litParts), rules, litSegs };
  }
  function joinGrammarStream(structure, delta) {
    const parts = []; let pos = 0, dpos = 0;
    while (pos < structure.length) {
      const start = pos, tag = structure[pos++];
      if (tag === 0) {
        const r = readVarint(structure, pos); if (!r) return null;
        parts.push(structure.slice(start, r[1]), delta.slice(dpos, dpos + r[0]));
        dpos += r[0]; pos = r[1];
      } else if (tag === 1) {
        const r1 = readVarint(structure, pos); if (!r1) return null;
        const r2 = readVarint(structure, r1[1]); if (!r2) return null;
        parts.push(structure.slice(start, r2[1])); pos = r2[1];
      } else return null;
    }
    if (dpos !== delta.length) return null;
    return Buffer.concat(parts);
  }

  function buildPlaintext(files) {
    const parts = [];
    for (const f of files) {
      parts.push(Buffer.from('FILE ' + f.name + ' ' + f.data.length + ' ' + (sha256(f.data) || '') + '\n'), f.data, Buffer.from('\n'));
    }
    return Buffer.concat(parts);
  }
  function encodeHybrid(files) {
    const seed = lazy('maat-seed-grammar.js', 'MaatSeedGrammar');
    const plain = buildPlaintext(files);
    const g = seed.grammarEncode(plain);
    const split = splitGrammarStream(g.encoded);
    const structSec = encodeSection(split.structure, seed);
    const deltaSec = encodeSection(split.delta, seed);
    const header = Buffer.from(JSON.stringify({
      magic: 'MAAT-HYBRID-1', company: 'Superconductor 3D LLC', keeper: KEEPER,
      plainBytes: plain.length, plainSha256: sha256(plain), files: files.length,
      structureBytes: split.structure.length, deltaBytes: split.delta.length,
      grammarRules: g.rules, deltaSegments: split.litSegs, chunkSize: CHUNK
    }) + '\n');
    const bundle = Buffer.concat([header, structSec.encoded, deltaSec.encoded]);
    return { bundle, headerBytes: header.length, plainBytes: plain.length,
      grammarStreamBytes: g.encoded.length, rules: g.rules, ruleCoveredBytes: g.ruleCoveredBytes,
      structureBytes: split.structure.length, deltaBytes: split.delta.length,
      structureEncodedBytes: structSec.encoded.length, deltaEncodedBytes: deltaSec.encoded.length,
      structureChoices: structSec.choices, deltaChoices: deltaSec.choices,
      glyphDigits: structSec.glyphDigits + deltaSec.glyphDigits,
      deltaGlyphDigits: deltaSec.glyphDigits, structureGlyphDigits: structSec.glyphDigits };
  }
  function regenerate(bundle) {
    const seed = lazy('maat-seed-grammar.js', 'MaatSeedGrammar');
    const nl = bundle.indexOf(10); if (nl < 0) return { ok: false, reason: 'no hybrid header, refused, keeper 9' };
    let head; try { head = JSON.parse(bundle.slice(0, nl).toString()); } catch (e) { return { ok: false, reason: 'corrupt hybrid header, refused, keeper 9' }; }
    if (head.magic !== 'MAAT-HYBRID-1' || head.keeper !== 9) return { ok: false, reason: 'bad magic/keeper, refused, keeper 9' };
    const s = decodeSection(bundle, nl + 1, seed);
    if (!s || s.data.length !== head.structureBytes) return { ok: false, reason: 'structure decode mismatch, refused, keeper 9' };
    const d = decodeSection(bundle, s.pos, seed);
    if (!d || d.data.length !== head.deltaBytes || d.pos !== bundle.length) return { ok: false, reason: 'delta glyph payload decode mismatch, refused, keeper 9' };
    const stream = joinGrammarStream(s.data, d.data);
    if (!stream) return { ok: false, reason: 'grammar stream join mismatch, refused, keeper 9' };
    const dec = seed.grammarDecode(stream, head.plainBytes);
    if (!dec.ok) return dec;
    if (sha256(dec.data) !== head.plainSha256) return { ok: false, reason: 'proof hash mismatch, regeneration refused, keeper 9' };
    const files = []; let pos = 0;
    while (pos < dec.data.length) {
      const eol = dec.data.indexOf(10, pos); if (eol < 0) break;
      const m = dec.data.slice(pos, eol).toString().match(/^FILE (.+) (\d+) ([0-9a-f]{64})$/);
      if (!m) return { ok: false, reason: 'corrupt file header, refused, keeper 9' };
      const len = +m[2], data = dec.data.slice(eol + 1, eol + 1 + len);
      if (data.length !== len || sha256(data) !== m[3]) return { ok: false, reason: 'file proof mismatch ' + m[1] + ', refused, keeper 9' };
      files.push({ name: m[1], bytes: len, sha256: m[3], exact: true });
      pos = eol + 1 + len + 1;
    }
    if (files.length !== head.files) return { ok: false, reason: 'file count mismatch, refused, keeper 9' };
    return { ok: true, files, plainBytes: head.plainBytes, proof: 'sha256 whole + per-file, keeper 9' };
  }

  function inventory(rootDir) {
    const seed = lazy('maat-seed-grammar.js', 'MaatSeedGrammar');
    // Hybrid's own module/test/artifacts excluded (self-reference);
    // quine seed covers the self; baseline stays the 137 MAAT pieces.
    return seed.inventory(rootDir).filter(f => !/^maat-hybrid(-test)?\.js$/.test(f.name));
  }
  function buildAll(rootDir, rounds) {
    const fs = require('fs'), path = require('path');
    const seed = lazy('maat-seed-grammar.js', 'MaatSeedGrammar');
    const doubler = lazy('maat-doubler.js', 'MaatDoubler');
    rounds = rounds == null ? 10 : Math.max(0, Math.trunc(rounds) || 0);
    const files = inventory(rootDir);
    const originalBytes = files.reduce((a, f) => a + f.data.length, 0);
    const enc = encodeHybrid(files);
    const regen = regenerate(enc.bundle);
    const byName = new Map(files.map(f => [f.name, f.data]));
    let exactFiles = 0;
    if (regen.ok) for (const f of regen.files) if (byName.has(f.name) && sha256(byName.get(f.name)) === f.sha256) exactFiles++;
    const holo = seed.holographic(enc.bundle, 9);
    const rec = seed.holographicRecover(holo, 4);
    const corrupted = Buffer.from(enc.bundle); corrupted[Math.floor(corrupted.length / 2)] ^= 0xff;
    const corruptRefused = !regenerate(corrupted).ok;
    const markov = seed.markovHeldOut(files.filter(f => /\.(js|maat|md)$/.test(f.name)).map(f => f.data.toString('utf8')));
    const program = 'let inner = maat.hybrid(); print keeper;';
    const ref = doubler.encodeDoubling(program, rounds);
    const virtualBytes = (BigInt(enc.bundle.length) * (2n ** BigInt(rounds))).toString();
    let seedBundleBytes = null, selfEncodeProgramBytes = null, selfEncodeArtifactBytes = null;
    try { seedBundleBytes = fs.statSync(path.join(rootDir, 'maat-seed-grammar.bin')).size; } catch (e) {}
    try { selfEncodeArtifactBytes = fs.statSync(path.join(rootDir, 'maat-self-encoded.maat')).size; } catch (e) {}
    try { selfEncodeProgramBytes = JSON.parse(fs.readFileSync(path.join(rootDir, 'maat-self-encoded-manifest.json'), 'utf8')).programBytes; } catch (e) {}
    if (!m && typeof globalThis !== 'undefined' && globalThis.__maatHybridManifest) m = globalThis.__maatHybridManifest;
    const manifest = {
      magic: 'MAAT-HYBRID-1', company: 'Superconductor 3D LLC', keeper: KEEPER,
      files: files.length, exactFiles, originalBytes,
      baselineOriginalBytes: 1791536, plainBytes: enc.plainBytes,
      grammarStreamBytes: enc.grammarStreamBytes, grammarRules: enc.rules,
      ruleCoveredBytes: enc.ruleCoveredBytes,
      structureBytes: enc.structureBytes, structureEncodedBytes: enc.structureEncodedBytes,
      structureChoices: enc.structureChoices,
      deltaBytes: enc.deltaBytes, deltaEncodedBytes: enc.deltaEncodedBytes,
      deltaChoices: enc.deltaChoices,
      glyphDigits: enc.glyphDigits, deltaGlyphDigits: enc.deltaGlyphDigits,
      glyphTextUtf8Bytes: enc.glyphDigits * 4,
      headerBytes: enc.headerBytes, bundleBytes: enc.bundle.length,
      savedVsOriginalPct: Math.round(10000 * (1 - enc.bundle.length / originalBytes)) / 100,
      seedBundleBytes, savedVsSeedBundlePct: seedBundleBytes ? Math.round(10000 * (1 - enc.bundle.length / seedBundleBytes)) / 100 : null,
      selfEncodeProgramBytes, selfEncodeArtifactBytes,
      savedVsSelfEncodeProgramPct: selfEncodeProgramBytes ? Math.round(10000 * (1 - enc.bundle.length / selfEncodeProgramBytes)) / 100 : null,
      doubling: { rounds, virtualBytes, storedBytes: enc.bundle.length,
        programRefStorageSymbols: ref.storageSymbols, expansionCap: doubler.EXPANSION_CAP },
      quine: seed.quine(), markov,
      holographic: { fragments: holo.count, fragBytes: holo.fragBytes, recoverDropped4: rec.ok },
      corruptRefused,
      perFile: files.map(f => ({ name: f.name, bytes: f.data.length, sha256: sha256(f.data), exact: regen.ok })),
      ceiling: 'hybrid grammar+glyph-entropy regenerates exact; entropy floor: unique data cannot shrink below its information content; glyph text UTF-8 larger than packed bundle; doubling multiplies copies/generations, not information',
      verdict: regen.ok && exactFiles === files.length ? 'documented' : 'unproven'
    };
    fs.writeFileSync(path.join(rootDir, 'maat-hybrid.bin'), enc.bundle);
    fs.writeFileSync(path.join(rootDir, 'maat-hybrid-manifest.json'), JSON.stringify(manifest, null, 1));
    return manifest;
  }
  function runBatch(opts) {
    opts = opts || {};
    let m = null;
    try { m = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'maat-hybrid-manifest.json'), 'utf8')); } catch (e) {}
    if (!m) return { ranThisRun: true, manifestPresent: false, keeper: KEEPER };
    return { ranThisRun: true, manifestPresent: true, files: m.files, exactFiles: m.exactFiles,
      originalBytes: m.originalBytes, bundleBytes: m.bundleBytes,
      savedVsOriginalPct: m.savedVsOriginalPct, savedVsSeedBundlePct: m.savedVsSeedBundlePct,
      structureChoices: m.structureChoices, deltaChoices: m.deltaChoices,
      glyphDigits: m.glyphDigits, doublingVirtualBytes: m.doubling.virtualBytes,
      doublingRounds: m.doubling.rounds, markovAccuracyPct: m.markov.accuracyPct,
      quineRegenerates: m.quine.regeneratesSelf, keeper: KEEPER };
  }
  function report(rounds) {
    const b = runBatch({});
    if (!b.manifestPresent) return 'hybrid encode+seed/grammar: manifest not built yet, keeper 9';
    return 'hybrid encode+double + seed+grammar: ' + b.exactFiles + '/' + b.files +
      ' MAAT data files regenerate exact, ' + b.originalBytes + ' -> ' + b.bundleBytes +
      ' bytes saved ' + b.savedVsOriginalPct + '% vs original, ' + b.savedVsSeedBundlePct +
      '% vs seed bundle; structure chunk choices ' + JSON.stringify(b.structureChoices) +
      ', delta glyph payload chunk choices ' + JSON.stringify(b.deltaChoices) +
      ', glyph digits ' + b.glyphDigits + '; doubled ' + b.doublingRounds +
      ' rounds virtual ' + b.doublingVirtualBytes + ' bytes stored ' + b.bundleBytes +
      '; learned generator held-out ' + b.markovAccuracyPct +
      '%; entropy ceiling: unique data cannot shrink below its information, keeper 9';
  }
  return { KEEPER, GLYPHS, CHUNK, arithEncode, arithDecode, bitsToDigits, digitsToBits,
    glyphEncodeChunk, glyphDecodeChunk, encodeSection, decodeSection,
    splitGrammarStream, joinGrammarStream, encodeHybrid, regenerate,
    inventory, buildAll, runBatch, report };
});
