#!/usr/bin/env node
/* maat-corpus-build.js — fresh MAAT learner corpus from this repo's own
   code/docs, honest held-out evaluation, no leakage.
   Jawanza Charles, Superconductor 3D LLC. One code: MAAT. Keeper 9.

   Run: node duat/maat-corpus-build.js [--seed 9] [--test-ratio 0.2]

   What it does:
   1. Reads repo code/docs as training text (duat/*.js|md|c|h|html,
      seed.maat, top-level *.md/*.html). Excluded on purpose:
      duat/lang.js + vortex.html (concurrent edits in flight),
      index.html / one.html (Maya / 3D Forge, untouched),
      CONVERSATION_TRANSCRIPT.md (transcript, not code/docs),
      generated JSON/state, this script's own outputs.
   2. Chunks each file into non-overlapping ~1000-char records at line
      boundaries; keeps records with >=4 kernel/mode tokens (the same
      token definition maat-learn.js uses: dotted calls + vortex/time
      keywords). Exact + whitespace-normalized duplicate chunks are
      dropped globally BEFORE splitting (counted in the report).
   3. Splits by SOURCE FILE (group split, seeded): no file contributes
      records to both train and test, so near-duplicate chunks from one
      file cannot leak across the split. This is stricter than
      maat-learn evaluate()'s per-record shuffle, which is why the
      scoring here is done manually with the same next-token protocol
      (context = up to 2 previous tokens).
   4. Trains a fresh learner on the train split only; scores next-token
      accuracy on the held-out test split vs the untrained baseline
      (circuit successor / keeper) and the train majority-token
      baseline; measures held-out compression + round-trip.
   5. Also re-measures the built-in synthetic corpus in the same run
      for an apples-to-apples "before" number.
   6. Writes:
        duat/maat-corpus.json        records {source, split, verdict, program}
        duat/maat-corpus-report.json full measured report
        duat/maat-learner-repo.json  exported learner state trained on
                                     the TRAIN split only (test stays
                                     truly held out for future checks)
   No deploy. Nothing here touches Maya, one.html, vortex.html, lang.js,
   or the backend learner state. Statistical pattern learning only —
   not consciousness, not AGI, proves nothing about the physical core. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const L = require('./maat-learn.js');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
function argVal(name, dflt) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] != null ? Number(args[i + 1]) : dflt;
}
const SEED = argVal('--seed', 9);
const TEST_RATIO = argVal('--test-ratio', 0.2);
const CHUNK_CHARS = 1000;
const MAX_CHUNKS_PER_FILE = 80; // one huge file must not dominate the corpus
const MIN_TOKENS = 4;

function seededRandom(seed) {
  let s = (seed >>> 0) || 9;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
// Same token definition as maat-learn.js tokensOfProgram (not exported).
const MODE_KEYWORDS = { circuit: 1, flip: 1, keeper: 1, loop: 1, mark: 1,
                        rewind: 1, timeline: 1, window: 1, sequence: 1, vortex: 1 };
function tokensOf(src) {
  const out = [], re = /[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*/g;
  let m;
  while ((m = re.exec(String(src)))) {
    if (m[0].indexOf('.') >= 0 || MODE_KEYWORDS[m[0]]) out.push(m[0]);
  }
  return out;
}

// ---- 1. collect source files ----
const EXCLUDE = new Set([
  'duat/lang.js', 'vortex.html', 'index.html', 'one.html',
  'CONVERSATION_TRANSCRIPT.md',
]);
function collect(dir, relBase, exts) {
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const rel = relBase ? relBase + '/' + name : name;
    if (EXCLUDE.has(rel)) continue;
    if (/^maat-corpus/.test(name) || /^maat-learner-repo/.test(name)) continue;
    if (/^index-/.test(name) || /^maya-/.test(name)) continue; // Maya variants/backups
    const full = path.join(dir, name);
    if (!fs.statSync(full).isFile()) continue;
    if (exts.includes(path.extname(name))) out.push(rel);
  }
  return out;
}
const sources = [
  ...collect(__dirname, 'duat', ['.js', '.md', '.c', '.h', '.html', '.maat']),
  ...collect(ROOT, '', ['.md', '.html']),
].sort();

