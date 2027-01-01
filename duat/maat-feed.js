/* MAAT backend feed: new code + data for the self-loop, per Jawanza
   2027-01-01 "Feed the loop new code and data."
   Rotates PUBLIC material only, cursor persists across batches:
   - code: duat/*.js + duat/seed.maat + MAAT-TARGET-SPEC, chunked,
     pack/simplify measured per chunk, round-trip verified.
   - data: real repo corpus TRAIN records (group split by file in
     maat-corpus-report.json) + Maya trainer curriculum claims.
   Held-out separation: corpus TEST files are excluded from the code
   feed and test records are never trained on; they are evaluation only.
   Private exclusion by construction: only an explicit public allowlist
   is enumerated — private/, maat-human-private.html, theory/book/
   time-travel PDFs, essence archive, state/learner/corpus JSON,
   Maya index.html and 3D Forge one.html are never read.
   Every fed record carries source + verdict. Keeper 9. */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lang.js');

const ROOT = path.join(__dirname, '..');
const CHUNK_CHARS = 2400;
const CODE_CHUNKS_PER_BATCH = 6;
const DATA_RECORDS_PER_BATCH = 24;
const CURRICULUM_PER_BATCH = 2;
// Never feed these, even if they match the allowlist patterns.
const DENY = /(^|\/)(private|index\.html|one\.html|maat-human-private\.html)$|private|essence|time[-_ ]?travel|theory|\.pdf$|backend-(state|learner|chain|consciousness)|corpus|learner-repo/i;

function corpusSplit() {
  try {
    const r = JSON.parse(fs.readFileSync(path.join(__dirname, 'maat-corpus-report.json'), 'utf8'));
    return { trainFiles: new Set(r.split.trainFiles || []),
             testFiles: new Set(r.split.testFiles || []) };
  } catch (e) { return { trainFiles: new Set(), testFiles: new Set() }; }
}
// Public code sources, deterministic order. Held-out test files excluded
// so feeding can never leak the evaluation set into training.
function codeSources() {
  const { testFiles } = corpusSplit();
  const out = [];
  for (const name of fs.readdirSync(__dirname).sort()) {
    if (!/\.js$/.test(name)) continue;
    const rel = 'duat/' + name;
    if (DENY.test(rel) || testFiles.has(rel)) continue;
    out.push(rel);
  }
  for (const rel of ['duat/seed.maat', 'duat/MAAT-TARGET-SPEC.md']) {
    if (!DENY.test(rel) && !testFiles.has(rel) &&
        fs.existsSync(path.join(ROOT, rel))) out.push(rel);
  }
  return out;
}
function isPrivatePath(rel) { return DENY.test(String(rel)); }

// Flatten code sources into a deterministic chunk list (file, offset).
// File contents are read lazily per chunk; only lengths are scanned here
// via stat, chunk text is read on ingest.
function chunkIndex(sources) {
  const chunks = [];
  for (const rel of sources) {
    let size = 0;
    try { size = fs.statSync(path.join(ROOT, rel)).size; } catch (e) { continue; }
    const n = Math.max(1, Math.ceil(size / CHUNK_CHARS));
    for (let i = 0; i < n; i++) chunks.push({ source: rel, chunk: i, chunksInFile: n });
  }
  return chunks;
}
function readChunk(c) {
  const text = fs.readFileSync(path.join(ROOT, c.source), 'utf8');
  return text.slice(c.chunk * CHUNK_CHARS, (c.chunk + 1) * CHUNK_CHARS);
}
function corpusRecords() {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(__dirname, 'maat-corpus.json'), 'utf8'));
    const { trainFiles, testFiles } = corpusSplit();
    const train = [], test = [];
    for (const r of c.records || []) {
      if (testFiles.has(r.source)) test.push(r);
      else if (trainFiles.has(r.source)) train.push(r);
      // records from neither side are dropped: split stays exact
    }
    return { train, test };
  } catch (e) { return { train: [], test: [] }; }
}
function curriculumRecords() {
  try {
    const T = require('./maat-maya-trainer.js');
    return (T.CURRICULUM || []).map((u) => ({
      source: 'duat/maat-maya-trainer.js#curriculum/' + u.id,
      verdict: 'documented',
      label: 'Maya trainer curriculum: ' + u.title,
      program: [u.title, u.goal].concat(u.claims || []).join('\n')
    }));
  } catch (e) { return []; }
}
// Same token rule as maat-learn tokensOfProgram: dotted calls + mode
// keywords. Kept identical so real held-out accuracy is comparable to
// the corpus report's 16.47%.
const MODE_KEYWORDS = { circuit: 1, flip: 1, keeper: 1, loop: 1, mark: 1,
  rewind: 1, timeline: 1, window: 1, sequence: 1, vortex: 1 };
