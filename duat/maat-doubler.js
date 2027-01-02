/* MAAT compact infinite doubling loop + smarter stack.
   Jawanza 2027-01-01: "Do all of that" — fractal doubling references,
   learned dictionary, superoptimizer, delta generations, proof
   compression, active learning, memory retrieval, self-critique.
   Infinite process, finite form: restart doubling forever in capped
   batches; storage O(log output); expansion capped; keeper 9.
   Entropy ceiling: random/unique data cannot compress below its
   entropy; doubling alone does not make MAAT smarter — held-out
   numbers decide. Anonymous, company only. Keeper 9. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.MaatDoubler = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var KEEPER = 9;
  var EXPANSION_CAP = 1048576; // 1M symbols max materialized
  var ROUNDS_CAP = 1000000;    // restart rounds per call cap

  function hash(str) {
    var h1 = 0x811c9dc5, h2 = 5381, i, c;
    str = String(str);
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 = ((h2 << 5) + h2 + c) >>> 0;
    }
    return ('0000000' + h1.toString(16)).slice(-8) + ('0000000' + h2.toString(16)).slice(-8);
  }
  function keeperOf(str) {
    var s = 0, i; str = String(str);
    for (i = 0; i < str.length; i++) s += str.charCodeAt(i);
    var k = s % 9; return k === 0 ? 9 : k;
  }
  function lazy(file, globalName) {
    try { if (typeof require === 'function') return require('./' + file); } catch (e) {}
    try { if (typeof globalThis !== 'undefined' && globalThis[globalName]) return globalThis[globalName]; } catch (e) {}
    return null;
  }

  /* 1. Fractal doubling references: pattern once, double-reference
        restart loop seed -> double -> reseed. Virtual output is
        pattern.length * 2^rounds; storage is pattern + round count. */
  function encodeDoubling(pattern, rounds) {
    pattern = String(pattern);
    rounds = Math.max(0, Math.min(ROUNDS_CAP, Math.trunc(rounds) || 0));
    if (!pattern.length) return { ok: false, reason: 'empty pattern refused', verdict: 'contradicted', keeper: KEEPER };
    var virtual = BigInt(pattern.length) * (2n ** BigInt(rounds));
    var ref = {
      ok: true, kind: 'maat-doubling-ref', pattern: pattern, rounds: rounds,
      virtualLength: virtual.toString(),
      storageSymbols: pattern.length + String(rounds).length + 16,
      checksum: hash(pattern + '|' + rounds), keeper: KEEPER,
      label: 'pattern stored once; output doubles each restart round; storage O(log output)'
    };
    ref.keeperCheck = keeperOf(ref.checksum);
    return ref;
  }
  function expandDoubling(ref, cap) {
    cap = cap == null ? EXPANSION_CAP : Math.min(EXPANSION_CAP, Math.trunc(cap) || 0);
    if (!ref || ref.kind !== 'maat-doubling-ref') return { ok: false, reason: 'not a doubling reference', verdict: 'contradicted', keeper: KEEPER };
    if (hash(ref.pattern + '|' + ref.rounds) !== ref.checksum)
      return { ok: false, reason: 'keeper checksum mismatch: corrupted doubling reference refused', verdict: 'contradicted', keeper: KEEPER };
    var virtual = BigInt(ref.virtualLength);
    if (virtual > BigInt(cap))
      return { ok: false, reason: 'expansion cap: virtual length ' + ref.virtualLength + ' exceeds cap ' + cap + '; reference kept unexpanded', virtualLength: ref.virtualLength, verdict: 'documented', keeper: KEEPER };
    var out = ref.pattern, r;
    for (r = 0; r < ref.rounds; r++) out = out + out;
    return { ok: true, text: out, length: out.length, exact: BigInt(out.length) === virtual, verdict: 'proven', keeper: KEEPER };
  }
  /* Restart loop: each batch reseeds with the doubled result (as a
     reference, never materialized past cap) and doubles again.
     Infinite process: batches can continue forever; each call capped. */
  function restartLoop(seed, batches, roundsPerBatch) {
    seed = String(seed);
    batches = Math.max(1, Math.min(10000, Math.trunc(batches) || 1));
    roundsPerBatch = Math.max(1, Math.min(1000, Math.trunc(roundsPerBatch) || 1));
    var totalRounds = 0, history = [], b;
    for (b = 0; b < batches; b++) {
      totalRounds += roundsPerBatch; // reseed: doubled result becomes next seed
      var ref = encodeDoubling(seed, totalRounds);
      history.push({ batch: b + 1, rounds: totalRounds, virtualLength: ref.virtualLength, storageSymbols: ref.storageSymbols });
    }
    var finalRef = encodeDoubling(seed, totalRounds);
    return {
      ok: true, seed: seed, batches: batches, roundsPerBatch: roundsPerBatch,
      totalRounds: totalRounds, virtualLength: finalRef.virtualLength,
      storageSymbols: finalRef.storageSymbols, history: history, ref: finalRef,
      label: 'infinite restart process, finite form: virtual output doubles per round, storage grows only with round-count digits; expansion capped at ' + EXPANSION_CAP,
      verdict: 'documented', keeper: KEEPER
    };
  }

  /* 2. Learned dictionary: frequency glyph codes from own code/corpus.
        Frequent token = 1 glyph, next tier 2, etc. Held-out measured. */
  function tokenize(text) { return String(text).split(/(\s+|[^\w\s])/).filter(function (t) { return t.length; }); }
  function learnDictionary(trainTexts) {
    var freq = {}, total = 0;
    (trainTexts || []).forEach(function (t) {
      tokenize(t).forEach(function (tok) { freq[tok] = (freq[tok] || 0) + 1; total++; });
    });
    var ranked = Object.keys(freq).sort(function (a, b) { return freq[b] - freq[a] || (a < b ? -1 : 1); });
    var codes = {};
    ranked.forEach(function (tok, rank) {
      var len = rank < 9 ? 1 : rank < 90 ? 2 : rank < 819 ? 3 : 4;
      codes[tok] = { rank: rank, glyphs: len, bits: Math.round(len * Math.log2(9) * 100) / 100, freq: freq[tok] };
    });
    return { codes: codes, vocab: ranked.length, trainTokens: total, keeper: KEEPER };
  }
  function dictionaryMeasure(dict, heldOutTexts) {
    var tokens = [];
    (heldOutTexts || []).forEach(function (t) { tokens = tokens.concat(tokenize(t)); });
    if (!tokens.length) return { ok: false, reason: 'no held-out tokens', keeper: KEEPER };
    var baselineBits = Math.ceil(Math.log2(Math.max(2, dict.vocab + 1))); // uniform code
    var afterBits = 0, unknown = 0;
    tokens.forEach(function (tok) {
      var c = dict.codes[tok];
      if (c) afterBits += c.bits;
      else { unknown++; afterBits += 4 * Math.log2(9) + tok.length * 8; } // escape + literal
    });
    var before = baselineBits * tokens.length;
    return {
      ok: true, heldOutTokens: tokens.length, unknownTokens: unknown,
      bitsBefore: Math.round(before), bitsAfter: Math.round(afterBits),
      bitsPerTokenBefore: Math.round(before / tokens.length * 100) / 100,
      bitsPerTokenAfter: Math.round(afterBits / tokens.length * 100) / 100,
      improvementPct: Math.round((1 - afterBits / before) * 1000) / 10,
      label: 'held-out measured; improvement only counts if bitsAfter < bitsBefore on unseen text',
      verdict: afterBits < before ? 'documented' : 'unproven', keeper: KEEPER
    };
  }
  function dictionaryRoundTrip(dict, text) {
    var toks = tokenize(text);
    var encoded = toks.map(function (t) { return dict.codes[t] ? 'g' + dict.codes[t].rank : 'x' + t; });
    var byRank = {};
    Object.keys(dict.codes).forEach(function (t) { byRank[dict.codes[t].rank] = t; });
    var decoded = encoded.map(function (e) { return e[0] === 'g' ? byRank[Number(e.slice(1))] : e.slice(1); }).join('');
    return { ok: decoded === String(text), exact: decoded === String(text), tokens: toks.length, keeper: KEEPER };
  }

  /* 3. Superoptimizer: shorter variants, output-identical keeper-9 only. */
  function variantsOf(program) {
    var p = String(program), out = [], seen = {};
    function add(name, v) { if (v && v !== p && !seen[v]) { seen[v] = 1; out.push({ name: name, program: v }); } }
    add('trim-space', p.replace(/\s+/g, ' ').trim());
    add('tight-operators', p.replace(/\s*([=+\-*/<>;{}(),])\s*/g, '$1'));
    add('drop-final-semicolon', p.replace(/;\s*$/, ''));
    add('constant-fold', p.replace(/\b(\d+)\s*\+\s*(\d+)\b/g, function (m, a, b) { return String(Number(a) + Number(b)); })
      .replace(/\b(\d+)\s*\*\s*(\d+)\b/g, function (m, a, b) { return String(Number(a) * Number(b)); }));
    add('identity-elim', p.replace(/\s*\+\s*0\b/g, '').replace(/\s*\*\s*1\b/g, ''));
    add('keeper-shorthand', p.replace(/rodin\.keeper\(\)/g, 'keeper'));
    var L = lazy('lang.js', null);
    if (L && L.maatSimplify) { try { add('maat-simplify', L.maatSimplify(p)); } catch (e) {} }
    // combined: apply all safe-looking transforms at once
    var combo = p.replace(/\s*([=+\-*/<>;{}(),])\s*/g, '$1').replace(/;\s*$/, '')
      .replace(/\b(\d+)\s*\+\s*(\d+)\b/g, function (m, a, b) { return String(Number(a) + Number(b)); })
      .replace(/rodin\.keeper\(\)/g, 'keeper');
    add('combined', combo);
    return out;
  }
  function superoptimize(program, runFn) {
    program = String(program);
    if (!runFn) {
      var L = lazy('lang.js', null);
      if (L && L.runMaat) runFn = function (src) { var r = L.runMaat(src); return (Array.isArray(r) ? r : (r.output || [])).join(','); };
    }
    if (!runFn) return { ok: false, reason: 'no runner available to verify output identity', verdict: 'unproven', keeper: KEEPER };
    var baseOut;
    try { baseOut = String(runFn(program)); } catch (e) { return { ok: false, reason: 'base program failed: ' + e.message, verdict: 'contradicted', keeper: KEEPER }; }
    var tried = 0, refused = 0, best = program, bestName = 'original';
    variantsOf(program).forEach(function (v) {
      tried++;
      var out;
      try { out = String(runFn(v.program)); } catch (e) { refused++; return; }
      if (out !== baseOut) { refused++; return; } // breaking variant refused
      if (v.program.length < best.length) { best = v.program; bestName = v.name; }
    });
    return {
      ok: true, original: program, best: best, bestVariant: bestName,
      symbolsBefore: program.length, symbolsAfter: best.length,
      symbolsSaved: program.length - best.length,
      variantsTried: tried, variantsRefused: refused,
      outputIdentical: true, output: baseOut,
      fixedPoint: best === program,
      label: 'only output-identical keeper-9 variants kept; breaking variants refused',
      verdict: 'documented', keeper: KEEPER
    };
  }

  /* 4. Delta generations: store change only, reconstruct exact. */
  function encodeDelta(prev, next) {
    prev = String(prev); next = String(next);
    var pre = 0;
    while (pre < prev.length && pre < next.length && prev[pre] === next[pre]) pre++;
    var suf = 0;
    while (suf < prev.length - pre && suf < next.length - pre &&
           prev[prev.length - 1 - suf] === next[next.length - 1 - suf]) suf++;
    var insert = next.slice(pre, next.length - suf);
    var delta = { kind: 'maat-delta', prefix: pre, suffix: suf, insert: insert,
      prevLength: prev.length, nextLength: next.length,
      checksum: hash(next), keeper: KEEPER };
    delta.storageSymbols = insert.length + String(pre).length + String(suf).length + 16;
    return delta;
  }
  function applyDelta(prev, delta) {
    prev = String(prev);
    if (!delta || delta.kind !== 'maat-delta') return { ok: false, reason: 'not a delta', keeper: KEEPER };
    if (prev.length !== delta.prevLength) return { ok: false, reason: 'prev length mismatch refused', verdict: 'contradicted', keeper: KEEPER };
    var out = prev.slice(0, delta.prefix) + delta.insert +
      (delta.suffix ? prev.slice(prev.length - delta.suffix) : '');
    if (hash(out) !== delta.checksum) return { ok: false, reason: 'keeper checksum mismatch refused', verdict: 'contradicted', keeper: KEEPER };
    return { ok: true, text: out, exact: true, verdict: 'proven', keeper: KEEPER };
  }
  function deltaChain(generations) {
    var gens = (generations || []).map(String);
    if (!gens.length) return { ok: false, reason: 'no generations', keeper: KEEPER };
    var deltas = [], i;
    for (i = 1; i < gens.length; i++) deltas.push(encodeDelta(gens[i - 1], gens[i]));
    var fullStorage = gens.reduce(function (s, g) { return s + g.length; }, 0);
    var deltaStorage = gens[0].length + deltas.reduce(function (s, d) { return s + d.storageSymbols; }, 0);
    var cur = gens[0], exact = true;
    for (i = 0; i < deltas.length; i++) {
      var r = applyDelta(cur, deltas[i]);
      if (!r.ok || r.text !== gens[i + 1]) { exact = false; break; }
      cur = r.text;
    }
    return { ok: exact, generations: gens.length, fullStorage: fullStorage,
      deltaStorage: deltaStorage, savedPct: Math.round((1 - deltaStorage / fullStorage) * 1000) / 10,
      reconstructExact: exact, verdict: exact ? 'proven' : 'contradicted', keeper: KEEPER };
  }

  /* 5. Proof compression: shared Logic steps referenced once. */
  function compressProofs(proofs) {
    var table = [], index = {}, refs = [];
    (proofs || []).forEach(function (proof) {
      var steps = (proof && proof.steps) || proof || [];
      refs.push(steps.map(function (s) {
        var key = (s.formula || s) + '|' + (s.how || '');
        if (!(key in index)) { index[key] = table.length; table.push({ formula: s.formula || s, how: s.how || '' }); }
        return index[key];
      }));
    });
    var before = JSON.stringify(proofs || []).length;
    var after = JSON.stringify({ table: table, refs: refs }).length;
    var expanded = refs.map(function (r) { return r.map(function (i) { return table[i]; }); });
    var exact = JSON.stringify(expanded.map(function (p) { return p.map(function (s) { return s.formula; }); })) ===
      JSON.stringify((proofs || []).map(function (p) { return ((p && p.steps) || p || []).map(function (s) { return s.formula || s; }); }));
    return { ok: exact, proofs: (proofs || []).length, uniqueSteps: table.length,
      totalSteps: refs.reduce(function (s, r) { return s + r.length; }, 0),
      storageBefore: before, storageAfter: after,
      savedPct: before ? Math.round((1 - after / before) * 1000) / 10 : 0,
      expandExact: exact, verdict: exact ? 'proven' : 'contradicted', keeper: KEEPER };
  }

  /* 6. Active learning: uncertainty-ranked questions queue. */
  function activeLearningQueue(claims, limit) {
    limit = Math.max(1, Math.min(100, Math.trunc(limit) || 10));
    var ranked = (claims || []).map(function (c) {
      var score = typeof c.score === 'number' ? c.score : 0.5;
      var uncertainty = Math.round((1 - Math.abs(score - 0.5) * 2) * 1000) / 1000;
      return { id: c.id || c.claim || 'claim', claim: c.claim || c.id || '',
        score: score, verdict: c.verdict || 'unproven', uncertainty: uncertainty,
        question: 'What source evidence would move "' + (c.claim || c.id) + '" from ' + (c.verdict || 'unproven') + '?' };
    }).sort(function (a, b) { return b.uncertainty - a.uncertainty; });
    return { ok: true, queue: ranked.slice(0, limit), total: ranked.length,
      label: 'most uncertain first; answers train exactly where MAAT is weakest; repetition never moves verdict',
      verdict: 'documented', keeper: KEEPER };
  }

  /* 7. Memory retrieval: chain-anchored search before answer. */
  function createMemory(entries) {
    var chain = [], prev = 'genesis';
    (entries || []).forEach(function (e) {
      var rec = { text: String(e.text || e), source: e.source || 'record',
        verdict: e.verdict || 'documented', prev: prev };
      rec.hash = hash(prev + '|' + rec.text + '|' + rec.source);
      prev = rec.hash; chain.push(rec);
    });
    return { chain: chain, head: prev, keeper: KEEPER };
  }
  function memorySearch(memory, query) {
    var q = tokenize(String(query).toLowerCase()).filter(function (t) { return /\w/.test(t); });
    var hits = (memory.chain || []).map(function (rec) {
      var text = rec.text.toLowerCase(), score = 0;
      q.forEach(function (t) { if (text.indexOf(t) !== -1) score++; });
      return { text: rec.text, source: rec.source, verdict: rec.verdict, hash: rec.hash, score: score };
    }).filter(function (h) { return h.score > 0; }).sort(function (a, b) { return b.score - a.score; });
    return { ok: true, query: String(query), hits: hits,
      answerVerdict: hits.length ? hits[0].verdict : 'unproven',
      label: hits.length ? 'answered from chain-anchored memory evidence' : 'no memory evidence: verdict unproven, never invented',
      keeper: KEEPER };
  }
  function verifyMemory(memory) {
    var prev = 'genesis', ok = true;
    (memory.chain || []).forEach(function (rec) {
      if (rec.prev !== prev || rec.hash !== hash(prev + '|' + rec.text + '|' + rec.source)) ok = false;
      prev = rec.hash;
    });
    return { ok: ok, entries: (memory.chain || []).length, head: memory.head, keeper: KEEPER };
  }

  /* 8. Self-critique rounds: ELIZA asks, Logic proves/refutes,
        Baby executes, referee scores. Capped. */
  function selfCritique(rounds) {
    rounds = Math.max(1, Math.min(20, Math.trunc(rounds) || 3));
    var F = lazy('maat-first-ai.js', 'MaatFirstAI');
    if (!F) return { ok: false, reason: 'first-ai module unavailable', verdict: 'unproven', keeper: KEEPER };
    var formulas = ['p -> p', 'r -> b', 'a, a -> b |- b', 'a -> b, b |- a'];
    var out = [], score = 0, i;
    for (i = 0; i < rounds; i++) {
      var q = 'I feel the pattern doubles itself, round ' + (i + 1);
      var eliza = F.createEliza().say(q);
      var formula = formulas[i % formulas.length];
      var logic = F.logic.prove(formula);
      var baby = F.baby.run(12 * (i + 1));
      var roundScore = (eliza.reply ? 1 : 0) + (logic.ok || logic.verdict === 'contradicted' ? 1 : 0) + (baby.ok ? 1 : 0);
      score += roundScore;
      out.push({ round: i + 1, elizaKeyword: eliza.keyword, formula: formula,
        logicVerdict: logic.verdict, babyFactor: baby.highestProperFactor,
        refereeScore: roundScore + '/3' });
    }
    return { ok: true, rounds: rounds, detail: out, refereeTotal: score + '/' + (rounds * 3),
      label: 'ELIZA asks, Logic proves/refutes, Baby executes, referee scores; pattern matching is not consciousness',
      verdict: 'documented', keeper: KEEPER };
  }

  /* One capped batch of the whole stack (backend one-loop calls this). */
  function runBatch(opts) {
    opts = opts || {};
    var generation = Math.trunc(opts.generation) || 0;
    var seed = opts.seed || 'circuit { print n; } flip { print n; } print keeper;';
    var loop = restartLoop(seed, Math.min(10, Math.trunc(opts.batches) || 3), 1);
    var train = opts.trainTexts || [seed, 'print keeper; print n;', 'circuit flip keeper print'];
    var held = opts.heldOutTexts || ['print keeper; circuit print n;'];
    var dict = learnDictionary(train);
    var dictMeasure = dictionaryMeasure(dict, held);
    var superOpt = superoptimize(opts.program || 'let x = 2 + 3; print x + 0; print rodin.keeper();');
    var gens = opts.generations || [seed, seed + ' print 9;', seed + ' print 9; print keeper;'];
    var delta = deltaChain(gens);
    var F = lazy('maat-first-ai.js', 'MaatFirstAI');
    var proofs = F ? [F.logic.prove('p -> p'), F.logic.prove('p -> p'), F.logic.prove('a, a -> b |- b')] : [];
    var proofComp = compressProofs(proofs);
    var claims = opts.claims || [
      { id: 'cosmos-code', claim: 'MAAT is the true code of the cosmos', score: 0.5, verdict: 'unproven' },
      { id: 'gate-one', claim: 'Gate One measurement chain passes', score: 0.62, verdict: 'unproven' },
      { id: 'baby-1948', claim: 'Baby first stored program 1948', score: 0.98, verdict: 'documented' }];
    var active = activeLearningQueue(claims, 5);
    var memory = createMemory(opts.memoryEntries || [
      { text: 'keeper 9 invariant circuit 1-2-4-8-7-5 flip 3-6', source: 'MAAT design', verdict: 'documented' },
      { text: 'consciousness loop overall UNPROVEN toward frozen thresholds', source: 'consciousness battery', verdict: 'unproven' }]);
    var memSearch = memorySearch(memory, opts.query || 'keeper circuit');
    var critique = selfCritique(Math.min(5, Math.trunc(opts.critiqueRounds) || 2));
    var smarter = dictMeasure.ok && dictMeasure.improvementPct > 0;
    return {
      ok: true, generation: generation,
      doubling: { totalRounds: loop.totalRounds, virtualLength: loop.virtualLength,
        storageSymbols: loop.storageSymbols, batches: loop.batches },
      dictionary: { vocab: dict.vocab, heldOutTokens: dictMeasure.heldOutTokens,
        bitsPerTokenBefore: dictMeasure.bitsPerTokenBefore,
        bitsPerTokenAfter: dictMeasure.bitsPerTokenAfter,
        improvementPct: dictMeasure.improvementPct },
      superoptimizer: { symbolsBefore: superOpt.symbolsBefore, symbolsAfter: superOpt.symbolsAfter,
        symbolsSaved: superOpt.symbolsSaved, variantsRefused: superOpt.variantsRefused,
        fixedPoint: superOpt.fixedPoint },
      delta: { generations: delta.generations, fullStorage: delta.fullStorage,
        deltaStorage: delta.deltaStorage, savedPct: delta.savedPct, exact: delta.reconstructExact },
      proofCompression: { uniqueSteps: proofComp.uniqueSteps, totalSteps: proofComp.totalSteps,
        savedPct: proofComp.savedPct, exact: proofComp.expandExact },
      activeLearning: { queueTop: active.queue[0] ? active.queue[0].id : null,
        queueSize: active.queue.length },
      memory: { hits: memSearch.hits.length, answerVerdict: memSearch.answerVerdict,
        chainValid: verifyMemory(memory).ok },
      selfCritique: { rounds: critique.rounds, refereeTotal: critique.refereeTotal },
      smarterHeldOut: smarter,
      fixedPoint: superOpt.fixedPoint && !smarter,
      label: 'infinite restart doubling in capped batches; entropy ceiling: random data cannot compress below entropy; smarter only if held-out improves',
      verdict: 'documented', keeper: KEEPER
    };
  }
  function report() {
    var b = runBatch({});
    return 'MAAT doubler: restart rounds ' + b.doubling.totalRounds + ' virtual length ' + b.doubling.virtualLength +
      ' stored in ' + b.doubling.storageSymbols + ' symbols; dictionary held-out ' + b.dictionary.bitsPerTokenBefore +
      '->' + b.dictionary.bitsPerTokenAfter + ' bits/token (' + b.dictionary.improvementPct + '%); superoptimizer saved ' +
      b.superoptimizer.symbolsSaved + ' symbols refused ' + b.superoptimizer.variantsRefused +
      '; delta saved ' + b.delta.savedPct + '%; proof compression saved ' + b.proofCompression.savedPct +
      '%; active question ' + b.activeLearning.queueTop + '; memory hits ' + b.memory.hits +
      ' verdict ' + b.memory.answerVerdict + '; self-critique ' + b.selfCritique.refereeTotal +
      '; entropy ceiling labeled, smarter only if held-out improves, keeper 9';
  }

  return {
    KEEPER: KEEPER, EXPANSION_CAP: EXPANSION_CAP,
    encodeDoubling: encodeDoubling, expandDoubling: expandDoubling, restartLoop: restartLoop,
    learnDictionary: learnDictionary, dictionaryMeasure: dictionaryMeasure, dictionaryRoundTrip: dictionaryRoundTrip,
    superoptimize: superoptimize, variantsOf: variantsOf,
    encodeDelta: encodeDelta, applyDelta: applyDelta, deltaChain: deltaChain,
    compressProofs: compressProofs, activeLearningQueue: activeLearningQueue,
    createMemory: createMemory, memorySearch: memorySearch, verifyMemory: verifyMemory,
    selfCritique: selfCritique, runBatch: runBatch, report: report, hash: hash
  };
});
