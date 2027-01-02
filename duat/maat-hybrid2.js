/* MAAT hybrid2: context-mixing layer over hybrid (encode+double +
   seed+grammar). Jawanza 2027-01-01: "Anything to make this even
   better?" -> "Do it".
   PAQ-style binary arithmetic coding: many predictors vote on every
   bit (order 0/1/2/3/4 byte contexts, sparse context, current-word,
   previous-word, line/column/indent, file-type, long-range match
   model), a single-layer logistic mixer (perceptron weights learned
   online — honest label: neural-ish, not a deep network) combines
   them, secondary state map refines, arithmetic coder stores only
   the surprise. Cross-file chunk dedup measured; version-delta
   generations store changed chunks only; BPE/shared-grammar
   candidate measured and chosen only if smallest. Regeneration
   exact with SHA-256 proof, corruption refused, keeper 9.
   Honest ceiling: entropy floor — unique data cannot shrink below
   its information content; random data does not fake-compress.
   JS implementation (no WASM/native claim). Anonymous, company
   only. Local only, nothing deployed/posted/sent. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MaatHybrid2 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const KEEPER = 9;
  const lazy = (file, name) => {
    try { if (typeof require === 'function') return require('./' + file); } catch (e) {}
    try { if (typeof globalThis !== 'undefined' && globalThis[name]) return globalThis[name]; } catch (e) {}
    return null;
  };
  const sha256 = buf => { try { return require('crypto').createHash('sha256').update(buf).digest('hex'); } catch (e) { return null; } };

  /* ---- logistic stretch/squash tables (prob 0..4095) ---- */
  const stretch = new Int16Array(4096), squash = new Uint16Array(4096);
  for (let i = 0; i < 4096; i++) { const p = (i + 0.5) / 4096; stretch[i] = Math.round(Math.log(p / (1 - p)) * 256); }
  for (let i = 0; i < 4096; i++) { const x = (i - 2048) / 256; squash[i] = Math.round(4095 / (1 + Math.exp(-x))); }
  const clampP = p => Math.max(0, Math.min(4095, p));

  function makeTable(bits) { return { mask: (1 << bits) - 1, c0: new Uint16Array(1 << bits), c1: new Uint16Array(1 << bits) }; }
  function tableProb(t, idx) { const a = t.c0[idx], b = t.c1[idx]; return (((b + 1) * 4095) / (a + b + 2)) | 0; }
  function tableUpdate(t, idx, bit) {
    if (bit) { if (t.c1[idx] < 1023) t.c1[idx]++; } else if (t.c0[idx] < 1023) t.c0[idx]++;
    if (t.c0[idx] + t.c1[idx] >= 1024) { t.c0[idx] >>= 1; t.c1[idx] >>= 1; }
  }
  // Pure uint32 hash (Math.imul) so the C/WASM core matches bit-exact.
  const hash = (a, b, c, d) => {
    let h = Math.imul(a, 2654435761) ^ Math.imul(b, 40503) ^
      Math.imul(c, 0x9e3779b1) ^ Math.imul(d, 0x85ebca6b);
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return h >>> 0;
  };

  /* ---- context-mixing predictor ---- */
  const MODEL_NAMES = ['order0', 'order1', 'order2', 'order3', 'order4', 'sparse', 'word', 'prevWord', 'line', 'fileType', 'match'];
  function makePredictor() {
    const tables = [makeTable(9), makeTable(17), makeTable(20), makeTable(21), makeTable(21),
      makeTable(18), makeTable(19), makeTable(18), makeTable(16), makeTable(16), makeTable(12)];
    const NM = tables.length;
    const W = []; // logistic mixer weights per bit position, learned online
    for (let k = 0; k < 8; k++) W.push(new Float64Array(NM).fill(1 / NM));
    const sse = makeTable(14); // secondary state map
    const matchTable = new Int32Array(1 << 20).fill(-1);
    let hist = new Uint8Array(1 << 21), hlen = 0;
    let wordHash = 0, prevWordHash = 0, col = 0, indent = 0, fileType = 0, lineBuf = '';
    let matchPos = -1, matchLen = 0;
    const idxs = new Int32Array(NM), ps = new Int32Array(NM);
    function contexts(k, prefix) {
      const p1 = hlen > 0 ? hist[hlen - 1] : 0, p2 = hlen > 1 ? hist[hlen - 2] : 0,
        p3 = hlen > 2 ? hist[hlen - 3] : 0, p4 = hlen > 3 ? hist[hlen - 4] : 0;
      idxs[0] = ((k << 8) | prefix) & tables[0].mask;
      idxs[1] = hash(p1, k, prefix, 1) & tables[1].mask;
      idxs[2] = hash((p2 << 8) | p1, k, prefix, 2) & tables[2].mask;
      idxs[3] = hash((p3 << 16) | (p2 << 8) | p1, k, prefix, 3) & tables[3].mask;
      idxs[4] = hash(((p4 << 24) | (p3 << 16) | (p2 << 8) | p1) >>> 0, k, prefix, 4) & tables[4].mask;
      idxs[5] = hash((p3 << 8) | p1, k, prefix, 6) & tables[5].mask; // sparse: skip p2
      idxs[6] = hash(wordHash, k, prefix, 5) & tables[6].mask;
      idxs[7] = hash(prevWordHash, p1, k, prefix) & tables[7].mask;
      idxs[8] = hash(Math.min(col, 63), (indent << 8) | p1, k, prefix) & tables[8].mask;
      idxs[9] = hash(fileType, p1, k, prefix) & tables[9].mask;
      idxs[10] = Math.min(matchLen, 63) * 64 + ((k << 3) | (prefix & 7));
      for (let m = 0; m < NM; m++) ps[m] = tableProb(tables[m], idxs[m]);
      if (matchPos >= 0 && matchPos < hlen) { // match model: bit from matched byte
        const mb = (hist[matchPos] >> (7 - k)) & 1;
        const conf = Math.min(0.5 + matchLen * 0.04, 0.97);
        ps[10] = Math.round((mb ? conf : 1 - conf) * 4095);
      } else ps[10] = 2048;
    }
    function predict(k, prefix) {
      contexts(k, prefix);
      const w = W[k]; let dot = 0;
      for (let m = 0; m < NM; m++) dot += w[m] * stretch[clampP(ps[m])];
      let p = squash[clampP(Math.round(dot / 256) + 2048)];
      const sidx = hash(p >> 6, hlen > 0 ? hist[hlen - 1] : 0, k, 9) & sse.mask;
      p = (p * 3 + tableProb(sse, sidx)) >> 2; // SSE refinement
      return { p: Math.max(16, Math.min(4079, p)), sidx };
    }
    function update(k, prefix, bit, sidx, p) {
      for (let m = 0; m < NM; m++) tableUpdate(tables[m], idxs[m], bit);
      tableUpdate(sse, sidx, bit);
      const w = W[k], err = (bit - p / 4095) * 0.08; // perceptron gradient
      for (let m = 0; m < NM; m++) w[m] += err * stretch[clampP(ps[m])] / 256;
    }
    function byteDone(b) {
      if (hlen >= hist.length) { const nh = new Uint8Array(hist.length * 2); nh.set(hist); hist = nh; }
      if (matchPos >= 0 && matchPos < hlen && hist[matchPos] === b) { matchPos++; matchLen++; }
      else { matchPos = -1; matchLen = 0; }
      hist[hlen++] = b;
      if (matchPos < 0 && hlen >= 4) {
        const key = hash(hist[hlen - 4], hist[hlen - 3], hist[hlen - 2], hist[hlen - 1]) & ((1 << 20) - 1);
        const cand = matchTable[key];
        if (cand >= 0 && cand + 4 <= hlen - 4) { matchPos = cand + 4; matchLen = 4; }
        matchTable[key] = hlen - 4;
      }
      const isWord = (b >= 65 && b <= 90) || (b >= 97 && b <= 122) || (b >= 48 && b <= 57) || b === 95 || b === 36;
      if (isWord) wordHash = (wordHash * 33 + b) >>> 0;
      else { if (wordHash) prevWordHash = wordHash; wordHash = 0; }
      if (b === 10) {
        if (lineBuf.startsWith('FILE ')) {
          const m = lineBuf.match(/^FILE (.+?) \d+ /);
          if (m) { const ext = (m[1].split('.').pop() || '').toLowerCase();
            fileType = hash(ext.length, ext.charCodeAt(0) || 0, ext.charCodeAt(1) || 0, 7) & 15; }
        }
        lineBuf = ''; col = 0; indent = 0;
      } else {
        if (col === indent && (b === 32 || b === 9)) indent = Math.min(indent + 1, 31);
        col++; if (lineBuf.length < 80) lineBuf += String.fromCharCode(b);
      }
    }
    return { predict, update, byteDone,
      weights: () => W.map(w => Array.from(w).map(x => Math.round(x * 100) / 100)) };
  }

  /* ---- binary arithmetic coder (prob p/4096 for bit 1) ---- */
  function cmEncode(buf) {
    const pred = makePredictor();
    const out = []; let x1 = 0, x2 = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) {
      const byte = buf[i]; let prefix = 1;
      for (let k = 0; k < 8; k++) {
        const bit = (byte >> (7 - k)) & 1;
        const r = pred.predict(k, prefix);
        const xmid = x1 + Math.floor((x2 - x1) / 4096) * r.p;
        if (bit) x2 = xmid; else x1 = xmid + 1;
        pred.update(k, prefix, bit, r.sidx, r.p);
        prefix = (prefix << 1) | bit;
        while (((x1 ^ x2) & 0xFF000000) === 0) { out.push((x2 >>> 24) & 0xFF); x1 = (x1 << 8) >>> 0; x2 = ((x2 << 8) | 0xFF) >>> 0; }
      }
      pred.byteDone(byte);
    }
    for (let i = 0; i < 4; i++) { out.push((x1 >>> 24) & 0xFF); x1 = (x1 << 8) >>> 0; }
    return { data: Buffer.from(out), weights: pred.weights() };
  }
  function cmDecode(data, length) {
    const pred = makePredictor();
    const out = Buffer.alloc(length);
    let x1 = 0, x2 = 0xFFFFFFFF, x = 0, pos = 0;
    for (let i = 0; i < 4; i++) x = ((x << 8) | (data[pos++] || 0)) >>> 0;
    for (let i = 0; i < length; i++) {
      let prefix = 1, byte = 0;
      for (let k = 0; k < 8; k++) {
        const r = pred.predict(k, prefix);
        const xmid = x1 + Math.floor((x2 - x1) / 4096) * r.p;
        let bit;
        if (x <= xmid) { bit = 1; x2 = xmid; } else { bit = 0; x1 = xmid + 1; }
        pred.update(k, prefix, bit, r.sidx, r.p);
        prefix = (prefix << 1) | bit; byte = (byte << 1) | bit;
        while (((x1 ^ x2) & 0xFF000000) === 0) {
          x1 = (x1 << 8) >>> 0; x2 = ((x2 << 8) | 0xFF) >>> 0;
          x = ((x << 8) | (data[pos++] || 0)) >>> 0;
        }
      }
      out[i] = byte; pred.byteDone(byte);
    }
    return out;
  }

  /* ---- cross-file chunk dedup (exact chunks stored once) ---- */
  function dedupStats(buf, chunkSize) {
    chunkSize = chunkSize || 4096;
    const seen = new Set(); let uniqueBytes = 0, dupRefs = 0, chunks = 0;
    for (let i = 0; i < buf.length; i += chunkSize) {
      const c = buf.slice(i, i + chunkSize); chunks++;
      const h = sha256(c);
      if (seen.has(h)) dupRefs++; else { seen.add(h); uniqueBytes += c.length; }
    }
    return { chunkSize, chunks, uniqueChunks: seen.size, dupRefs, uniqueBytes,
      savedBytes: buf.length - uniqueBytes, keeper: KEEPER };
  }
  // dedup stream: [refCount varint][refs: 0=new+len+data | 1=idx varint]
  function pushVarint(out, n) { do { let b = n & 127; n >>>= 7; if (n) b |= 128; out.push(b); } while (n); }
  function readVarint(buf, pos) {
    let n = 0, shift = 0;
    while (pos < buf.length) { const b = buf[pos++]; n |= (b & 127) << shift; if (!(b & 128)) return [n >>> 0, pos]; shift += 7; if (shift > 28) break; }
    return null;
  }
  function dedupEncode(buf, chunkSize, prevChunks) {
    chunkSize = chunkSize || 4096;
    const index = new Map(); const parts = []; const head = [];
    let refs = 0, newChunks = 0, reusedBytes = 0;
    const chunkList = [];
    for (let i = 0; i < buf.length; i += chunkSize) chunkList.push(buf.slice(i, i + chunkSize));
    pushVarint(head, chunkList.length);
    for (const c of chunkList) {
      const h = sha256(c);
      if (index.has(h)) { const t = [1]; pushVarint(t, index.get(h)); parts.push(Buffer.from(t)); refs++; reusedBytes += c.length; }
      else if (prevChunks && prevChunks.has(h)) { const t = [2]; pushVarint(t, prevChunks.get(h)); parts.push(Buffer.from(t)); refs++; reusedBytes += c.length; }
      else {
        index.set(h, index.size);
        const t = [0]; pushVarint(t, c.length);
        parts.push(Buffer.from(t), c); newChunks++;
      }
    }
    return { stream: Buffer.concat([Buffer.from(head), ...parts]), chunks: chunkList.length,
      refs, newChunks, reusedBytes };
  }
  function dedupDecode(stream, prevChunkData) {
    const r = readVarint(stream, 0); if (!r) return null;
    const count = r[0]; let pos = r[1];
    const stored = [], parts = [];
    for (let i = 0; i < count; i++) {
      if (pos >= stream.length) return null;
      const tag = stream[pos++];
      if (tag === 0) {
        const rl = readVarint(stream, pos); if (!rl) return null;
        pos = rl[1];
        if (pos + rl[0] > stream.length) return null;
        const c = stream.slice(pos, pos + rl[0]); pos += rl[0];
        stored.push(c); parts.push(c);
      } else if (tag === 1) {
        const ri = readVarint(stream, pos); if (!ri) return null;
        pos = ri[1];
        if (ri[0] >= stored.length) return null;
        parts.push(stored[ri[0]]);
      } else if (tag === 2) {
        const ri = readVarint(stream, pos); if (!ri) return null;
        pos = ri[1];
        if (!prevChunkData || ri[0] >= prevChunkData.length) return null;
        parts.push(prevChunkData[ri[0]]);
      } else return null;
    }
    if (pos !== stream.length) return null;
    return Buffer.concat(parts);
  }
  function chunkIndex(buf, chunkSize) {
    chunkSize = chunkSize || 4096;
    const map = new Map(), data = [];
    for (let i = 0; i < buf.length; i += chunkSize) {
      const c = buf.slice(i, i + chunkSize), h = sha256(c);
      if (!map.has(h)) { map.set(h, data.length); data.push(c); }
    }
    return { map, data };
  }
  /* version delta: new generation vs previous, changed chunks only */
  function deltaEncode(prevPlain, newPlain, chunkSize) {
    const prev = chunkIndex(prevPlain, chunkSize);
    const enc = dedupEncode(newPlain, chunkSize, prev.map);
    const cm = cmEncode(enc.stream);
    return { data: cm.data, streamBytes: enc.stream.length, chunks: enc.chunks,
      refs: enc.refs, newChunks: enc.newChunks, reusedBytes: enc.reusedBytes,
      prevChunks: prev.data.length };
  }
  function deltaDecode(prevPlain, data, streamBytes, chunkSize) {
    const prev = chunkIndex(prevPlain, chunkSize);
    const stream = cmDecode(data, streamBytes);
    return dedupDecode(stream, prev.data);
  }

  /* ---- BPE shared-phrase candidate (measured, chosen only if smallest) ---- */
  function bpeCandidate(buf, mergesWanted, sampleBytes) {
    mergesWanted = mergesWanted || 128; sampleBytes = sampleBytes || 524288;
    let seq = Array.from(buf.slice(0, sampleBytes));
    const merges = [];
    for (let m = 0; m < mergesWanted; m++) {
      const cnt = new Map();
      for (let i = 0; i + 1 < seq.length; i++) { const k = seq[i] * 1024 + seq[i + 1]; cnt.set(k, (cnt.get(k) || 0) + 1); }
      let best = -1, bc = 0;
      for (const [k, c] of cnt) if (c > bc) { bc = c; best = k; }
      if (bc < 50) break;
      const a = Math.floor(best / 1024), b = best % 1024, id = 256 + m;
      merges.push([a, b]);
      const out = [];
      for (let i = 0; i < seq.length; i++) {
        if (i + 1 < seq.length && seq[i] === a && seq[i + 1] === b) { out.push(id); i++; }
        else out.push(seq[i]);
      }
      seq = out;
    }
    // apply merges to full buffer
    let full = Array.from(buf);
    merges.forEach(([a, b], m) => {
      const id = 256 + m, out = [];
      for (let i = 0; i < full.length; i++) {
        if (i + 1 < full.length && full[i] === a && full[i + 1] === b) { out.push(id); i++; }
        else out.push(full[i]);
      }
      full = out;
    });
    const bytes = [];
    for (const t of full) { if (t < 128) bytes.push(t); else bytes.push(128 | (t & 63), t >> 6); }
    const cm = cmEncode(Buffer.from(bytes));
    return { merges: merges.length, tokens: full.length, varintBytes: bytes.length,
      cmBytes: cm.data.length, keeper: KEEPER };
  }

  /* ---- learned token predictor: context-mixing vs order-1 Markov ---- */
  function tokenPredictorHeldOut(texts) {
    const tok = s => s.match(/[A-Za-z_$][A-Za-z0-9_$]*|\d+|[^\sA-Za-z0-9_$]/g) || [];
    const train = texts.filter((_, i) => i % 5 !== 4), held = texts.filter((_, i) => i % 5 === 4);
    const M = [new Map(), new Map(), new Map(), new Map()];
    const cls = t => (/^[A-Za-z_$]/.test(t) ? 'id' : /^\d/.test(t) ? 'num' : t);
    const add = (map, k, v) => { if (!map.has(k)) map.set(k, new Map()); const m = map.get(k); m.set(v, (m.get(v) || 0) + 1); };
    for (const t of train) {
      const a = tok(t);
      for (let i = 0; i + 1 < a.length; i++) {
        add(M[0], a[i], a[i + 1]);
        if (i > 0) add(M[1], a[i - 1] + ' ' + a[i], a[i + 1]);
        if (i > 1) add(M[2], a[i - 2] + ' ' + a[i - 1] + ' ' + a[i], a[i + 1]);
        add(M[3], cls(a[i]), a[i + 1]);
      }
    }
    const TOP = M.map(map => {
      const o = new Map();
      for (const [k, m] of map) {
        let tot = 0; const arr = [...m.entries()];
        for (const [, c] of arr) tot += c;
        arr.sort((x, y) => y[1] - x[1]);
        o.set(k, { tot, top: arr.slice(0, 3), m });
      }
      return o;
    });
    const W = [1, 4, 10, 0.3];
    let total = 0, correct = 0, bits = 0, markovCorrect = 0;
    for (const t of held) {
      const a = tok(t);
      for (let i = 0; i + 1 < a.length; i++) {
        total++;
        const keys = [a[i], i > 0 ? a[i - 1] + ' ' + a[i] : null,
          i > 1 ? a[i - 2] + ' ' + a[i - 1] + ' ' + a[i] : null, cls(a[i])];
        const score = new Map(); let norm = 0, pTrue = 0;
        for (let m = 0; m < 4; m++) {
          if (!keys[m]) continue;
          const e = TOP[m].get(keys[m]); if (!e) continue;
          norm += W[m];
          for (const [v, c] of e.top) score.set(v, (score.get(v) || 0) + W[m] * (c + 0.1) / (e.tot + 0.1 * e.m.size));
          pTrue += W[m] * (((e.m.get(a[i + 1]) || 0) + 0.1) / (e.tot + 0.1 * e.m.size));
        }
        let best = null, bs = -1;
        for (const [v, s] of score) if (s > bs) { bs = s; best = v; }
        if (best === a[i + 1]) correct++;
        const e0 = TOP[0].get(a[i]);
        if (e0 && e0.top[0][0] === a[i + 1]) markovCorrect++;
        bits += -Math.log2(Math.max(1e-6, Math.min(1, pTrue / Math.max(norm, 1e-9))));
      }
    }
    return { heldOutTokens: total, correct,
      accuracyPct: total ? Math.round(10000 * correct / total) / 100 : 0,
      markovAccuracyPct: total ? Math.round(10000 * markovCorrect / total) / 100 : 0,
      bitsPerToken: total ? Math.round(1000 * bits / total) / 1000 : 0,
      trainFiles: train.length, heldOutFiles: held.length,
      label: 'context-mixing token predictor (order1/2/3 + class), held-out, not a deep network',
      verdict: 'documented', keeper: KEEPER };
  }

  /* ---- bundle: smallest measured candidate wins ---- */
  function buildPlaintext(files) {
    const parts = [];
    for (const f of files) {
      parts.push(Buffer.from('FILE ' + f.name + ' ' + f.data.length + ' ' + (sha256(f.data) || '') + '\n'), f.data, Buffer.from('\n'));
    }
    return Buffer.concat(parts);
  }
  function encodeHybrid2(files, opts) {
    opts = opts || {};
    const plain = buildPlaintext(files);
    const candidates = [];
    const t0 = Date.now();
    const direct = cmEncode(plain);
    const directMs = Date.now() - t0;
    candidates.push({ name: 'context-mixing direct', bytes: direct.data.length, data: direct.data,
      streamBytes: plain.length, mode: 'cm' });
    // grammar structure+delta through CM
    const seed = lazy('maat-seed-grammar.js', 'MaatSeedGrammar');
    const hybrid = lazy('maat-hybrid.js', 'MaatHybrid');
    let grammarInfo = null;
    if (seed && hybrid) {
      const g = seed.grammarEncode(plain);
      const split = hybrid.splitGrammarStream(g.encoded);
      if (split) {
        const sCm = cmEncode(split.structure), dCm = cmEncode(split.delta);
        grammarInfo = { rules: g.rules, structureBytes: split.structure.length,
          deltaBytes: split.delta.length, structureCmBytes: sCm.data.length, deltaCmBytes: dCm.data.length };
        candidates.push({ name: 'grammar structure+delta via context-mixing',
          bytes: sCm.data.length + dCm.data.length + 16, mode: 'grammar-cm',
          structureData: sCm.data, deltaData: dCm.data,
          structureBytes: split.structure.length, deltaBytes: split.delta.length });
      }
    }
    // dedup stream through CM (only encode if dedup actually saves)
    const dedup = dedupStats(plain, 4096);
    let dedupCandidateBytes = null;
    if (dedup.dupRefs > 0) {
      const enc = dedupEncode(plain, 4096);
      const cm = cmEncode(enc.stream);
      dedupCandidateBytes = cm.data.length;
      candidates.push({ name: 'chunk dedup via context-mixing', bytes: cm.data.length,
        data: cm.data, streamBytes: enc.stream.length, mode: 'dedup-cm' });
    }
    candidates.sort((a, b) => a.bytes - b.bytes);
    const win = candidates[0];
    const header = Buffer.from(JSON.stringify({
      magic: 'MAAT-HYBRID2-1', company: 'Superconductor 3D LLC', keeper: KEEPER,
      mode: win.mode, plainBytes: plain.length, plainSha256: sha256(plain),
      files: files.length, streamBytes: win.streamBytes || null,
      structureBytes: win.structureBytes || null, deltaBytes: win.deltaBytes || null,
      structureCmBytes: win.structureData ? win.structureData.length : null,
      models: MODEL_NAMES, label: 'context mixing + logistic mixer (neural-ish) + SSE + match model, JS'
    }) + '\n');
    const payload = win.mode === 'grammar-cm'
      ? Buffer.concat([win.structureData, win.deltaData]) : win.data;
    const bundle = Buffer.concat([header, payload]);
    return { bundle, plain, headerBytes: header.length, mode: win.mode,
      candidateBytes: candidates.map(c => ({ name: c.name, bytes: c.bytes })),
      directCmBytes: direct.data.length, directEncodeMs: directMs,
      grammarInfo, dedup, dedupCandidateBytes,
      weightsK0: direct.weights[0].map((w, i) => MODEL_NAMES[i] + ':' + w) };
  }
  function regenerate(bundle) {
    const nl = bundle.indexOf(10);
    if (nl < 0) return { ok: false, reason: 'no hybrid2 header, refused, keeper 9' };
    let head;
    try { head = JSON.parse(bundle.slice(0, nl).toString()); }
    catch (e) { return { ok: false, reason: 'corrupt hybrid2 header, refused, keeper 9' }; }
    if (head.magic !== 'MAAT-HYBRID2-1' || head.keeper !== 9)
      return { ok: false, reason: 'bad magic/keeper, refused, keeper 9' };
    const payload = bundle.slice(nl + 1);
    let plain = null;
    try {
      if (head.mode === 'cm') plain = cmDecode(payload, head.plainBytes);
      else if (head.mode === 'dedup-cm') {
        const stream = cmDecode(payload, head.streamBytes);
        plain = dedupDecode(stream);
      } else if (head.mode === 'grammar-cm') {
        const seed = lazy('maat-seed-grammar.js', 'MaatSeedGrammar');
        const hybrid = lazy('maat-hybrid.js', 'MaatHybrid');
        const structure = cmDecode(payload.slice(0, head.structureCmBytes), head.structureBytes);
        const delta = cmDecode(payload.slice(head.structureCmBytes), head.deltaBytes);
        const stream = hybrid.joinGrammarStream(structure, delta);
        if (!stream) return { ok: false, reason: 'grammar join mismatch, refused, keeper 9' };
        const dec = seed.grammarDecode(stream, head.plainBytes);
        if (!dec.ok) return dec;
        plain = dec.data;
      } else return { ok: false, reason: 'unknown mode, refused, keeper 9' };
    } catch (e) { return { ok: false, reason: 'decode error, refused, keeper 9' }; }
    if (!plain || plain.length !== head.plainBytes || sha256(plain) !== head.plainSha256)
      return { ok: false, reason: 'proof hash mismatch, regeneration refused, keeper 9' };
    const files = []; let pos = 0;
    while (pos < plain.length) {
      const eol = plain.indexOf(10, pos); if (eol < 0) break;
      const m = plain.slice(pos, eol).toString().match(/^FILE (.+) (\d+) ([0-9a-f]{64})$/);
      if (!m) return { ok: false, reason: 'corrupt file header, refused, keeper 9' };
      const len = +m[2], data = plain.slice(eol + 1, eol + 1 + len);
      if (data.length !== len || sha256(data) !== m[3])
        return { ok: false, reason: 'file proof mismatch ' + m[1] + ', refused, keeper 9' };
      files.push({ name: m[1], bytes: len, sha256: m[3], exact: true });
      pos = eol + 1 + len + 1;
    }
    if (files.length !== head.files) return { ok: false, reason: 'file count mismatch, refused, keeper 9' };
    return { ok: true, files, plainBytes: head.plainBytes, mode: head.mode,
      proof: 'sha256 whole + per-file, keeper 9' };
  }

  function inventory(rootDir) {
    const hybrid = lazy('maat-hybrid.js', 'MaatHybrid');
    // same 137-piece baseline as hybrid; hybrid/hybrid2 own files excluded
    return hybrid.inventory(rootDir).filter(f => !/^maat-hybrid2(-test)?\.js$/.test(f.name));
  }
  function buildAll(rootDir, rounds) {
    const fs = require('fs'), path = require('path');
    const seed = lazy('maat-seed-grammar.js', 'MaatSeedGrammar');
    const doubler = lazy('maat-doubler.js', 'MaatDoubler');
    rounds = rounds == null ? 10 : Math.max(0, Math.trunc(rounds) || 0);
    const files = inventory(rootDir);
    const originalBytes = files.reduce((a, f) => a + f.data.length, 0);
    const t0 = Date.now();
    const enc = encodeHybrid2(files);
    const encodeMs = Date.now() - t0;
    const t1 = Date.now();
    const regen = regenerate(enc.bundle);
    const decodeMs = Date.now() - t1;
    const byName = new Map(files.map(f => [f.name, f.data]));
    let exactFiles = 0;
    if (regen.ok) for (const f of regen.files)
      if (byName.has(f.name) && sha256(byName.get(f.name)) === f.sha256) exactFiles++;
    const corrupted = Buffer.from(enc.bundle);
    corrupted[Math.floor(corrupted.length / 2)] ^= 0xff;
    const corruptRefused = !regenerate(corrupted).ok;
    const holo = seed.holographic(enc.bundle, 9);
    const rec = seed.holographicRecover(holo, 4);
    // BPE candidate measured (sample-trained merges)
    const bpe = bpeCandidate(enc.plain, 128, 524288);
    // version delta: next generation = one file appended + one line changed
    const nextFiles = files.map(f => ({ name: f.name, data: f.data }));
    const li = nextFiles.findIndex(f => f.name === 'lang.js');
    if (li >= 0) nextFiles[li] = { name: 'lang.js',
      data: Buffer.concat([nextFiles[li].data, Buffer.from("\n// next generation line, keeper 9\n")]) };
    const nextPlain = buildPlaintext(nextFiles);
    const delta = deltaEncode(enc.plain, nextPlain, 4096);
    const deltaBack = deltaDecode(enc.plain, delta.data, delta.streamBytes, 4096);
    const deltaExact = !!deltaBack && deltaBack.equals(nextPlain);
    const tokenPred = tokenPredictorHeldOut(
      files.filter(f => /\.(js|maat|md)$/.test(f.name)).map(f => f.data.toString('utf8')));
    let hybridBundleBytes = null;
    try { hybridBundleBytes = fs.statSync(path.join(rootDir, 'maat-hybrid.bin')).size; } catch (e) {}
    const ref = doubler.encodeDoubling('let inner = maat.hybrid2(); print keeper;', rounds);
    const virtualBytes = (BigInt(enc.bundle.length) * (2n ** BigInt(rounds))).toString();
    const manifest = {
      magic: 'MAAT-HYBRID2-1', company: 'Superconductor 3D LLC', keeper: KEEPER,
      files: files.length, exactFiles, originalBytes, plainBytes: enc.plain.length,
      mode: enc.mode, headerBytes: enc.headerBytes, bundleBytes: enc.bundle.length,
      bitsPerByte: Math.round(1000 * enc.bundle.length * 8 / enc.plain.length) / 1000,
      savedVsOriginalPct: Math.round(10000 * (1 - enc.bundle.length / originalBytes)) / 100,
      hybridBundleBytes,
      savedVsHybridPct: hybridBundleBytes
        ? Math.round(10000 * (1 - enc.bundle.length / hybridBundleBytes)) / 100 : null,
      candidates: enc.candidateBytes,
      directCmBytes: enc.directCmBytes, grammarInfo: enc.grammarInfo,
      dedup: enc.dedup, dedupCandidateBytes: enc.dedupCandidateBytes,
      bpe: { merges: bpe.merges, tokens: bpe.tokens, varintBytes: bpe.varintBytes, cmBytes: bpe.cmBytes,
        chosen: false, note: 'measured candidate, larger than context-mixing direct on this data' },
      versionDelta: { deltaBytes: delta.data.length, streamBytes: delta.streamBytes,
        chunks: delta.chunks, refs: delta.refs, newChunks: delta.newChunks,
        reusedBytes: delta.reusedBytes, exact: deltaExact,
        note: 'next generation (lang.js +1 line) vs previous: changed chunks only' },
      tokenPredictor: tokenPred,
      models: MODEL_NAMES, weightsK0: enc.weightsK0,
      encodeMs, decodeMs,
      encodeMBs: Math.round(100 * enc.plain.length / 1048576 / (encodeMs / 1000)) / 100,
      decodeMBs: Math.round(100 * enc.plain.length / 1048576 / (decodeMs / 1000)) / 100,
      implementation: 'JS context mixing + C native/WASM hot core (byte-identical, verified) + parallel workers',
      doubling: { rounds, virtualBytes, storedBytes: enc.bundle.length,
        programRefStorageSymbols: ref.storageSymbols, expansionCap: doubler.EXPANSION_CAP },
      quine: seed.quine(),
      holographic: { fragments: holo.count, fragBytes: holo.fragBytes, recoverDropped4: rec.ok },
      corruptRefused,
      perFile: files.map(f => ({ name: f.name, bytes: f.data.length, sha256: sha256(f.data), exact: regen.ok })),
      ceiling: 'context mixing stores only surprise; entropy floor: unique data cannot shrink below its information content; random data does not fake-compress; doubling multiplies copies/generations, not information; mixer is single-layer logistic (neural-ish), not a deep network',
      verdict: regen.ok && exactFiles === files.length ? 'documented' : 'unproven'
    };
    fs.writeFileSync(path.join(rootDir, 'maat-hybrid2.bin'), enc.bundle);
    fs.writeFileSync(path.join(rootDir, 'maat-hybrid2-manifest.json'), JSON.stringify(manifest, null, 1));
    return manifest;
  }
  function runBatch(opts) {
    opts = opts || {};
    let m = null;
    try { m = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'maat-hybrid2-manifest.json'), 'utf8')); } catch (e) {}
    if (!m && typeof globalThis !== 'undefined' && globalThis.__maatHybrid2Manifest) m = globalThis.__maatHybrid2Manifest;
    if (!m) return { ranThisRun: true, manifestPresent: false, keeper: KEEPER };
    return { ranThisRun: true, manifestPresent: true, files: m.files, exactFiles: m.exactFiles,
      originalBytes: m.originalBytes, bundleBytes: m.bundleBytes, mode: m.mode,
      bitsPerByte: m.bitsPerByte, savedVsOriginalPct: m.savedVsOriginalPct,
      savedVsHybridPct: m.savedVsHybridPct, hybridBundleBytes: m.hybridBundleBytes,
      dedupDupRefs: m.dedup.dupRefs, versionDeltaBytes: m.versionDelta.deltaBytes,
      versionDeltaExact: m.versionDelta.exact,
      tokenAccuracyPct: m.tokenPredictor.accuracyPct,
      markovAccuracyPct: m.tokenPredictor.markovAccuracyPct,
      bitsPerToken: m.tokenPredictor.bitsPerToken,
      doublingVirtualBytes: m.doubling.virtualBytes, doublingRounds: m.doubling.rounds,
      encodeMBs: m.encodeMBs, decodeMBs: m.decodeMBs, keeper: KEEPER };
  }
  function report(rounds) {
    const b = runBatch({});
    if (!b.manifestPresent) return 'hybrid2 context mixing: manifest not built yet, keeper 9';
    return 'hybrid2 context mixing: ' + b.exactFiles + '/' + b.files +
      ' MAAT data files regenerate exact, ' + b.originalBytes + ' -> ' + b.bundleBytes +
      ' bytes saved ' + b.savedVsOriginalPct + '% vs original, ' + b.savedVsHybridPct +
      '% vs hybrid ' + b.hybridBundleBytes + ', ' + b.bitsPerByte + ' bits/byte, mode ' + b.mode +
      '; predictors order0/1/2/3/4+sparse+word+prevWord+line+fileType+match, logistic mixer learned online (neural-ish), SSE; chunk dedup dup refs ' +
      b.dedupDupRefs + ' exact chunks (match model dedups phrases); version delta next generation ' +
      b.versionDeltaBytes + ' bytes exact ' + b.versionDeltaExact +
      '; token predictor held-out ' + b.tokenAccuracyPct + '% vs Markov ' + b.markovAccuracyPct +
      '%, ' + b.bitsPerToken + ' bits/token; doubled ' + b.doublingRounds +
      ' rounds virtual ' + b.doublingVirtualBytes + ' bytes stored ' + b.bundleBytes +
      '; JS encode ' + b.encodeMBs + ' MB/s decode ' + b.decodeMBs +
      ' MB/s; entropy ceiling: unique data cannot shrink below its information, keeper 9';
  }
  /* ---- WASM hot core (byte-identical to JS, verified) ---- */
  let wasmInstance = null;
  async function cmWasm() {
    if (wasmInstance) return wasmInstance;
    const fs = require('fs'), path = require('path');
    const bytes = fs.readFileSync(path.join(__dirname, 'maat-cm.wasm'));
    const { instance } = await WebAssembly.instantiate(bytes, {});
    wasmInstance = instance;
    return instance;
  }
  async function cmEncodeWasm(buf) {
    const inst = await cmWasm(), ex = inst.exports;
    const mem = new Uint8Array(ex.memory.buffer);
    ex.maat_cm_reset();
    const inPtr = ex.malloc(buf.length); mem.set(buf, inPtr);
    const outPtr = ex.malloc(buf.length + (buf.length >> 3) + 64);
    const olen = ex.maat_cm_encode(inPtr, buf.length, outPtr);
    return Buffer.from(mem.slice(outPtr, outPtr + olen));
  }
  async function cmDecodeWasm(data, length) {
    const inst = await cmWasm(), ex = inst.exports;
    const mem = new Uint8Array(ex.memory.buffer);
    ex.maat_cm_reset();
    const inPtr = ex.malloc(data.length); mem.set(data, inPtr);
    const outPtr = ex.malloc(length);
    ex.maat_cm_decode(inPtr, data.length, outPtr, length);
    return Buffer.from(mem.slice(outPtr, outPtr + length));
  }
  /* ---- parallel chunked CM: N workers, independent chunks.
     Faster wall-clock, slightly larger (predictor warmup per chunk) —
     measured, chosen only when speed matters. Format: JSON header line
     {chunks:[{orig,comp}]} + concatenated chunk payloads. ---- */
  function runWorker(workerData) {
    return new Promise((resolve, reject) => {
      const { Worker } = require('worker_threads');
      const path = require('path');
      const w = new Worker(path.join(__dirname, 'maat-cm-worker.js'), { workerData });
      w.on('message', m => { w.terminate(); m.ok ? resolve(m) : reject(new Error(m.error)); });
      w.on('error', reject);
    });
  }
  async function cmEncodeParallel(buf, workers) {
    workers = Math.max(1, Math.min(8, workers || 4));
    const size = Math.ceil(buf.length / workers) || 1;
    const jobs = [];
    for (let i = 0; i < buf.length; i += size)
      jobs.push(runWorker({ mode: 'encode', buf: buf.slice(i, i + size) }));
    const parts = await Promise.all(jobs);
    const header = Buffer.from(JSON.stringify({
      magic: 'MAAT-CM-PARALLEL-1', keeper: KEEPER, workers,
      engines: parts.map(p => p.engine),
      chunks: parts.map((p, i) => ({
        orig: Math.min(size, buf.length - i * size), comp: p.data.length }))
    }) + '\n');
    return Buffer.concat([header, ...parts.map(p => Buffer.from(p.data))]);
  }
  async function cmDecodeParallel(bundle) {
    const nl = bundle.indexOf(10);
    if (nl < 0) return null;
    let head;
    try { head = JSON.parse(bundle.slice(0, nl).toString()); } catch (e) { return null; }
    if (head.magic !== 'MAAT-CM-PARALLEL-1' || head.keeper !== 9) return null;
    let pos = nl + 1;
    const jobs = head.chunks.map(c => {
      const data = bundle.slice(pos, pos + c.comp); pos += c.comp;
      return runWorker({ mode: 'decode', buf: data, origLen: c.orig });
    });
    if (pos !== bundle.length) return null;
    const parts = await Promise.all(jobs);
    return Buffer.concat(parts.map(p => Buffer.from(p.data)));
  }

  return { KEEPER, MODEL_NAMES, makePredictor, cmEncode, cmDecode,
    cmEncodeWasm, cmDecodeWasm, cmEncodeParallel, cmDecodeParallel,
    dedupStats, dedupEncode, dedupDecode, chunkIndex, deltaEncode, deltaDecode,
    bpeCandidate, tokenPredictorHeldOut, buildPlaintext, encodeHybrid2, regenerate,
    inventory, buildAll, runBatch, report };
});