// ---- 2. chunk + dedupe (before any split) ----
const seen = new Set();
let droppedDup = 0, droppedThin = 0, cappedChunks = 0;
const byFile = new Map(); // rel -> [record]
for (const rel of sources) {
  const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const lines = text.split('\n');
  const chunks = [];
  let buf = '';
  for (const line of lines) {
    if (buf && buf.length + line.length + 1 > CHUNK_CHARS) { chunks.push(buf); buf = ''; }
    buf += (buf ? '\n' : '') + line;
  }
  if (buf.trim()) chunks.push(buf);
  const kept = [];
  for (const chunk of chunks) {
    if (kept.length >= MAX_CHUNKS_PER_FILE) { cappedChunks++; continue; }
    if (tokensOf(chunk).length < MIN_TOKENS) { droppedThin++; continue; }
    const norm = chunk.replace(/\s+/g, ' ').trim();
    const hash = crypto.createHash('sha256').update(norm).digest('hex');
    if (seen.has(hash)) { droppedDup++; continue; }
    seen.add(hash);
    kept.push({ source: rel, verdict: 'documented', label: 'repo ' + rel, program: chunk });
  }
  if (kept.length) byFile.set(rel, kept);
}
const allRecords = [...byFile.values()].flat();
const totalTokens = allRecords.reduce((n, r) => n + tokensOf(r.program).length, 0);

// ---- 3. group split by source file (seeded, no file on both sides) ----
const rand = seededRandom(SEED);
const files = [...byFile.keys()];
for (let i = files.length - 1; i > 0; i--) {
  const j = Math.floor(rand() * (i + 1));
  [files[i], files[j]] = [files[j], files[i]];
}
const testTarget = Math.round(allRecords.length * TEST_RATIO);
const testFiles = [], trainFiles = [];
let testCount = 0;
for (const f of files) {
  if (testCount < testTarget) { testFiles.push(f); testCount += byFile.get(f).length; }
  else trainFiles.push(f);
}
const trainSet = trainFiles.flatMap(f => byFile.get(f).map(r => ({ ...r, split: 'train' })));
const testSet = testFiles.flatMap(f => byFile.get(f).map(r => ({ ...r, split: 'test' })));
// Leakage guard: assert disjoint sources + no shared chunk hash across split.
const trainHashes = new Set(trainSet.map(r =>
  crypto.createHash('sha256').update(r.program.replace(/\s+/g, ' ').trim()).digest('hex')));
const leaked = testSet.filter(r =>
  trainHashes.has(crypto.createHash('sha256').update(r.program.replace(/\s+/g, ' ').trim()).digest('hex')));
if (leaked.length) throw new Error('LEAKAGE: ' + leaked.length + ' test chunks duplicate train chunks');
if (trainFiles.some(f => testFiles.includes(f))) throw new Error('LEAKAGE: file on both sides');

