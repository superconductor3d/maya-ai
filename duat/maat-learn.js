/* MaatLearn — MAAT learning + training loop.
   Jawanza Charles, Superconductor 3D LLC. One code: MAAT. Keeper 9.

   What this is, plainly: statistical pattern learning over MAAT's own
   records — program runs, kernel/mode/sector sequences, measurements and
   truth verdicts. It is NOT consciousness, NOT AGI, and it proves nothing
   about the physical core (Gate One first). It learns three things:

   1. Pattern dictionary weights. Repeated substrings / token n-grams from
      runs, weighted by outcome, measurement and verdict (proven counts
      more than unproven; contradicted counts against). The most frequent
      useful patterns are assigned the SHORTEST glyph codes (prefix-free
      nonary codes: top 6 patterns 1 glyph, next 9 patterns 2 glyphs, next
      81 patterns 3 glyphs, literal bytes escape at 4 glyphs/byte), so
      encode() compresses text MAAT has seen often and decode() restores it
      byte-exact. Glyph form is kept throughout; the header carries the
      codex bootstrap, keeper 9, lengths, checksum and a dictionary
      fingerprint — decoding with a different dictionary is refused, never
      guessed. The dictionary itself lives in the learned state
      (export/import, localStorage / Rodin drive key "maat-learn.json"),
      so symbol savings are reported both payload-only and net of the
      one-time codebook cost. No inflated density claims.

   2. Simplification choice scoring. Which simplification (circuit
      shorthand, dictionary extraction, pipeline compile, packed form, ...)
      has actually paid off, scored from learned weights + success rate,
      so the loop can rank candidate choices instead of guessing.

   3. Next-kernel / next-mode prediction. An order-2 Markov model with
      order-1 and unigram backoff over circuit/sector/kernel/mode token
      sequences (1-2-4-8-7-5, flip 3-6, keeper 9 included as tokens).
      evaluate() does a real held-out split: a fresh learner trains on the
      train split only and is scored on records it never saw, against an
      untrained baseline (circuit successor for sectors, keeper otherwise)
      and a majority-token baseline. Accuracy, density gain and symbols
      saved are measured numbers from that split, reported as measured.

   Large-corpus path: generateCorpus({records:3000}) builds a labeled
   synthetic corpus (thousands of events from MAAT program shapes +
   measurement-like sequences) so held-out metrics rest on a real sample
   size; corpusStats() reports records/events. Synthetic stands in for
   live run records until the coordinator feeds those.

   Simple surface (coordinator wires these into lang.js builtins):
     print maat.learn("circuit { print n; } flip { print n; } print keeper;");
     print maat.train();            // trains on the built-in sample set
     print maat.predict("photon.scan photon.denoise");
   Full handler table: MaatLearn.BUILTINS / BUILTIN_SIGNATURES below.

   UMD, like the other duat modules. Browser global: MaatLearn. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatLearn = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEEPER = 9;
  var CIRCUIT = [1, 2, 4, 8, 7, 5];
  var GLYPHS = ['\u{133FA}', '\u{133FB}', '\u{133FC}', '\u{133FD}', '\u{133FE}',
                '\u{133FF}', '\u{13400}', '\u{13401}', '\u{13402}'];
  var VERDICTS = ['proven', 'documented', 'probable', 'unproven', 'contradicted', 'unfalsifiable'];
  // How much a record's patterns count, by its MAAT truth verdict.
  var VERDICT_WEIGHT = { proven: 1.5, documented: 1.25, probable: 1, unproven: 0.5,
                         contradicted: -1, unfalsifiable: 0 };
  var STORAGE_KEY = 'maat-learn.json';
  var FORMAT = 'maat-learn/1';
  var MODEL_LABEL = 'statistical pattern learning (weighted dictionary + Markov prediction); ' +
    'not consciousness, not AGI';
  var MAX_PATTERNS = 6000;      // stored candidate patterns (pruned by weight)
  var MAX_DICTIONARY = 48;      // of 96 available codes (6x1-glyph + 9x2 + 81x3); cap keeps codebook cost honest
  var MIN_PATTERN_CHARS = 4;
  var MAX_PATTERN_CHARS = 72;

  // ---------- small helpers ----------
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  // Repo code contains tokens/patterns like "constructor"/"toString":
  // plain {} lookups would hit inherited Object members and crash or
  // corrupt counts, so every learned-table lookup checks own-ness.
  function own(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
  function round(v, places) {
    var m = Math.pow(10, places == null ? 4 : places);
    return Math.round(v * m) / m;
  }
  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(String(str)));
    var s = unescape(encodeURIComponent(String(str))), out = [];
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }
  function utf8Text(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(new Uint8Array(bytes));
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(bin));
  }
  function fnv(bytes) { // same family as lang.js maatChecksumWide
    var h = 2166136261;
    for (var i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 16777619); }
    return (h >>> 0) % 6561; // 4 nonary digits
  }
  function digitsOf(n, width) {
    var d = [];
    for (var i = 0; i < width; i++) { d.unshift(n % 9); n = Math.floor(n / 9); }
    return d;
  }
  function glyphsOf(digits) { return digits.map(function (d) { return GLYPHS[d]; }).join(''); }
  function bars() {
    var bar = function (n) { return new Array(n + 1).join('|'); };
    return 'circuit ' + CIRCUIT.map(bar).join(' ') + '  flip ' + [3, 6].map(bar).join(' ') +
      '  keeper ' + bar(9);
  }
  // Deterministic RNG for reproducible held-out splits.
  function seededRandom(seed) {
    var s = (seed == null ? 9 : seed) >>> 0 || 9;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // ---------- record normalization ----------
  // A record may be: a program string; an array of kernel/mode/sector tokens;
  // or an object { program|code|source|text, sequence|tokens|kernels|modes|
  // sectors, verdict, outcome|success, feedback, choice|simplification,
  // measurement|symbolsSaved|densityGain, label|type }.
  function sequenceOf(record) {
    if (Array.isArray(record)) return record.map(String);
    if (record && typeof record === 'object') {
      var seq = record.sequence || record.tokens || record.kernels || record.modes || record.sectors;
      if (Array.isArray(seq)) return seq.map(String);
      var prog = record.program || record.code || record.source || record.text;
      if (typeof prog === 'string') return tokensOfProgram(prog);
      return [];
    }
    if (typeof record === 'string') {
      // A bare token list ("photon.scan photon.denoise") vs program text:
      // program text carries punctuation/braces; a token list does not.
      if (/[{}();=]/.test(record)) return tokensOfProgram(record);
      return record.split(/[\s,]+/).filter(Boolean);
    }
    return [];
  }
  function textOf(record) {
    if (typeof record === 'string') return record;
    if (Array.isArray(record)) return record.map(String).join(' ');
    if (record && typeof record === 'object') {
      var prog = record.program || record.code || record.source || record.text;
      if (typeof prog === 'string') return prog;
      var seq = sequenceOf(record);
      if (seq.length) return seq.join(' ');
    }
    return '';
  }
  // Kernel/mode tokens of a MAAT program, in run order: dotted calls
  // (photon.scan, rodin.gpu) plus the vortex/time keywords. Syntax words
  // (print, let, fn, if, ...) are dropped so prediction is next-kernel /
  // next-mode, not next-syntax-token.
  var MODE_KEYWORDS = { circuit: 1, flip: 1, keeper: 1, loop: 1, mark: 1,
                        rewind: 1, timeline: 1, window: 1, sequence: 1, vortex: 1 };
  function tokensOfProgram(src) {
    var out = [], re = /[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*/g, m;
    while ((m = re.exec(String(src)))) {
      if (m[0].indexOf('.') >= 0 || MODE_KEYWORDS[m[0]]) out.push(m[0]);
    }
    return out;
  }
  // Exact substrings worth a dictionary code: token n-grams (with their
  // original spacing) plus whole statements. Returned with occurrence count.
  function patternCandidates(text) {
    var toks = [], re = /\s+|"(?:\\.|[^"\\])*"|[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*|\d+(?:\.\d+)?|./gsu, m;
    while ((m = re.exec(text))) toks.push({ s: m[0], at: m.index });
    var counts = {};
    function add(p) {
      if (p.length < MIN_PATTERN_CHARS || p.length > MAX_PATTERN_CHARS) return;
      if (!/\S/.test(p)) return;
      // Dictionary patterns start at a word/number boundary: clean, stable
      // codes instead of punctuation fragments like "); print".
      if (!/^[A-Za-z0-9_]/.test(p)) return;
      counts[p] = (counts[p] || 0) + 1;
    }
    for (var i = 0; i < toks.length; i++) {
      if (/^\s+$/.test(toks[i].s)) continue;
      // Single frequent long tokens (kernel names) earn codes too.
      if (toks[i].s.length >= 6) add(toks[i].s);
      for (var n = 2; n <= 10 && i + n <= toks.length; n++) {
        var end = toks[i + n - 1].at + toks[i + n - 1].s.length;
        var p = text.slice(toks[i].at, end).replace(/\s+$/, '');
        if (p.length > MAX_PATTERN_CHARS) break;
        add(p);
      }
    }
    text.split(/(?<=[;\n])/).forEach(function (stmt) { add(stmt.trim()); });
    return counts;
  }
  function outcomeOf(record) {
    if (!record || typeof record !== 'object') return null;
    if (typeof record.success === 'boolean') return record.success;
    if (typeof record.outcome === 'boolean') return record.outcome;
    if (typeof record.outcome === 'string') {
      if (/^(success|ok|pass|passed|true|good)$/i.test(record.outcome)) return true;
      if (/^(failure|fail|failed|false|bad|error)$/i.test(record.outcome)) return false;
    }
    return null;
  }
  function feedbackValue(f) {
    if (typeof f === 'number' && isFinite(f)) return clamp(f, -2, 2);
    if (f === true) return 1;
    if (f === false) return -1;
    if (typeof f === 'string') {
      if (/^(positive|correct|good|up|yes|success)$/i.test(f)) return 1;
      if (/^(negative|incorrect|bad|down|no|failure)$/i.test(f)) return -1;
    }
    return 0;
  }
  function measurementBonus(record) {
    if (!record || typeof record !== 'object') return 0;
    var meas = (record.measurement && typeof record.measurement === 'object') ? record.measurement : record;
    var bonus = 0;
    if (typeof meas.symbolsSaved === 'number') bonus += clamp(meas.symbolsSaved / 100, -1, 2);
    if (typeof meas.densityGain === 'number') bonus += clamp(meas.densityGain, -1, 1);
    if (typeof meas.accuracy === 'number') bonus += clamp(meas.accuracy - 0.5, -0.5, 0.5);
    return bonus;
  }

  // Prefix-free learned codes, shortest first. Rank -> digit array.
  function codeForRank(rank) {
    if (rank < 6) return [rank];                                  // 1 glyph
    if (rank < 15) return [6, rank - 6];                          // 2 glyphs
    return [7, Math.floor((rank - 15) / 9), (rank - 15) % 9];     // 3 glyphs
  }

  // ---------- learner ----------
  function createLearner(opts) {
    opts = opts || {};
    var minCount = opts.minCount == null ? 2 : opts.minCount;

    var state = freshState();
    function freshState() {
      return {
        format: FORMAT, keeper: KEEPER, generation: 0,
        records: 0, feedback: 0, tokens: 0, sequences: 0,
        patterns: {},        // text -> {count, weight, success, failure, verdicts:{}}
        choices: {},         // simplification choice -> {count, success, failure, weight}
        unigrams: {},        // token -> count
        transitions1: {},    // prev -> {next: count}
        transitions2: {},    // prev2\u0001prev1 -> {next: count}
        history: []          // one row per training generation
      };
    }
    var dictionary = [];     // ranked [{pattern, code:[digits], glyphs, count, weight, saving}]
    var dictByFirstChar = {};
    var loadError = null;

    // Persistence: Rodin drive (core.storage writeFile/readFile) and/or
    // localStorage, key "maat-learn.json" — same contract as maat-chain.js.
    var drive = null;
    function setDrive(d) {
      if (!d) return;
      drive = (d.storage && d.storage.writeFile) ? d.storage : (d.writeFile ? d : null);
    }
    setDrive(opts.rodin || opts.drive || null);
    var adapter = opts.storage || null; // {load():string|null, save(string)}
    var useLocal = opts.localStorage !== false && !adapter;
    var persistEnabled = opts.persist !== false;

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
      if (!persistEnabled) return false;
      var json = exportState();
      if (adapter) { try { adapter.save(json); return true; } catch (e) { return false; } }
      var wrote = false;
      if (drive) { try { drive.writeFile(STORAGE_KEY, json); wrote = true; } catch (e) {} }
      if (useLocal && typeof localStorage !== 'undefined') {
        try { localStorage.setItem(STORAGE_KEY, json); wrote = true; } catch (e) {}
      }
      return wrote;
    }
    function loadStored() {
      var raw = readStored();
      if (!raw) return false;
      try { importState(raw); return true; }
      catch (e) { loadError = 'stored learned state refused: ' + e.message; return false; }
    }

    // ----- weights / dictionary -----
    function patternEntry(p) {
      if (!own(state.patterns, p)) {
        state.patterns[p] = { count: 0, weight: 0, success: 0, failure: 0, verdicts: {} };
      }
      return state.patterns[p];
    }
    function rebuildDictionary() {
      var rows = Object.keys(state.patterns).map(function (p) {
        var e = state.patterns[p];
        // Expected payload saving if this pattern gets a code of length L:
        // each occurrence replaces ~4 glyphs/byte of literals. Rank by
        // weighted occurrences x pattern length, so frequent + long wins
        // the shortest codes. Negative-weight patterns never get a code.
        var score = Math.max(0, e.weight) * p.length;
        return { pattern: p, count: e.count, weight: round(e.weight), score: score };
      }).filter(function (r) {
        return r.count >= minCount && r.weight > 0 && r.pattern.length >= MIN_PATTERN_CHARS;
      }).sort(function (a, b) {
        return b.score - a.score || b.pattern.length - a.pattern.length ||
          (a.pattern < b.pattern ? -1 : 1);
      }).slice(0, 400);
      // Greedy marginal-gain selection: a pattern that is mostly contained
      // in an already-selected pattern (or contains it) cannot spend the
      // same occurrences twice, so its effective score is discounted by
      // the overlap. This keeps the codebook diverse instead of 96 near-
      // duplicates of the single most frequent phrase.
      var selected = [];
      while (selected.length < MAX_DICTIONARY && rows.length) {
        var bestIdx = -1, bestAdjusted = 0;
        for (var ci = 0; ci < rows.length; ci++) {
          var cand = rows[ci], overlap = 0;
          var candToks = cand.pattern.split(/[^A-Za-z0-9_.]+/).filter(Boolean);
          for (var si = 0; si < selected.length; si++) {
            var sel = selected[si].pattern;
            if (sel.indexOf(cand.pattern) >= 0 || cand.pattern.indexOf(sel) >= 0) {
              overlap = Math.max(overlap,
                Math.min(sel.length, cand.pattern.length) /
                Math.max(sel.length, cand.pattern.length));
            }
            var selToks = sel.split(/[^A-Za-z0-9_.]+/).filter(Boolean);
            var shared = candToks.filter(function (t) { return selToks.indexOf(t) >= 0; }).length;
            var union = candToks.length + selToks.length - shared;
            if (union > 0) overlap = Math.max(overlap, shared / union);
          }
          var adjusted = cand.score * (1 - 0.85 * overlap);
          if (adjusted > bestAdjusted) { bestAdjusted = adjusted; bestIdx = ci; }
        }
        if (bestIdx < 0) break;
        selected.push(rows.splice(bestIdx, 1)[0]);
      }
      rows = selected;
      dictionary = rows.map(function (r, rank) {
        var code = codeForRank(rank);
        return { rank: rank, pattern: r.pattern, code: code, glyphs: glyphsOf(code),
                 codeLength: code.length, count: r.count, weight: r.weight,
                 savingPerUse: 4 * utf8Bytes(r.pattern).length - code.length };
      });
      dictByFirstChar = {};
      dictionary.forEach(function (d) {
        var c = d.pattern.charAt(0);
        if (!dictByFirstChar[c]) dictByFirstChar[c] = [];
        dictByFirstChar[c].push(d);
      });
      return dictionary;
    }
    function dictionaryFingerprint() {
      return fnv(utf8Bytes(dictionary.map(function (d) { return d.pattern; }).join('\u0001')));
    }
    function prunePatterns() {
      var keys = Object.keys(state.patterns);
      if (keys.length <= MAX_PATTERNS) return;
      keys.sort(function (a, b) { return state.patterns[b].weight - state.patterns[a].weight; });
      keys.slice(MAX_PATTERNS).forEach(function (k) { delete state.patterns[k]; });
    }

    // ----- learning -----
    function learnOne(record, learnOpts) {
      learnOpts = learnOpts || {};
      var verdict = (record && typeof record === 'object' && record.verdict) || learnOpts.verdict || null;
      if (verdict && VERDICTS.indexOf(verdict) < 0) {
        throw new Error('MAAT learn: unknown verdict "' + verdict + '" (one of ' + VERDICTS.join(', ') + ')');
      }
      var vWeight = verdict ? VERDICT_WEIGHT[verdict] : 1;
      var outcome = outcomeOf(record);
      var bonus = measurementBonus(record);
      var fb = (record && typeof record === 'object') ? feedbackValue(record.feedback) : 0;
      var perPattern = vWeight + bonus + fb +
        (outcome === true ? 0.5 : outcome === false ? -0.5 : 0);

      var text = textOf(record);
      var seq = sequenceOf(record);
      var touched = 0;

      if (text) {
        var candidates = patternCandidates(text);
        Object.keys(candidates).forEach(function (p) {
          var e = patternEntry(p);
          e.count += candidates[p];
          e.weight += candidates[p] * perPattern;
          if (outcome === true) e.success += candidates[p];
          if (outcome === false) e.failure += candidates[p];
          if (verdict) e.verdicts[verdict] = (e.verdicts[verdict] || 0) + candidates[p];
          touched++;
        });
      }
      // Sequence n-gram patterns (kernel/mode phrases) join the dictionary too.
      for (var n = 2; n <= 4; n++) {
        for (var i = 0; i + n <= seq.length; i++) {
          var phrase = seq.slice(i, i + n).join(' ');
          if (phrase.length < MIN_PATTERN_CHARS || phrase.length > MAX_PATTERN_CHARS) continue;
          if (text && text.indexOf(phrase) >= 0 && record && typeof record === 'object' &&
              (record.program || record.code || record.source)) continue; // already counted as text
          var pe = patternEntry(phrase);
          pe.count += 1;
          pe.weight += perPattern;
          touched++;
        }
      }
      // Markov transitions + unigrams.
      if (seq.length) {
        state.sequences += 1;
        state.tokens += seq.length;
        seq.forEach(function (tok) { state.unigrams[tok] = (own(state.unigrams, tok) ? state.unigrams[tok] : 0) + 1; });
        for (var j = 1; j < seq.length; j++) {
          bump(state.transitions1, seq[j - 1], seq[j]);
          if (j >= 2) bump(state.transitions2, seq[j - 2] + '\u0001' + seq[j - 1], seq[j]);
        }
      }
      // Simplification choice outcome.
      var choiceNames = [];
      if (record && typeof record === 'object') {
        if (record.choice) choiceNames.push(String(record.choice));
        if (record.simplification) choiceNames.push(String(record.simplification));
        if (Array.isArray(record.choices)) {
          record.choices.forEach(function (c) { choiceNames.push(String(c)); });
        }
      }
      choiceNames.forEach(function (name) {
        if (!own(state.choices, name)) state.choices[name] = { count: 0, success: 0, failure: 0, weight: 0 };
        var c = state.choices[name];
        c.count += 1;
        if (outcome === true) c.success += 1;
        if (outcome === false) c.failure += 1;
        c.weight += vWeight + bonus + fb + (outcome === true ? 1 : outcome === false ? -1 : 0);
      });
      // Direct feedback on a named pattern / a prediction.
      if (record && typeof record === 'object' && fb !== 0) {
        state.feedback += 1;
        if (record.pattern) {
          var fe = patternEntry(String(record.pattern));
          fe.weight += 2 * fb;
          if (fb > 0) fe.success += 1; else fe.failure += 1;
        }
        if (record.context && record.actual) {
          var ctx = sequenceOf(record.context);
          if (ctx.length && fb > 0) {
            bump(state.transitions1, ctx[ctx.length - 1], String(record.actual));
            if (ctx.length >= 2) {
              bump(state.transitions2, ctx[ctx.length - 2] + '\u0001' + ctx[ctx.length - 1],
                   String(record.actual));
            }
            state.unigrams[String(record.actual)] = (own(state.unigrams, String(record.actual)) ? state.unigrams[String(record.actual)] : 0) + 1;
          }
        }
      }
      state.records += 1;
      return { patternsTouched: touched, tokens: seq.length, verdict: verdict,
               outcome: outcome, feedback: fb };
    }
    function bump(table, key, next) {
      if (!own(table, key)) table[key] = {};
      table[key][next] = (own(table[key], next) ? table[key][next] : 0) + 1;
    }

    function learn(record, learnOpts) {
      var r = learnOne(record, learnOpts);
      prunePatterns();
      rebuildDictionary();
      persist();
      return { learned: true, records: state.records, generation: state.generation,
               patterns: Object.keys(state.patterns).length,
               dictionarySize: dictionary.length, keeper: KEEPER,
               patternsTouched: r.patternsTouched, tokens: r.tokens };
    }

    // train(dataset[, opts]) — one training generation over a dataset.
    // opts.evaluate: also run the held-out evaluation first and record its
    // measured metrics on this generation's history row.
    // opts.deferDictionary: skip the O(patterns) prune + dictionary rebuild
    // (the dominant per-call cost at scale) for batch training; call
    // refreshDictionary() once at the end of the batch. Weights still update
    // every generation; only the codebook ranking is deferred.
    function train(dataset, trainOpts) {
      trainOpts = trainOpts || {};
      var data = Array.isArray(dataset) ? dataset : [dataset];
      var evaluation = null;
      if (trainOpts.evaluate && data.length >= 4) {
        evaluation = evaluate(data, trainOpts);
      }
      data.forEach(function (record) { learnOne(record, trainOpts); });
      if (!trainOpts.deferDictionary) {
        prunePatterns();
        rebuildDictionary();
      }
      state.generation += 1;
      var row = {
        generation: state.generation,
        records: state.records,
        trainedOn: data.length,
        tokens: state.tokens,
        patterns: Object.keys(state.patterns).length,
        dictionarySize: dictionary.length,
        topPattern: dictionary.length ? dictionary[0].pattern : null,
        topGlyphs: dictionary.length ? dictionary[0].glyphs : null,
        heldOutAccuracy: evaluation ? evaluation.prediction.trained.accuracy : null,
        baselineAccuracy: evaluation ? evaluation.prediction.baseline.accuracy : null,
        symbolsSaved: evaluation ? evaluation.compression.symbolsSavedVsPlainGlyph : null,
        densityGainPct: evaluation ? evaluation.compression.densityGainPct : null,
        keeper: KEEPER
      };
      state.history.push(row);
      if (state.history.length > 200) state.history = state.history.slice(-200);
      persist();
      return { generation: state.generation, trainedOn: data.length,
               records: state.records, patterns: row.patterns,
               dictionarySize: dictionary.length,
               topPatterns: dictionary.slice(0, 8).map(publicDictRow),
               evaluation: evaluation, keeper: KEEPER, model: MODEL_LABEL };
    }
    function publicDictRow(d) {
      return { rank: d.rank, pattern: d.pattern, glyphs: d.glyphs, codeLength: d.codeLength,
               count: d.count, weight: d.weight, savingPerUse: d.savingPerUse };
    }

    // ----- prediction (Markov, order-2 -> order-1 -> unigram -> circuit prior) -----
    function distributionFrom(counts) {
      var vocab = Object.keys(state.unigrams);
      var total = 0;
      Object.keys(counts || {}).forEach(function (k) { total += counts[k]; });
      var alpha = 0.1; // Laplace smoothing over observed vocabulary
      var rows = vocab.map(function (tok) {
        var c = (counts && own(counts, tok)) ? counts[tok] : 0;
        return { token: tok, count: c, probability: c + alpha };
      });
      var denom = total + alpha * Math.max(1, vocab.length);
      rows.forEach(function (r) { r.probability = round(r.probability / denom, 6); });
      rows.sort(function (a, b) { return b.probability - a.probability || (a.token < b.token ? -1 : 1); });
      return rows;
    }
    function circuitSuccessor(tok) {
      var n = Number(tok);
      if (tok !== '' && isFinite(n)) {
        var idx = CIRCUIT.indexOf(n);
        if (idx >= 0) return String(CIRCUIT[(idx + 1) % CIRCUIT.length]);
        if (n === 3) return '6';
        if (n === 6) return '9';
        if (n === 9) return '1';
      }
      return null;
    }
    function predict(context) {
      var ctx = sequenceOf(context);
      if (typeof context === 'string' && ctx.length === 0 && context.trim()) ctx = [context.trim()];
      var last = ctx[ctx.length - 1];
      var counts = null, order = 0, contextUsed = [];
      if (ctx.length >= 2) {
        var key2 = ctx[ctx.length - 2] + '\u0001' + last;
        if (own(state.transitions2, key2)) {
          counts = state.transitions2[key2]; order = 2;
          contextUsed = ctx.slice(-2);
        }
      }
      if (!counts && last != null && own(state.transitions1, last)) {
        counts = state.transitions1[last]; order = 1; contextUsed = [last];
      }
      if (counts) {
        var dist = distributionFrom(counts);
        return { next: dist[0].token, probability: dist[0].probability,
                 distribution: dist.slice(0, 5), order: order, contextUsed: contextUsed,
                 source: 'markov-order-' + order, keeper: KEEPER };
      }
      var succ = last != null ? circuitSuccessor(last) : null;
      if (succ !== null && state.records === 0) {
        return { next: succ, probability: null, distribution: [], order: 0,
                 contextUsed: [last], source: 'untrained-circuit-prior', keeper: KEEPER };
      }
      if (Object.keys(state.unigrams).length) {
        var uni = distributionFrom(state.unigrams);
        return { next: uni[0].token, probability: uni[0].probability,
                 distribution: uni.slice(0, 5), order: 0, contextUsed: contextUsed,
                 source: 'unigram-backoff', keeper: KEEPER };
      }
      // Untrained baseline: circuit successor for sectors, keeper otherwise.
      return { next: succ !== null ? succ : 'keeper', probability: null, distribution: [],
               order: 0, contextUsed: last != null ? [last] : [],
               source: 'untrained-baseline', keeper: KEEPER };
    }

    // ----- simplification choice scoring -----
    function scoreChoices(candidates) {
      var list = Array.isArray(candidates) ? candidates.map(String) : [String(candidates)];
      var rows = list.map(function (name) {
        var c = own(state.choices, name) ? state.choices[name] : null;
        if (!c || c.count === 0) {
          return { choice: name, score: 0, count: 0, successRate: null, weight: 0,
                   source: 'no learned evidence' };
        }
        var decided = c.success + c.failure;
        var successRate = decided ? c.success / decided : 0.5;
        // Score is success-centered: (2*successRate - 1) in [-1, 1], plus a
        // bounded learned-weight term (verdict/measurement/feedback value
        // per use) as tie-break. A choice that keeps failing scores below
        // an untried choice (0) no matter how good its measurements looked;
        // a proven-good choice scores above both.
        var score = (2 * successRate - 1) + 0.25 * clamp(c.weight / c.count, -2, 4);
        return { choice: name, score: round(score), count: c.count,
                 success: c.success, failure: c.failure,
                 successRate: round(successRate), weight: round(c.weight),
                 source: 'learned weights' };
      });
      rows.sort(function (a, b) { return b.score - a.score || (a.choice < b.choice ? -1 : 1); });
      return rows;
    }
    function bestChoice(candidates) {
      var rows = scoreChoices(candidates);
      return rows.length ? rows[0] : null;
    }

    // ----- learned glyph compression -----
    function encodeWithStats(text) {
      var src = String(text == null ? '' : text);
      var bytes = utf8Bytes(src);
      // DP over string positions minimizing payload glyphs: dictionary
      // pattern (1-3 glyphs) vs one literal code point (4 glyphs/byte).
      var n = src.length;
      var cost = new Array(n + 1).fill(Infinity);
      var choice = new Array(n + 1).fill(null);
      cost[n] = 0;
      for (var i = n - 1; i >= 0; i--) {
        var cp = src.codePointAt(i);
        var chLen = cp > 0xFFFF ? 2 : 1;
        var litBytes = utf8Bytes(src.substr(i, chLen)).length;
        var litCost = 4 * litBytes + cost[i + chLen];
        cost[i] = litCost;
        choice[i] = { literal: chLen };
        var cands = dictByFirstChar[src.charAt(i)] || [];
        for (var k = 0; k < cands.length; k++) {
          var d = cands[k];
          if (src.substr(i, d.pattern.length) === d.pattern) {
            var c = d.codeLength + cost[i + d.pattern.length];
            if (c < cost[i]) { cost[i] = c; choice[i] = { dict: d }; }
          }
        }
      }
      var payload = [], dictUses = 0, literalBytes = 0, pos = 0;
      while (pos < n) {
        var step = choice[pos];
        if (step.dict) {
          payload.push.apply(payload, step.dict.code);
          dictUses++;
          pos += step.dict.pattern.length;
        } else {
          var b = utf8Bytes(src.substr(pos, step.literal));
          b.forEach(function (byte) { payload.push(8, Math.floor(byte / 81), Math.floor(byte / 9) % 9, byte % 9); });
          literalBytes += b.length;
          pos += step.literal;
        }
      }
      var header = [].concat(digitsOf(3, 2), digitsOf(23, 2), digitsOf(73, 2),
        digitsOf(1679, 4), digitsOf(KEEPER, 2), digitsOf(payload.length, 6),
        digitsOf(bytes.length, 6), digitsOf(fnv(bytes), 4), [2, 3, 5, 7],
        digitsOf(dictionaryFingerprint(), 4));
      var digits = header.concat(payload);
      var glyphs = digits.map(function (d) { return GLYPHS[d]; });
      var groups = [];
      for (var g = 0; g < glyphs.length; g += 3) groups.push(glyphs.slice(g, g + 3).join(''));
      var lines = ['|||||| MAAT CODE |||||| learned dictionary · keeper 9'];
      for (var l = 0; l < groups.length; l += 12) lines.push(groups.slice(l, l + 12).join(' '));
      lines.push(bars());
      var codebookGlyphs = dictionary.reduce(function (sum, d) {
        return sum + utf8Bytes(d.pattern).length * 3 + d.codeLength; // plain-glyph cost to store pattern + code
      }, 0);
      return {
        code: lines.join('\n'),
        glyphs: digits.length,
        payloadGlyphs: payload.length,
        headerGlyphs: header.length,
        origBytes: bytes.length,
        origSymbols: Array.from(src).length,
        dictionaryUses: dictUses,
        literalBytes: literalBytes,
        dictionarySize: dictionary.length,
        codebookGlyphs: codebookGlyphs,
        // Plain glyph baseline = lang.js maatEncode: 3 glyphs/byte + 20 header.
        plainGlyphs: bytes.length * 3 + 20,
        symbolsSavedVsPlainGlyph: (bytes.length * 3 + 20) - digits.length,
        keeper: KEEPER
      };
    }
    function encode(text) { return encodeWithStats(text).code; }
    function decode(text) {
      var digits = Array.from(String(text)).filter(function (ch) {
        return GLYPHS.indexOf(ch) >= 0;
      }).map(function (ch) { return GLYPHS.indexOf(ch); });
      function num(off, w) {
        return digits.slice(off, off + w).reduce(function (a, d) { return a * 9 + d; }, 0);
      }
      if (digits.length < 36) throw new Error('MAAT verdict: learned code too short - refused, keeper 9');
      var ver = num(0, 2), gw = num(2, 2), gh = num(4, 2), bits = num(6, 4), keeper = num(10, 2);
      var payloadLen = num(12, 6), origLen = num(18, 6), chk = num(24, 4);
      var primes = digits.slice(28, 32), fingerprint = num(32, 4);
      if (ver !== 3 || gw !== 23 || gh !== 73 || bits !== 1679 || keeper !== KEEPER ||
          primes.join(',') !== '2,3,5,7') {
        throw new Error('MAAT verdict: learned codex header mismatch - refused, keeper 9');
      }
      if (fingerprint !== dictionaryFingerprint()) {
        throw new Error('MAAT verdict: dictionary fingerprint mismatch - this code was written ' +
          'with a different learned dictionary; import that state first - refused, keeper 9');
      }
      var payload = digits.slice(36);
      if (payload.length !== payloadLen) {
        throw new Error('MAAT verdict: learned length mismatch - refused, keeper 9');
      }
      var byCode = {};
      dictionary.forEach(function (d) { byCode[d.code.join(',')] = d.pattern; });
      var outBytes = [], i = 0;
      while (i < payload.length) {
        var d0 = payload[i];
        if (d0 <= 5) {
          var p1 = byCode[String(d0)];
          if (p1 == null) throw new Error('MAAT verdict: unknown learned code - refused, keeper 9');
          outBytes.push.apply(outBytes, utf8Bytes(p1));
          i += 1;
        } else if (d0 === 6) {
          if (i + 1 >= payload.length) throw new Error('MAAT verdict: learned code truncated - refused, keeper 9');
          var p2 = byCode['6,' + payload[i + 1]];
          if (p2 == null) throw new Error('MAAT verdict: unknown learned code - refused, keeper 9');
          outBytes.push.apply(outBytes, utf8Bytes(p2));
          i += 2;
        } else if (d0 === 7) {
          if (i + 2 >= payload.length) throw new Error('MAAT verdict: learned code truncated - refused, keeper 9');
          var p3 = byCode['7,' + payload[i + 1] + ',' + payload[i + 2]];
          if (p3 == null) throw new Error('MAAT verdict: unknown learned code - refused, keeper 9');
          outBytes.push.apply(outBytes, utf8Bytes(p3));
          i += 3;
        } else { // 8: literal byte, 3 nonary digits
          if (i + 3 >= payload.length) throw new Error('MAAT verdict: learned literal truncated - refused, keeper 9');
          var byte = payload[i + 1] * 81 + payload[i + 2] * 9 + payload[i + 3];
          if (byte > 255) throw new Error('MAAT verdict: learned literal out of range - refused, keeper 9');
          outBytes.push(byte);
          i += 4;
        }
      }
      if (outBytes.length !== origLen) {
        throw new Error('MAAT verdict: learned decoded length mismatch - refused, keeper 9');
      }
      if (fnv(outBytes) !== chk) {
        throw new Error('MAAT verdict: keeper checksum mismatch - corrupted glyph refused, keeper 9');
      }
      return utf8Text(outBytes);
    }

    // ----- held-out evaluation vs untrained baseline -----
    function evaluate(dataset, evalOpts) {
      evalOpts = evalOpts || {};
      var data = Array.isArray(dataset) ? dataset.slice() : [dataset];
      if (data.length < 2) throw new Error('MAAT learn evaluate: need at least 2 records for a held-out split');
      var testRatio = clamp(evalOpts.testRatio == null ? 0.25 : evalOpts.testRatio, 0.05, 0.9);
      var rand = seededRandom(evalOpts.seed);
      var idx = data.map(function (_, i) { return i; });
      for (var i = idx.length - 1; i > 0; i--) {
        var j = Math.floor(rand() * (i + 1));
        var tmp = idx[i]; idx[i] = idx[j]; idx[j] = tmp;
      }
      var testCount = Math.max(1, Math.round(data.length * testRatio));
      var testSet = idx.slice(0, testCount).map(function (k) { return data[k]; });
      var trainSet = idx.slice(testCount).map(function (k) { return data[k]; });

      // Fresh learner: held-out records are never trained on. This learner
      // (the caller's state) is not mutated.
      var trained = createLearner({ persist: false, localStorage: false, minCount: minCount });
      var baseline = createLearner({ persist: false, localStorage: false, minCount: minCount });
      trained.train(trainSet);

      // Majority-token baseline from the train split (a stronger, trained
      // reference point, reported alongside the untrained baseline).
      var majority = null, majorityCount = -1;
      var trainUnigrams = trained.state().unigrams; // once: state() deep-clones
      Object.keys(trainUnigrams).forEach(function (tok) {
        if (trainUnigrams[tok] > majorityCount) {
          majorityCount = trainUnigrams[tok]; majority = tok;
        }
      });

      var pred = { trainedCorrect: 0, baselineCorrect: 0, majorityCorrect: 0, total: 0 };
      testSet.forEach(function (record) {
        var seq = sequenceOf(record);
        for (var p = 1; p < seq.length; p++) {
          var ctx = seq.slice(Math.max(0, p - 2), p);
          if (trained.predict(ctx).next === seq[p]) pred.trainedCorrect++;
          if (baseline.predict(ctx).next === seq[p]) pred.baselineCorrect++;
          if (majority === seq[p]) pred.majorityCorrect++;
          pred.total++;
        }
      });
      function acc(correct) { return pred.total ? round(correct / pred.total) : 0; }

      // Compression on held-out text: trained dictionary vs untrained
      // (empty dictionary) vs plain glyph form (3 glyphs/byte + header).
      var comp = { origBytes: 0, trainedGlyphs: 0, untrainedGlyphs: 0, plainGlyphs: 0,
                   dictionaryUses: 0, roundTrip: true };
      testSet.forEach(function (record) {
        var text = textOf(record);
        if (!text) return;
        var t = trained.encodeWithStats(text);
        var u = baseline.encodeWithStats(text);
        comp.origBytes += t.origBytes;
        comp.trainedGlyphs += t.glyphs;
        comp.untrainedGlyphs += u.glyphs;
        comp.plainGlyphs += t.plainGlyphs;
        comp.dictionaryUses += t.dictionaryUses;
        if (trained.decode(t.code) !== text) comp.roundTrip = false;
      });
      var codebookGlyphs = trained.encodeWithStats('').codebookGlyphs;
      comp.codebookGlyphs = codebookGlyphs;
      comp.symbolsSavedVsUntrained = comp.untrainedGlyphs - comp.trainedGlyphs;
      comp.symbolsSavedVsPlainGlyph = comp.plainGlyphs - comp.trainedGlyphs;
      comp.netSymbolsSavedIncludingCodebook = comp.symbolsSavedVsPlainGlyph - codebookGlyphs;
      comp.densityGainPct = comp.plainGlyphs
        ? round(100 * comp.symbolsSavedVsPlainGlyph / comp.plainGlyphs, 2) : 0;
      comp.densityRatio = comp.trainedGlyphs
        ? round(comp.plainGlyphs / comp.trainedGlyphs) : 0;
      // Records like the held-out set needed for payload savings to repay
      // the one-time codebook cost (null when there is no saving to repay it).
      comp.codebookBreakEvenRecords = comp.symbolsSavedVsPlainGlyph > 0 && testSet.length
        ? Math.ceil(codebookGlyphs / (comp.symbolsSavedVsPlainGlyph / testSet.length)) : null;

      return {
        split: { records: data.length, train: trainSet.length, test: testSet.length,
                 testRatio: testRatio, seed: evalOpts.seed == null ? 9 : evalOpts.seed },
        prediction: {
          trained: { correct: pred.trainedCorrect, total: pred.total, accuracy: acc(pred.trainedCorrect) },
          baseline: { correct: pred.baselineCorrect, total: pred.total, accuracy: acc(pred.baselineCorrect),
                      kind: 'untrained (circuit successor / keeper)' },
          majorityBaseline: { correct: pred.majorityCorrect, total: pred.total,
                              accuracy: acc(pred.majorityCorrect), token: majority },
          improvement: round(acc(pred.trainedCorrect) - acc(pred.baselineCorrect)),
          improvementVsMajority: round(acc(pred.trainedCorrect) - acc(pred.majorityCorrect))
        },
        compression: comp,
        dictionarySize: trained.dictionary().length,
        topPatterns: trained.dictionary().slice(0, 8),
        keeper: KEEPER,
        model: MODEL_LABEL,
        note: 'Held-out records were not trained on. Symbols saved are payload glyphs; ' +
          'netSymbolsSavedIncludingCodebook subtracts the one-time codebook cost.'
      };
    }

    // ----- export / import / reset -----
    function stateChecksum(s) {
      return fnv(utf8Bytes(JSON.stringify([s.generation, s.records, s.patterns, s.choices,
        s.unigrams, s.transitions1, s.transitions2])));
    }
    function exportState() {
      var s = JSON.parse(JSON.stringify(state));
      s.model = MODEL_LABEL;
      s.checksum = stateChecksum(state);
      return JSON.stringify(s, null, 2);
    }
    function importState(json) {
      var s = typeof json === 'string' ? JSON.parse(json) : json;
      if (!s || s.format !== FORMAT) {
        throw new Error('MAAT learn import: not a ' + FORMAT + ' state - refused, keeper 9');
      }
      if (s.keeper !== KEEPER) {
        throw new Error('MAAT learn import: keeper is not 9 - refused');
      }
      var next = freshState();
      ['generation', 'records', 'feedback', 'tokens', 'sequences'].forEach(function (k) {
        next[k] = typeof s[k] === 'number' ? s[k] : 0;
      });
      ['patterns', 'choices', 'unigrams', 'transitions1', 'transitions2'].forEach(function (k) {
        next[k] = (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) ? s[k] : {};
      });
      next.history = Array.isArray(s.history) ? s.history : [];
      if (s.checksum != null && s.checksum !== stateChecksum(next)) {
        throw new Error('MAAT learn import: checksum mismatch - tampered or corrupted state refused, keeper 9');
      }
      state = next;
      rebuildDictionary();
      persist();
      return stats();
    }
    function reset() {
      state = freshState();
      dictionary = [];
      dictByFirstChar = {};
      persist();
      return stats();
    }
    function stats() {
      var topChoice = scoreChoices(Object.keys(state.choices))[0] || null;
      return {
        generation: state.generation, records: state.records, feedback: state.feedback,
        sequences: state.sequences, tokens: state.tokens,
        vocabulary: Object.keys(state.unigrams).length,
        patterns: Object.keys(state.patterns).length,
        dictionarySize: dictionary.length,
        topPatterns: dictionary.slice(0, 8).map(publicDictRow),
        topChoice: topChoice,
        history: JSON.parse(JSON.stringify(state.history)),
        storageKey: STORAGE_KEY, keeper: KEEPER, model: MODEL_LABEL
      };
    }

    var api = {
      keeper: KEEPER, model: MODEL_LABEL, storageKey: STORAGE_KEY,
      get loadError() { return loadError; },
      learn: learn, train: train, predict: predict, evaluate: evaluate,
      scoreChoices: scoreChoices, bestChoice: bestChoice,
      encode: encode, encodeWithStats: encodeWithStats, decode: decode,
      dictionary: function () { return dictionary.map(publicDictRow); },
      refreshDictionary: function () {
        prunePatterns();
        rebuildDictionary();
        persist();
        return { dictionarySize: dictionary.length,
                 patterns: Object.keys(state.patterns).length, keeper: KEEPER };
      },
      topPatterns: function (n) { return dictionary.slice(0, n || 8).map(publicDictRow); },
      stats: stats, history: function () { return JSON.parse(JSON.stringify(state.history)); },
      state: function () { return JSON.parse(JSON.stringify(state)); },
      'export': exportState, exportState: exportState,
      'import': importState, importState: importState,
      reset: reset,
      save: persist, load: loadStored,
      attachRodin: function (coreOrStorage) {
        setDrive(coreOrStorage);
        if (state.records === 0) loadStored();
        if (state.records > 0) persist();
        return api;
      }
    };
    if (opts.load !== false) loadStored();
    rebuildDictionary();
    return api;
  }


  // ---------- large synthetic training corpus ----------
  // Small-data weakness fix: a deterministic generator producing thousands
  // of events from MAAT program shapes + measurement-like sequences, so
  // held-out metrics rest on a real sample size instead of a handful of
  // records. Synthetic and labeled as such in every record — it stands in
  // for live run/measurement records until the coordinator feeds those;
  // it is not measured hardware data and proves nothing physical.
  // An "event" is one sequence token or one program statement.
  var CORPUS_WORKFLOWS = [
    { name: 'photon', steps: ['photon.scan', 'photon.denoise', 'photon.sharpen',
      'photon.ct', 'photon.reconstruct', 'photon.photometry', 'photon.measure'],
      args: { 'photon.scan': '4000' } },
    { name: 'rodin', steps: ['rodin.boot', 'rodin.gpu', 'rodin.clock', 'rodin.power',
      'rodin.sectors', 'rodin.keeper'], args: { 'rodin.gpu': '"kernel", 6' } },
    { name: 'binary-quantum', steps: ['binary.compile', 'binary.run', 'quantum.compile',
      'quantum.measure', 'quantum.qasm'], args: {} },
    { name: 'maat-code', steps: ['maat.simplify', 'maat.pack', 'maat.density',
      'maat.loop', 'maat.encode'], args: {} },
    { name: 'universe', steps: ['forge.universe', 'forge.show', 'maya.teach'],
      args: { 'forge.universe': '"observable"', 'maya.teach': '"keeper 9"' } }
  ];
  var CORPUS_CHOICES = [ // [simplification choice, success rate, typical symbols saved]
    ['circuit shorthand', 0.92, 90], ['packed form', 0.86, 140],
    ['dictionary extraction', 0.8, 110], ['pipeline compile', 0.72, 70],
    ['raw glyph encode', 0.22, 10]
  ];
  function generateCorpus(corpusOpts) {
    corpusOpts = corpusOpts || {};
    var recordsWanted = corpusOpts.records == null ? 3000 : corpusOpts.records;
    var rand = seededRandom(corpusOpts.seed == null ? 9 : corpusOpts.seed);
    var verdicts = ['documented', 'documented', 'proven', 'probable', 'documented', 'unproven'];
    function walk(steps) {
      var seq = [];
      for (var i = 0; i < steps.length; i++) {
        seq.push(steps[i]);
        if (rand() < 0.12) i++;        // skipped step
        if (rand() < 0.07) break;      // early exit
      }
      seq.push('keeper');
      return seq;
    }
    function renderProgram(workflow, seq) {
      var lines = [];
      if (rand() < 0.35) lines.push('circuit { print n; }');
      if (rand() < 0.2) lines.push('flip { print n; }');
      seq.forEach(function (step) {
        if (step === 'keeper') lines.push('print keeper;');
        else lines.push('print ' + step + '(' + (workflow.args[step] || '') + ');');
      });
      return lines.join(' ');
    }
    var dataset = [];
    for (var i = 0; i < recordsWanted; i++) {
      var kind = i % 5;
      var verdict = verdicts[Math.floor(rand() * verdicts.length)];
      if (kind === 3) {
        // Sector walk: circuit 1-2-4-8-7-5, flip 3-6 branch, keeper 9.
        var sectorSeq = ['1', '2', '4', '8', '7', '5'];
        if (rand() < 0.7) sectorSeq.push('3', '6');
        sectorSeq.push('9');
        dataset.push({ sequence: sectorSeq, verdict: 'proven',
                       label: 'synthetic sector walk' });
      } else if (kind === 4) {
        // Measurement-like sequence: energy-bin drift + verdict + keeper.
        var bin = 2 + Math.floor(rand() * 4), measSeq = ['measure:scan'];
        for (var m = 0; m < 5; m++) {
          measSeq.push('bin:' + bin);
          bin = clamp(bin + (rand() < 0.6 ? 1 : rand() < 0.5 ? 0 : -1), 0, 8);
        }
        measSeq.push('verdict:' + verdict, 'keeper');
        dataset.push({ sequence: measSeq, verdict: verdict,
                       measurement: { accuracy: round(0.6 + rand() * 0.35) },
                       label: 'synthetic measurement sequence' });
      } else {
        var workflow = CORPUS_WORKFLOWS[Math.floor(rand() * CORPUS_WORKFLOWS.length)];
        var seq = walk(workflow.steps);
        if (kind === 0) {
          dataset.push({ sequence: seq, verdict: verdict,
                         label: 'synthetic ' + workflow.name + ' kernel sequence' });
        } else {
          var choiceRow = CORPUS_CHOICES[Math.floor(rand() * CORPUS_CHOICES.length)];
          dataset.push({
            program: renderProgram(workflow, seq), verdict: verdict,
            choice: choiceRow[0], outcome: rand() < choiceRow[1],
            measurement: {
              symbolsSaved: Math.max(0, Math.round(choiceRow[2] * (0.6 + rand() * 0.8))),
              densityGain: round(0.15 + rand() * 0.5)
            },
            label: 'synthetic ' + workflow.name + ' program run'
          });
        }
      }
    }
    return dataset;
  }
  function corpusStats(dataset) {
    var stats = { records: dataset.length, events: 0, programs: 0, sequences: 0,
                  tokens: 0, statements: 0, choices: 0, synthetic: true, keeper: KEEPER };
    dataset.forEach(function (record) {
      if (record && typeof record === 'object' && (record.program || record.code || record.source)) {
        stats.programs++;
        var stmts = String(record.program || record.code || record.source)
          .split(';').filter(function (x) { return x.trim(); }).length;
        stats.statements += stmts;
        stats.events += stmts;
      } else {
        var seq = sequenceOf(record);
        stats.sequences++;
        stats.tokens += seq.length;
        stats.events += seq.length;
      }
      if (record && record.choice) stats.choices++;
    });
    return stats;
  }

  // Built-in sample set: realistic MAAT program / kernel / sector sequences,
  // so maat.train() with no argument does real work and the panel can train
  // before the coordinator feeds live run records. Labeled sample data.
  var SAMPLE_DATASET = (function () {
    var rows = [];
    var photon = 'print photon.scan(4000); print photon.denoise(); print photon.sharpen(); ' +
      'print photon.ct(); print photon.reconstruct(); print keeper;';
    var rodin = 'print rodin.boot(); print rodin.gpu("kernel", 6); print rodin.clock(); ' +
      'print rodin.power(); print rodin.keeper();';
    var circuit = 'circuit { print n; } flip { print n; } print keeper;';
    var binary = 'print binary.compile("let x = 6; print x * 7;"); print binary.run("print keeper;");';
    var quantum = 'print quantum.compile("circuit { print n; }"); print quantum.measure(); print keeper;';
    for (var i = 0; i < 6; i++) {
      rows.push({ program: photon, verdict: 'documented', choice: 'pipeline compile', outcome: true });
      rows.push({ program: rodin, verdict: 'documented', choice: 'dictionary extraction', outcome: true });
      rows.push({ program: circuit, verdict: 'proven', choice: 'circuit shorthand', outcome: true });
      rows.push({ sequence: ['photon.scan', 'photon.denoise', 'photon.sharpen', 'photon.ct',
                             'photon.reconstruct', 'keeper'], verdict: 'documented' });
      rows.push({ sequence: ['1', '2', '4', '8', '7', '5', '3', '6', '9'], verdict: 'proven' });
      rows.push({ sequence: ['rodin.boot', 'rodin.gpu', 'rodin.clock', 'rodin.power', 'keeper'],
                  verdict: 'documented' });
      if (i % 2 === 0) rows.push({ program: binary, verdict: 'documented', choice: 'packed form', outcome: true });
      if (i % 3 === 0) rows.push({ program: quantum, verdict: 'probable', choice: 'packed form', outcome: true });
    }
    return rows;
  })();

  var defaultLearner = createLearner();

  function parseMaybeJson(v) {
    if (typeof v !== 'string') return v;
    var t = v.trim();
    if (t.charAt(0) === '{' || t.charAt(0) === '[') {
      try { return JSON.parse(t); } catch (e) { return v; }
    }
    return v;
  }
  function pct(x) { return Math.round(x * 1000) / 10 + '%'; }

  // Coordinator builtins: exact names/signatures for lang.js integration.
  // Each returns a plain string, like the other MAAT builtins.
  var BUILTINS = {
    'maat.learn': function (record) {
      var r = defaultLearner.learn(parseMaybeJson(record == null ? '' : record));
      return 'learned: ' + r.records + ' records, ' + r.patterns + ' patterns, dictionary ' +
        r.dictionarySize + ' glyph codes, keeper 9';
    },
    'maat.train': function (dataset) {
      var data = dataset == null || dataset === '' ? SAMPLE_DATASET
        : dataset === 'corpus' ? generateCorpus()
        : parseMaybeJson(dataset);
      if (!Array.isArray(data)) data = [data];
      var r = defaultLearner.train(data, { evaluate: data.length >= 4 });
      var line = 'training generation ' + r.generation + ': ' + r.trainedOn + ' records, ' +
        r.patterns + ' patterns, dictionary ' + r.dictionarySize + ' glyph codes';
      if (r.evaluation) {
        line += '; held-out accuracy ' + pct(r.evaluation.prediction.trained.accuracy) +
          ' vs untrained ' + pct(r.evaluation.prediction.baseline.accuracy) +
          ', symbols saved ' + r.evaluation.compression.symbolsSavedVsPlainGlyph +
          ' (density gain ' + r.evaluation.compression.densityGainPct + '%)';
      }
      return line + ', keeper 9';
    },
    'maat.predict': function (context) {
      var p = defaultLearner.predict(context == null ? '' : String(context));
      return 'next: ' + p.next +
        (p.probability != null ? ' (' + pct(p.probability) + ', ' + p.source + ')' : ' (' + p.source + ')') +
        ', keeper 9';
    },
    'maat.learn.predict': function (context) { return BUILTINS['maat.predict'](context); },
    'maat.learn.encode': function (text) { return defaultLearner.encode(String(text == null ? '' : text)); },
    'maat.learn.decode': function (glyphs) { return defaultLearner.decode(String(glyphs == null ? '' : glyphs)); },
    'maat.learn.score': function () {
      var names = Array.prototype.slice.call(arguments).map(String);
      if (names.length === 1) names = names[0].split(/\s*,\s*/).filter(Boolean);
      return defaultLearner.scoreChoices(names).map(function (r) {
        return r.choice + ': score ' + r.score + ' (' + r.count + ' uses' +
          (r.successRate != null ? ', success ' + pct(r.successRate) : '') + ')';
      }).join('\n');
    },
    'maat.learn.corpus': function (records) {
      var n = records == null || records === '' ? 3000 : Math.max(20, Math.floor(Number(records)) || 3000);
      var corpus = generateCorpus({ records: n });
      var cs = corpusStats(corpus);
      var e = defaultLearner.evaluate(corpus, { testRatio: 0.2 });
      return 'synthetic corpus: ' + cs.records + ' records, ' + cs.events + ' events (' +
        cs.programs + ' programs, ' + cs.sequences + ' sequences); held-out (' +
        e.split.test + ' records) accuracy ' + pct(e.prediction.trained.accuracy) +
        ' vs untrained ' + pct(e.prediction.baseline.accuracy) + ' vs majority ' +
        pct(e.prediction.majorityBaseline.accuracy) + '; symbols saved ' +
        e.compression.symbolsSavedVsPlainGlyph + ' of ' + e.compression.plainGlyphs +
        ' plain glyphs (density gain ' + e.compression.densityGainPct +
        '%, codebook ' + e.compression.codebookGlyphs + ' glyphs, net ' +
        e.compression.netSymbolsSavedIncludingCodebook + '), keeper 9 — synthetic data, ' +
        MODEL_LABEL;
    },
    'maat.learn.evaluate': function () {
      var e = defaultLearner.evaluate(SAMPLE_DATASET);
      return 'held-out (' + e.split.test + ' of ' + e.split.records + ' records): accuracy ' +
        pct(e.prediction.trained.accuracy) + ' vs untrained ' + pct(e.prediction.baseline.accuracy) +
        ' vs majority ' + pct(e.prediction.majorityBaseline.accuracy) +
        '; symbols saved ' + e.compression.symbolsSavedVsPlainGlyph +
        ' of ' + e.compression.plainGlyphs + ' plain glyphs (density gain ' +
        e.compression.densityGainPct + '%), keeper 9';
    },
    'maat.learn.stats': function () {
      var s = defaultLearner.stats();
      return 'generation ' + s.generation + ', ' + s.records + ' records, ' + s.patterns +
        ' patterns, dictionary ' + s.dictionarySize + ' glyph codes, vocabulary ' +
        s.vocabulary + ', keeper 9 — ' + MODEL_LABEL;
    },
    'maat.learn.export': function () { return defaultLearner.exportState(); },
    'maat.learn.import': function (json) {
      var s = defaultLearner.importState(String(json == null ? '' : json));
      return 'imported learned state: generation ' + s.generation + ', ' + s.records +
        ' records, dictionary ' + s.dictionarySize + ' glyph codes, keeper 9';
    },
    'maat.learn.reset': function () {
      defaultLearner.reset();
      return 'learned state reset: 0 records, empty dictionary, keeper 9';
    }
  };
  var BUILTIN_SIGNATURES = [
    'maat.learn(record) -> learn one run/measurement/verdict record (program text, token sequence, or JSON object); returns records/patterns/dictionary counts, keeper 9',
    'maat.train([datasetJson]) -> one training generation (built-in sample set when no argument); returns generation + held-out accuracy vs untrained baseline + symbols saved, keeper 9',
    'maat.predict(context) -> next kernel/mode/sector by Markov prediction, e.g. maat.predict("photon.scan photon.denoise")',
    'maat.learn.predict(context) -> same as maat.predict',
    'maat.learn.encode(text) -> learned-dictionary glyph code (frequent patterns shortest codes, glyph form kept)',
    'maat.learn.decode(glyphs) -> exact original text; wrong dictionary or corruption refused',
    'maat.learn.score(choice, ...) -> simplification choices ranked by learned weights + success rate',
    'maat.learn.evaluate() -> held-out split accuracy/density vs untrained + majority baselines (sample set)',
    'maat.learn.corpus([records]) -> generate synthetic corpus (default 3000 records, thousands of events) and report held-out accuracy/density vs baselines; maat.train("corpus") trains on it',
    'maat.learn.stats() -> generation/records/patterns/dictionary/vocabulary, keeper 9',
    'maat.learn.export() -> learned state JSON (maat-learn/1, same as maat-learn.json)',
    'maat.learn.import(json) -> import learned state; tampered/keeper!=9 refused',
    'maat.learn.reset() -> clear learned state'
  ];

  return {
    createLearner: createLearner,
    defaultLearner: defaultLearner,
    SAMPLE_DATASET: SAMPLE_DATASET,
    generateCorpus: generateCorpus, corpusStats: corpusStats,
    KEEPER: KEEPER, CIRCUIT: CIRCUIT.slice(), GLYPHS: GLYPHS.slice(),
    VERDICTS: VERDICTS.slice(), STORAGE_KEY: STORAGE_KEY, FORMAT: FORMAT,
    MODEL_LABEL: MODEL_LABEL,
    BUILTINS: BUILTINS, BUILTIN_SIGNATURES: BUILTIN_SIGNATURES,
    // singleton convenience (coordinator builtins / panel call these)
    learn: function () { return defaultLearner.learn.apply(null, arguments); },
    train: function () { return defaultLearner.train.apply(null, arguments); },
    predict: function () { return defaultLearner.predict.apply(null, arguments); },
    evaluate: function () { return defaultLearner.evaluate.apply(null, arguments); },
    scoreChoices: function () { return defaultLearner.scoreChoices.apply(null, arguments); },
    bestChoice: function () { return defaultLearner.bestChoice.apply(null, arguments); },
    encode: function () { return defaultLearner.encode.apply(null, arguments); },
    encodeWithStats: function () { return defaultLearner.encodeWithStats.apply(null, arguments); },
    decode: function () { return defaultLearner.decode.apply(null, arguments); },
    dictionary: function () { return defaultLearner.dictionary(); },
    stats: function () { return defaultLearner.stats(); },
    history: function () { return defaultLearner.history(); },
    'export': function () { return defaultLearner.exportState(); },
    exportState: function () { return defaultLearner.exportState(); },
    'import': function (json) { return defaultLearner.importState(json); },
    importState: function (json) { return defaultLearner.importState(json); },
    reset: function () { return defaultLearner.reset(); },
    attachRodin: function (c) { return defaultLearner.attachRodin(c); }
  };
});