function tokensOf(text) {
  const out = [], re = /[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*/g;
  let m;
  while ((m = re.exec(String(text)))) {
    if (m[0].indexOf('.') >= 0 || MODE_KEYWORDS[m[0]]) out.push(m[0]);
  }
  return out;
}
// Honest held-out evaluation: predict next token on test records only.
// The learner must never have trained on these records/files.
function evaluateHeldOut(learner, testRecords) {
  let correct = 0, total = 0;
  for (const r of testRecords) {
    const seq = tokensOf(r.program || r.code || r.text || '');
    for (let p = 1; p < seq.length; p++) {
      if (learner.predict(seq.slice(Math.max(0, p - 2), p)).next === seq[p]) correct++;
      total++;
    }
  }
  return { records: testRecords.length, predictions: total, correct,
    accuracy: total ? Math.round((correct / total) * 10000) / 10000 : null,
    keeper: 9 };
}
function defaultCursor() {
  return { codeChunk: 0, dataRecord: 0, curriculum: 0, cycle: 0,
    recordsIngested: 0, chunksIngested: 0, batchesFed: 0 };
}
/* Ingest one batch worth of new material starting at cursor.
   Returns training records + measured chunk stats + next cursor.
   Pure rotation: same cursor in -> same material out. */
function ingest(cursorIn, opts) {
  opts = opts || {};
  const cursor = Object.assign(defaultCursor(), cursorIn || {});
  const sources = codeSources();
  const chunks = chunkIndex(sources);
  const { train, test } = corpusRecords();
  const curriculum = curriculumRecords();
  const records = [], chunkStats = [];
  let symbolsBefore = 0, symbolsAfter = 0, roundTripsOk = 0;
  const nCode = opts.codeChunks || CODE_CHUNKS_PER_BATCH;
  for (let i = 0; i < nCode && chunks.length; i++) {
    const idx = (cursor.codeChunk + i) % chunks.length;
    const c = chunks[idx];
    const text = readChunk(c);
    const pack = L.maatPackWithStats(text);
    const roundTrip = L.maatUnpack(pack.code) === text;
    if (roundTrip) roundTripsOk++;
    symbolsBefore += text.length;
    symbolsAfter += pack.glyphs;
    chunkStats.push({ source: c.source, chunk: c.chunk,
      chunksInFile: c.chunksInFile, symbolsBefore: text.length,
      symbolsAfter: pack.glyphs, mode: pack.mode,
      densityBitsPerGlyph: pack.glyphs
        ? Math.round((pack.origBytes * 8 / pack.glyphs) * 100) / 100 : null,
      roundTrip, verdict: 'documented', keeper: 9 });
    records.push({ source: c.source, verdict: 'documented',
      label: 'fed code ' + c.source + ' chunk ' + c.chunk, program: text });
  }
  const nextCode = chunks.length ? (cursor.codeChunk + nCode) % chunks.length : 0;
  const wrapped = chunks.length && cursor.codeChunk + nCode >= chunks.length;
  const nData = opts.dataRecords || DATA_RECORDS_PER_BATCH;
  const dataSources = [];
  for (let i = 0; i < nData && train.length; i++) {
    const r = train[(cursor.dataRecord + i) % train.length];
    records.push(r);
    if (!dataSources.includes(r.source)) dataSources.push(r.source);
  }
  const currSources = [];
  for (let i = 0; i < CURRICULUM_PER_BATCH && curriculum.length; i++) {
    const r = curriculum[(cursor.curriculum + i) % curriculum.length];
    records.push(r);
    currSources.push(r.source);
  }
  const nextCursor = {
    codeChunk: nextCode,
    dataRecord: train.length ? (cursor.dataRecord + nData) % train.length : 0,
    curriculum: curriculum.length
      ? (cursor.curriculum + CURRICULUM_PER_BATCH) % curriculum.length : 0,
    cycle: cursor.cycle + (wrapped ? 1 : 0),
    recordsIngested: cursor.recordsIngested + records.length,
    chunksIngested: cursor.chunksIngested + chunkStats.length,
    batchesFed: cursor.batchesFed + 1
  };
  return {
    records, chunkStats, dataSources, curriculumSources: currSources,
    testRecords: test, // evaluation only, never in records
    symbolsBefore, symbolsAfter, roundTripsOk,
    densityBitsPerGlyph: symbolsAfter
      ? Math.round((symbolsBefore * 8 / symbolsAfter) * 100) / 100 : null,
    totals: { codeSources: sources.length, codeChunks: chunks.length,
      trainRecords: train.length, testRecords: test.length,
      curriculumRecords: curriculum.length },
    cursorBefore: cursor, cursor: nextCursor, keeper: 9
  };
}
module.exports = { ingest, codeSources, chunkIndex, corpusRecords,
  curriculumRecords, evaluateHeldOut, tokensOf, isPrivatePath,
  defaultCursor, CHUNK_CHARS, CODE_CHUNKS_PER_BATCH,
  DATA_RECORDS_PER_BATCH, KEEPER: 9 };