// ---- 4. train on train split only; score held-out test ----
const learner = L.createLearner({ persist: false, localStorage: false });
learner.train(trainSet);
const baseline = L.createLearner({ persist: false, localStorage: false });
const unigrams = learner.state().unigrams;
let majority = null, majorityCount = -1;
for (const [tok, c] of Object.entries(unigrams)) {
  if (c > majorityCount) { majorityCount = c; majority = tok; }
}
const pred = { trained: 0, baseline: 0, majority: 0, total: 0 };
const comp = { origBytes: 0, trainedGlyphs: 0, plainGlyphs: 0, dictionaryUses: 0, roundTrip: true };
for (const record of testSet) {
  const seq = tokensOf(record.program);
  for (let p = 1; p < seq.length; p++) {
    const ctx = seq.slice(Math.max(0, p - 2), p);
    if (learner.predict(ctx).next === seq[p]) pred.trained++;
    if (baseline.predict(ctx).next === seq[p]) pred.baseline++;
    if (majority === seq[p]) pred.majority++;
    pred.total++;
  }
  const enc = learner.encodeWithStats(record.program);
  comp.origBytes += enc.origBytes;
  comp.trainedGlyphs += enc.glyphs;
  comp.plainGlyphs += enc.plainGlyphs;
  comp.dictionaryUses += enc.dictionaryUses;
  if (learner.decode(enc.code) !== record.program) comp.roundTrip = false;
}
const codebookGlyphs = learner.encodeWithStats('').codebookGlyphs;
const acc = c => pred.total ? Math.round(10000 * c / pred.total) / 10000 : 0;

// ---- 4b. split-seed robustness (accuracy only, same group protocol) ----
// Which files land in test swings the number a lot; report it, don't hide it.
function accuracyForSeed(seed) {
  const r = seededRandom(seed);
  const fs2 = [...byFile.keys()];
  for (let i = fs2.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [fs2[i], fs2[j]] = [fs2[j], fs2[i]];
  }
  let tc = 0; const teF = [], trF = [];
  for (const f of fs2) {
    if (tc < testTarget) { teF.push(f); tc += byFile.get(f).length; } else trF.push(f);
  }
  const l2 = L.createLearner({ persist: false, localStorage: false });
  l2.train(trF.flatMap(f => byFile.get(f)));
  let c = 0, t = 0;
  for (const rec of teF.flatMap(f => byFile.get(f))) {
    const q = tokensOf(rec.program);
    for (let i2 = 1; i2 < q.length; i2++) {
      if (l2.predict(q.slice(Math.max(0, i2 - 2), i2)).next === q[i2]) c++;
      t++;
    }
  }
  return { seed, trainRecords: trF.reduce((n, f) => n + byFile.get(f).length, 0),
           testRecords: teF.reduce((n, f) => n + byFile.get(f).length, 0),
           predictions: t, accuracy: t ? Math.round(10000 * c / t) / 10000 : 0 };
}
const robustness = [accuracyForSeed(42), accuracyForSeed(2027)];

// ---- 5. synthetic "before" number, same run, same protocol ----
const synth = L.createLearner({ persist: false, localStorage: false });
const synthEv = synth.evaluate(L.generateCorpus({ records: 3000 }),
  { testRatio: 0.2, seed: 9 });

// ---- 6. write outputs ----
const report = {
  keeper: 9,
  generatedFrom: 'repo code/docs in ~/workspace/maya-ai (see excluded list)',
  excluded: [...EXCLUDE, 'index-*.html', 'maya-*.html', 'generated JSON/state',
             'duat/maat-corpus* outputs'],
  seed: SEED, testRatio: TEST_RATIO, chunkChars: CHUNK_CHARS,
  maxChunksPerFile: MAX_CHUNKS_PER_FILE, minTokens: MIN_TOKENS,
  corpus: {
    sourceFiles: byFile.size,
    records: allRecords.length,
    tokens: totalTokens,
    chars: allRecords.reduce((n, r) => n + r.program.length, 0),
    droppedDuplicateChunks: droppedDup,
    droppedThinChunks: droppedThin,
    cappedChunks,
  },
  split: {
    method: 'group split by source file (no file on both sides), dedupe before split',
    trainRecords: trainSet.length, testRecords: testSet.length,
    trainFiles: trainFiles.sort(), testFiles: testFiles.sort(),
    leakedChunks: 0,
  },
  heldOut: {
    predictions: pred.total,
    trainedAccuracy: acc(pred.trained),
    untrainedBaselineAccuracy: acc(pred.baseline),
    majorityBaselineAccuracy: acc(pred.majority),
    majorityToken: majority,
    compression: {
      ...comp, codebookGlyphs,
      symbolsSavedVsPlainGlyph: comp.plainGlyphs - comp.trainedGlyphs,
      netSymbolsSavedIncludingCodebook:
        comp.plainGlyphs - comp.trainedGlyphs - codebookGlyphs,
      densityGainPct: comp.plainGlyphs
        ? Math.round(10000 * (comp.plainGlyphs - comp.trainedGlyphs) / comp.plainGlyphs) / 100
        : 0,
    },
    dictionarySize: learner.dictionary().length,
    topPatterns: learner.dictionary().slice(0, 8)
      .map(d => ({ pattern: d.pattern, glyphs: d.glyphs, count: d.count })),
    learnerStats: (() => { const s = learner.stats();
      return { records: s.records, tokens: s.tokens, vocabulary: s.vocabulary,
               patterns: s.patterns, dictionarySize: s.dictionarySize }; })(),
  },
  splitSeedRobustness: robustness,
  syntheticBefore: {
    note: 'built-in generateCorpus(3000), per-record shuffle split (evaluate())',
    split: synthEv.split,
    trainedAccuracy: synthEv.prediction.trained.accuracy,
    untrainedBaselineAccuracy: synthEv.prediction.baseline.accuracy,
    majorityBaselineAccuracy: synthEv.prediction.majorityBaseline.accuracy,
  },
  model: 'statistical pattern learning (weighted dictionary + Markov prediction); ' +
         'not consciousness, not AGI; proves nothing about the physical core (Gate One first)',
  note: 'Repo-corpus accuracy is NOT comparable head-to-head with the synthetic ' +
        'number: different data (real code/docs vs templated synthetic sequences), ' +
        'stricter file-grouped split, far larger vocabulary. Reported as measured.',
};
fs.writeFileSync(path.join(__dirname, 'maat-corpus.json'),
  JSON.stringify({ keeper: 9, seed: SEED, records: [...trainSet, ...testSet] }, null, 1));
fs.writeFileSync(path.join(__dirname, 'maat-corpus-report.json'),
  JSON.stringify(report, null, 1));
fs.writeFileSync(path.join(__dirname, 'maat-learner-repo.json'), learner.exportState());

const pct = x => (100 * x).toFixed(2) + '%';
console.log('corpus: ' + report.corpus.records + ' records, ' + report.corpus.tokens +
  ' tokens, ' + report.corpus.sourceFiles + ' source files (' +
  droppedDup + ' dup + ' + droppedThin + ' thin chunks dropped, ' + cappedChunks + ' capped)');
console.log('split (by file): train ' + trainSet.length + ' records / ' + trainFiles.length +
  ' files, test ' + testSet.length + ' records / ' + testFiles.length + ' files, leaked 0');
console.log('held-out repo accuracy: ' + pct(acc(pred.trained)) + ' (' + pred.trained + '/' +
  pred.total + ') vs untrained ' + pct(acc(pred.baseline)) + ' vs majority ' +
  pct(acc(pred.majority)) + ' (' + majority + ')');
console.log('held-out compression: saved ' + report.heldOut.compression.symbolsSavedVsPlainGlyph +
  ' of ' + comp.plainGlyphs + ' plain glyphs (' +
  report.heldOut.compression.densityGainPct + '%), net of codebook ' +
  report.heldOut.compression.netSymbolsSavedIncludingCodebook +
  ', roundTrip ' + comp.roundTrip);
console.log('split-seed robustness: ' + robustness.map(r =>
  'seed ' + r.seed + ' ' + pct(r.accuracy)).join(', '));
console.log('synthetic before (same run): ' + pct(synthEv.prediction.trained.accuracy) +
  ' vs untrained ' + pct(synthEv.prediction.baseline.accuracy));
console.log('wrote duat/maat-corpus.json, duat/maat-corpus-report.json, duat/maat-learner-repo.json (train-split only)');
