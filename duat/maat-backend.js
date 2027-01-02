#!/usr/bin/env node
/* MAAT autonomous backend loop.
   Batch size doubles like vortex math each scheduled run:
   500 -> 1000 -> 2000 -> 4000 -> 5000 cap (time guard 110s can cap
   the next batch at what actually completed). Control override wins:
   pause/target/eco/env batch, a changed control batchSize (reset),
   or doubling:false (fixed batch) all take precedence; paused and
   target-reached runs hold nextBatch without doubling.
   Each scheduled run: load state, run program, simplify a batch of
   generations, train learning weights, run the consciousness loop
   (10 generations per 500-generation batch, scaled to the actual batch,
   0 when paused), measure workspace coupling, anchor chain blocks,
   write phone-light state, exit cleanly.
   Consciousness verdict stays UNPROVEN unless every frozen pre-registered
   threshold passes held-out; progress/coupling reported honestly.
   Glyph kept. Original preserved in chain. Keeper 9. */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lang.js');
const ML = require('./maat-learn.js');
const MC = require('./maat-chain.js');
const MCon = require('./maat-consciousness.js');
const MWS = require('./maat-workspace.js');
const MF = require('./maat-feed.js'); // rotating new code+data feed (public only)
const MA = require('./maat-anomaly.js'); // anomaly claim scoring in the ONE loop
const MFIRST = require('./maat-first-ai.js'); // ELIZA + Logic + Baby in the ONE loop
const MFORUM = require('./maat-forum-loop.js'); // forum pages INTO MAAT in the ONE loop
const MDOUBLE = require('./maat-doubler.js'); // compact infinite doubling + smarter stack in the ONE loop
const MSEED = require('./maat-seed-grammar.js'); // seed+grammar regeneration summary in the ONE loop
const MHYBRID = require('./maat-hybrid.js'); // hybrid encode+double + seed+grammar summary in the ONE loop
const MHYBRID2 = require('./maat-hybrid2.js'); // context-mixing hybrid2 summary in the ONE loop
const MQ2 = require('./maat-quantum2.js'); // quantum2 simulation summary in the ONE loop
const MOS = require('./maat-one-system.js'); // one-system glyph bus in the ONE loop
const MSEARCH = require('./maat-search-loop.js'); // rotating public search counts in the ONE loop

const STATE = process.env.MAAT_BACKEND_STATE || path.join(__dirname, '..', 'maat-backend-state.json');
const LOCK = STATE + '.lock';
const LEARNER_FILE = process.env.MAAT_BACKEND_LEARNER || path.join(__dirname, 'maat-backend-learner.json'); // internal, not deployed
const CHAIN_FILE = process.env.MAAT_BACKEND_CHAIN || path.join(__dirname, 'maat-backend-chain.json'); // internal, not deployed (keeps public state phone-light)
const REAL_LEARNER_FILE = process.env.MAAT_BACKEND_REAL_LEARNER ||
  (process.env.MAAT_BACKEND_STATE
    ? path.join(path.dirname(STATE), 'maat-backend-real-learner.json')
    : path.join(__dirname, 'maat-backend-real-learner.json')); // internal, real-data learner
const CONSCIOUSNESS_FILE = process.env.MAAT_BACKEND_CONSCIOUSNESS ||
  path.join(__dirname, 'maat-backend-consciousness.json'); // internal, not deployed (self-model weights)
const FORUM_FILE = process.env.MAAT_FORUM_LOOP_STATE ||
  (process.env.MAAT_BACKEND_STATE
    ? path.join(path.dirname(STATE), 'maat-forum-loop-state.json')
    : path.join(__dirname, 'maat-forum-loop-state.json')); // internal, page text not deployed; public state counts only
const SEARCH_FILE = process.env.MAAT_SEARCH_LOOP_STATE ||
  (process.env.MAAT_BACKEND_STATE
    ? path.join(path.dirname(STATE), 'maat-search-loop-state.json')
    : path.join(__dirname, 'maat-search-loop-state.json')); // internal; public state counts only
function loadSearchSummary() {
  // Rotating public search (maat-search-run.js capped batches) feeds
  // counts into the ONE loop; backend itself fetches nothing.
  try {
    const st = JSON.parse(fs.readFileSync(SEARCH_FILE, 'utf8'));
    if (st && Array.isArray(st.claims)) return MSEARCH.summary(st);
  } catch (e) {}
  return MSEARCH.summary(MSEARCH.createState());
}
function loadForumSummary() {
  // Forum page information ingested INTO MAAT (manual/API-ready ingest
  // writes this internal state). Backend reads counts only; outbound
  // post stays MAAT code/glyph notebook link only. Missing = prepared.
  try {
    const st = JSON.parse(fs.readFileSync(FORUM_FILE, 'utf8'));
    if (st && Array.isArray(st.forums) && Array.isArray(st.claims)) return MFORUM.summary(st);
  } catch (e) {}
  return MFORUM.summary(MFORUM.createState());
}
const CONSCIOUSNESS_PER_500 = 10; // consciousness generations per 500-generation batch, scaled
const CONTROL_FILE = process.env.MAAT_BACKEND_CONTROL ||
  path.join(__dirname, '..', 'maat-backend-control.json');
// Site control intent (maat-backend-control.json, written by the Backend
// Control panel on vortex.html and deployed with the site). Read fresh
// every run: enabled=false pauses (0 generations), batchSize sets the
// batch, generationsTarget caps total generation, mode eco caps the
// batch at 50. Env MAAT_BACKEND_GENERATIONS still overrides batchSize
// for tests/ops. Invalid/missing control file = defaults, never a crash.
function loadControl() {
  const ctl = { enabled: true, batchSize: 500, generationsTarget: null,
    mode: 'normal', doubling: true, envOverride: false,
    source: 'default', error: null };
  try {
    const raw = JSON.parse(fs.readFileSync(CONTROL_FILE, 'utf8'));
    ctl.source = 'maat-backend-control.json';
    if (raw.enabled === false) ctl.enabled = false;
    const b = parseInt(raw.batchSize, 10);
    if (b > 0) ctl.batchSize = Math.max(1, Math.min(5000, b));
    const t = parseInt(raw.generationsTarget, 10);
    if (t > 0) ctl.generationsTarget = t;
    if (['normal', 'fast', 'eco'].includes(raw.mode)) ctl.mode = raw.mode;
    if (raw.doubling === false) ctl.doubling = false; // fixed-batch override
    if (raw.updatedAt) ctl.updatedAt = String(raw.updatedAt);
  } catch (e) {
    if (e.code !== 'ENOENT') { ctl.source = 'default (control file unreadable)'; ctl.error = String(e.message || e); }
  }
  if (process.env.MAAT_BACKEND_GENERATIONS) {
    ctl.batchSize = Math.max(1, Math.min(5000,
      parseInt(process.env.MAAT_BACKEND_GENERATIONS, 10) || ctl.batchSize));
    ctl.envOverride = true;
    ctl.source += ' + env batch override';
  }
  if (ctl.mode === 'eco') ctl.batchSize = Math.min(ctl.batchSize, 50);
  return ctl;
}
const CONTROL = loadControl();
const BATCH_CAP = 5000;
// Vortex doubling plan for this run. Precedence (control override wins):
// env batch > doubling:false fixed batch > changed control batchSize/mode
// (reset seed) > state nextBatch from the previous run > control seed.
// Eco caps the effective batch at 50 and holds doubling.
function planBatch(prev) {
  const prevNext = prev && (parseInt(prev.nextBatch, 10) ||
    (prev.doubling && parseInt(prev.doubling.nextBatch, 10)));
  const prevCtl = prev && prev.control;
  const controlChanged = !!(prevCtl &&
    (prevCtl.batchSize !== CONTROL.batchSize || prevCtl.mode !== CONTROL.mode));
  let batch, source;
  if (CONTROL.envOverride) { batch = CONTROL.batchSize; source = 'env override'; }
  else if (!CONTROL.doubling) { batch = CONTROL.batchSize; source = 'control doubling:false fixed batch'; }
  else if (controlChanged) { batch = CONTROL.batchSize; source = 'control batchSize changed, doubling reset to seed'; }
  else if (prevNext > 0) { batch = Math.min(BATCH_CAP, prevNext); source = 'state nextBatch (doubled)'; }
  else { batch = CONTROL.batchSize; source = 'control seed'; }
  if (CONTROL.mode === 'eco') batch = Math.min(batch, 50);
  return { batch, source, prevNext: prevNext > 0 ? prevNext : null, controlChanged };
}
function doublingRecord(plan, nextBatch, heldReason, cappedByTimeGuard) {
  return {
    enabled: CONTROL.doubling && !CONTROL.envOverride && CONTROL.mode !== 'eco',
    factor: 2, cap: BATCH_CAP,
    sequence: '500->1000->2000->4000->5000 cap',
    baseBatch: CONTROL.batchSize, currentBatch: plan.batch, nextBatch,
    source: plan.source, controlOverride: plan.source !== 'state nextBatch (doubled)' &&
      plan.source !== 'control seed',
    cappedByCap: nextBatch >= BATCH_CAP && plan.batch * 2 > BATCH_CAP,
    cappedByTimeGuard: !!cappedByTimeGuard,
    heldReason: heldReason || null, keeper: 9
  };
}
// Hard batch-time guard: stop starting new generations once the batch has
// run this long (default 110s, under the 120s ceiling) and report the
// actual generations completed instead of overrunning the schedule.
const BATCH_TIME_LIMIT_MS = Math.max(1000, Math.min(115000,
  parseInt(process.env.MAAT_BACKEND_TIME_LIMIT_MS || '110000', 10) || 110000));
const HISTORY_CAP = 200;
const GENESIS_PROGRAM = [
  'let x = 2 + 3;',
  'let y = x * 1;',
  'print y + 0;',
  'print 1; print 2; print 4; print 8; print 7; print 5;',
  'print rodin.keeper();',
  'print keeper;'
].join('\n');

function acquireLock() {
  try {
    const st = fs.statSync(LOCK);
    if (Date.now() - st.mtimeMs > 10 * 60 * 1000) fs.unlinkSync(LOCK); // stale
  } catch (e) { /* no lock */ }
  const fd = fs.openSync(LOCK, 'wx'); // throws if another run holds it
  fs.writeFileSync(fd, String(process.pid));
  return fd;
}
function releaseLock(fd) {
  try { fs.closeSync(fd); } catch (e) {}
  try { fs.unlinkSync(LOCK); } catch (e) {}
}
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); }
  catch (e) { return null; }
}
function writeState(state) {
  const tmp = STATE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state) + '\n'); // compact: phone-light (<50KB with 200-entry history)
  fs.renameSync(tmp, STATE); // atomic
}
function prevHistory(prev) {
  return prev && Array.isArray(prev.history) ? prev.history.slice(-HISTORY_CAP) : [];
}
function pushHistory(prev, entry) {
  const history = prevHistory(prev);
  history.push(entry);
  return history.slice(-HISTORY_CAP);
}
// Consciousness generations scale with the actual batch: 10 per 500
// (500->10, 1000->20, eco 50->1), 0 when paused/target-reached.
function consciousnessTarget(batchGenerations) {
  if (!batchGenerations || batchGenerations <= 0) return 0;
  return Math.max(1, Math.min(100,
    Math.round(batchGenerations * CONSCIOUSNESS_PER_500 / 500)));
}
// Phone-light consciousness summary for the public state (~1.2KB):
// progress, verdict, scores vs frozen thresholds, workspace coupling.
function consciousnessSummary(prev, generationsThisRun, runMs, extra) {
  const base = (prev && prev.consciousness) || null;
  if (!extra || !extra.final) {
    // Paused / target-reached / not run: hold prior progress, run exactly 0.
    return Object.assign({}, base || {
      generation: 0, progressPct: null, allPass: false,
      overall: 'UNPROVEN - consciousness not confirmed; loop not run yet',
      qualia: 'unfalsifiable by this battery', scores: null, verdicts: null,
      thresholds: Object.assign({}, MCon.THRESHOLDS), thresholdsFrozen: true,
      coupling: null, workspaceBroadcast: null, chainAnchor: null,
      label: MCon.MODEL_LABEL
    }, { generationsThisRun: 0, generationsTargetThisRun: 0,
      runMs: 0, keeper: 9 });
  }
  const f = extra.final, d = f.integrationDetail;
  return {
    generation: f.generation,
    generationsThisRun,
    generationsTargetThisRun: extra.target,
    progressPct: f.progressPct, allPass: f.allPass, overall: f.overall,
    qualia: f.qualia, scores: f.scores, verdicts: f.verdicts,
    thresholds: Object.assign({}, MCon.THRESHOLDS), // frozen in code, copied for display
    thresholdsFrozen: Object.isFrozen(MCon.THRESHOLDS),
    coupling: (d && typeof d.workspaceMI === 'number') ? {
      isolatedMI: d.isolatedMI, workspaceMI: d.workspaceMI, delta: d.delta,
      score: d.score, modules: d.modules, pairs: d.pairs, steps: d.steps,
      verdict: d.verdict, label: d.label, keeper: 9
    } : null,
    workspaceBroadcast: extra.broadcast || null,
    chainAnchor: extra.chainAnchor || null,
    runMs, label: MCon.MODEL_LABEL, keeper: 9
  };
}

function main() {
  let lockFd;
  try { lockFd = acquireLock(); }
  catch (e) { console.log('maat-backend: another run holds the lock, skipping'); return 0; }
  const batchStartedAt = performance.now();
  const prev = loadState();
  let generation = prev && prev.generation ? prev.generation : 0;
  let program = (prev && prev.program) || GENESIS_PROGRAM;
  const original = (prev && prev.original) || GENESIS_PROGRAM;
  let history = prevHistory(prev);
  let accuracy = prev ? prev.accuracy : null;
  let status = 'simplifying', equivalent = true, outAfter = null, block = null;
  let symbolsBefore = program.length;
  const plan = planBatch(prev);
  const GENERATIONS_PER_RUN = plan.batch;
  const targetReached = CONTROL.generationsTarget != null && generation >= CONTROL.generationsTarget;
  if (!CONTROL.enabled || targetReached) {
    // Site control obeyed: paused (or generation target reached) advances
    // exactly 0 generations and reports it; state/history/chain preserved.
    const status = !CONTROL.enabled ? 'paused' : 'target-reached';
    const runMs = Math.round((performance.now() - batchStartedAt) * 10) / 10;
    const timestamp = new Date().toISOString();
    writeState(Object.assign({}, prev || {}, {
      format: 'maat-backend/1', status, generation,
      symbolsBefore, symbols: program.length, runMs,
      generationsPerRun: 0, generationsTargetPerRun: GENERATIONS_PER_RUN,
      nextBatch: GENERATIONS_PER_RUN, // held, not doubled, while paused/target
      doubling: doublingRecord(plan, GENERATIONS_PER_RUN, status, false),
      earlyStopped: false, accuracy, keeper: 9,
      history: pushHistory(prev, { timestamp, generation, symbols: program.length,
        runMs, accuracy, status, keeper: 9 }),
      glyphs: (prev && prev.glyphs) || L.maatEncode(program),
      program, original,
      consciousness: consciousnessSummary(prev, 0, 0, null), // 0 when paused
      feed: Object.assign({}, (prev && prev.feed) || { cursor: MF.defaultCursor() },
        { ingestedThisRun: 0, heldReason: status, keeper: 9 }), // paused ingests nothing
      anomaly: Object.assign({}, (prev && prev.anomaly) || MA.scoreRegistry({}),
        { scoredThisRun: 0, heldReason: status, keeper: 9 }), // paused scores nothing, verdicts held
      forum: Object.assign({}, (prev && prev.forum) || loadForumSummary(),
        { ingestedThisRun: 0, heldReason: status, keeper: 9 }), // paused ingests nothing
      doubler: Object.assign({}, (prev && prev.doubler) || { keeper: 9 },
        { ranThisRun: false, heldReason: status, keeper: 9 }), // paused/target: doubler held
      seedGrammar: Object.assign({}, (prev && prev.seedGrammar) || { keeper: 9 },
        { ranThisRun: false, heldReason: status, keeper: 9 }), // paused/target: seed+grammar held
      hybrid: Object.assign({}, (prev && prev.hybrid) || { keeper: 9 },
        { ranThisRun: false, heldReason: status, keeper: 9 }), // paused/target: hybrid held
      hybrid2: Object.assign({}, (prev && prev.hybrid2) || { keeper: 9 },
        { ranThisRun: false, heldReason: status, keeper: 9 }), // paused/target: hybrid2 held
      quantum2: Object.assign({}, (prev && prev.quantum2) || { keeper: 9 },
        { ranThisRun: false, heldReason: status, keeper: 9 }), // paused/target: quantum2 held
      oneSystem: Object.assign({}, (prev && prev.oneSystem) || { keeper: 9 },
        { ranThisRun: false, heldReason: status, keeper: 9 }), // paused/target: one-system held
      search: Object.assign({}, (prev && prev.search) || loadSearchSummary(),
        { ranThisRun: false, heldReason: status, keeper: 9 }), // paused/target: search held
      oneLoop: Object.assign({}, (prev && prev.oneLoop) || { generation, keeper: 9 },
        { ranThisRun: false, heldReason: status, keeper: 9 }),
      control: CONTROL, controlApplied: status,
      verdict: 'documented', timestamp
    }));
    console.log('maat-backend ' + status + ' by site control (' + CONTROL.source +
      '): 0 generations, 0 consciousness generations, 0 feed records ingested, gen ' + generation +
      ' held, nextBatch ' + GENERATIONS_PER_RUN + ' held (not doubled), keeper 9');
    releaseLock(lockFd);
    return 0;
  }
  try {
    /* One-time loads cached across the whole batch: learner, chain, corpus.
       Per generation after the first: incremental training on a rotating
       5-record slice + cached equivalence for an unchanged program, so
       per-generation runMs drops sharply versus reloading/retraining all. */
    const learner = ML.createLearner({ persist: false, localStorage: false });
    try { learner.importState(fs.readFileSync(LEARNER_FILE, 'utf8')); } catch (e) {}
    const corpus = ML.generateCorpus(300, 9);
    const chain = MC.createChain({ localStorage: false, deferPersist: true }); // batch write once below
    let chainJson = null;
    try { chainJson = fs.readFileSync(CHAIN_FILE, 'utf8'); } catch (e) {}
    if (!chainJson && prev && prev.chainExport) chainJson = prev.chainExport;
    if (chainJson) { try { chain.import(chainJson); } catch (e) {} }
    if (generation === 0) chain.add({ kind: 'genesis', original }, 'record', 'genesis', { verdict: 'documented' });
    const equivCache = new Map(); // program -> {simplified, equivalent, output}
    let firstRunMs = null, lastRunMs = null;
    let generationsThisRun = 0, earlyStopped = false;
    const batchCap = CONTROL.generationsTarget != null
      ? Math.max(0, Math.min(GENERATIONS_PER_RUN, CONTROL.generationsTarget - generation))
      : GENERATIONS_PER_RUN;
    for (let i = 0; i < batchCap; i++) {
      if (i > 0 && performance.now() - batchStartedAt > BATCH_TIME_LIMIT_MS) {
        earlyStopped = true; // time guard: report actual, never overrun
        break;
      }
      const genStartedAt = performance.now();
      generation++;
      symbolsBefore = program.length;
      let cached = equivCache.get(program);
      if (!cached) {
        const outBefore = L.runMaat(program);
        const simplified = L.maatSimplify(program);
        const outSimplified = L.runMaat(simplified);
        cached = { simplified,
          equivalent: JSON.stringify(outBefore) === JSON.stringify(outSimplified),
          output: outSimplified };
        equivCache.set(program, cached);
      }
      equivalent = cached.equivalent;
      const next = equivalent ? cached.simplified : program;
      outAfter = cached.output;
      const fixedPoint = next === program;
      status = fixedPoint ? 'fixed-point-held' : 'simplifying';
      // Incremental training: rotating slice, weights carry across
      // generations. Dictionary rebuild deferred to once per batch — it was
      // ~150ms of fixed overhead per generation at this pattern count.
      const offset = ((generation * 5) % 200);
      learner.train(corpus.slice(offset, offset + 5), { deferDictionary: true });
      const runMs = Math.round((performance.now() - genStartedAt) * 10) / 10;
      if (firstRunMs == null) firstRunMs = runMs;
      lastRunMs = runMs;
      const timestamp = new Date().toISOString();
      block = chain.add({
        kind: 'backend-generation', generation,
        symbolsBefore: program.length, symbolsAfter: next.length,
        fixedPoint, accuracy, runMs, keeper: 9
      }, 'record', 'backend-generation-' + generation, { verdict: 'documented' });
      history.push({ timestamp, generation, symbols: next.length, runMs, accuracy, status, keeper: 9 });
      history = history.slice(-HISTORY_CAP);
      program = next;
      generationsThisRun++;
    }
    learner.refreshDictionary(); // one codebook rebuild per batch
    // Held-out evaluation once per batch (expensive part), after the loop so
    // per-generation runMs reflects incremental training + cache. Accuracy
    // is carried in history entries and refreshed on the final entry.
    const ev = learner.evaluate(corpus, { testRatio: 0.25, seed: 9 });
    if (ev && ev.prediction && ev.prediction.trained) accuracy = ev.prediction.trained.accuracy;
    if (history.length) history[history.length - 1].accuracy = accuracy;
    /* Feed: NEW code + data every batch (Jawanza 2027-01-01). Rotating
       public code chunks + real corpus TRAIN records + Maya curriculum,
       cursor persisted in state. Separate real-data learner so synthetic
       accuracy stays labeled synthetic; held-out test files/records are
       evaluation only, never trained (feed excludes them by construction).
       Private material is never enumerated. Keeper 9. */
    const feedStartedAt = performance.now();
    const feedIn = MF.ingest(prev && prev.feed && prev.feed.cursor);
    const realLearner = ML.createLearner({ persist: false, localStorage: false });
    try { realLearner.importState(fs.readFileSync(REAL_LEARNER_FILE, 'utf8')); } catch (e) {}
    realLearner.train(feedIn.records, { passes: 1, deferDictionary: true });
    realLearner.refreshDictionary();
    const heldOut = MF.evaluateHeldOut(realLearner, feedIn.testRecords);
    const feed = {
      source: 'rotating public code chunks + real corpus train records + Maya curriculum',
      chunks: feedIn.chunkStats, dataSources: feedIn.dataSources,
      curriculumSources: feedIn.curriculumSources,
      ingestedThisRun: feedIn.records.length,
      recordsIngested: feedIn.cursor.recordsIngested,
      chunksIngested: feedIn.cursor.chunksIngested,
      batchesFed: feedIn.cursor.batchesFed,
      cursor: feedIn.cursor, totals: feedIn.totals,
      symbolsBefore: feedIn.symbolsBefore, symbolsAfter: feedIn.symbolsAfter,
      densityBitsPerGlyph: feedIn.densityBitsPerGlyph,
      roundTripsOk: feedIn.roundTripsOk + '/' + feedIn.chunkStats.length,
      syntheticAccuracy: accuracy, // existing synthetic corpus, labeled synthetic
      realAccuracy: heldOut.accuracy, // real held-out test files, never trained
      prevRealAccuracy: (prev && prev.feed && prev.feed.realAccuracy != null)
        ? prev.feed.realAccuracy : null,
      realAccuracyDeltaPts: (prev && prev.feed && prev.feed.realAccuracy != null &&
        heldOut.accuracy != null)
        ? Math.round((heldOut.accuracy - prev.feed.realAccuracy) * 10000) / 100 : null,
      heldOut: { records: heldOut.records, predictions: heldOut.predictions,
        correct: heldOut.correct, method: 'group split by source file; test files excluded from feed training',
        verdict: 'documented' },
      label: 'real accuracy is held-out next-token prediction on real repo code; ' +
        'low early, climbs only as fed training accumulates; glyph symbols can exceed ' +
        'source chars (9 states/glyph + codex/checksum), density is bits/glyph',
      runMs: Math.round((performance.now() - feedStartedAt) * 10) / 10,
      verdict: 'documented', keeper: 9
    };
    block = chain.add({
      kind: 'feed-batch', backendGeneration: generation,
      chunks: feedIn.chunkStats.map((c) => c.source + '#' + c.chunk),
      recordsIngested: feed.recordsIngested, ingestedThisRun: feed.ingestedThisRun,
      symbolsBefore: feed.symbolsBefore, symbolsAfter: feed.symbolsAfter,
      syntheticAccuracy: accuracy, realAccuracy: heldOut.accuracy, keeper: 9
    }, 'measurement', 'feed-batch-gen-' + generation, { verdict: 'documented' });
    /* Consciousness loop + workspace coupling, scaled to the actual batch
       (10 per 500). Self-model persists in the internal consciousness
       file across batches; thresholds frozen in maat-consciousness.js;
       overall stays UNPROVEN unless all pass held-out. Integration score
       is the measured workspace coupling (MI workspace vs isolated).
       Time guard: near the batch limit, shrink to 1 generation so the
       whole batch stays under the 120s ceiling. */
    const conStartedAt = performance.now();
    const conTarget = consciousnessTarget(generationsThisRun); // scaled target
    let conRun = conTarget;
    if (performance.now() - batchStartedAt > BATCH_TIME_LIMIT_MS) conRun = Math.min(conRun, 1);
    try { MCon.importState(fs.readFileSync(CONSCIOUSNESS_FILE, 'utf8')); } catch (e) {}
    const conTimeLimit = Math.max(5000,
      BATCH_TIME_LIMIT_MS - (performance.now() - batchStartedAt));
    const conResult = conRun > 0 ? MCon.loop(conRun, { timeLimitMs: conTimeLimit }) : null;
    const conFinal = conResult ? conResult.final : null;
    if (conResult) conRun = conResult.generations; // actual (time guard honest)
    // Workspace broadcast: real backend signals compete, winner ignites
    // all 8 modules through the global workspace bus.
    let workspaceBroadcast = null;
    if (conFinal) {
      const ws = MWS.createWorkspace();
      ws.publishState('consciousness',
        { signal: conFinal.progressPct / 50 - 1, progressPct: conFinal.progressPct,
          overall: conFinal.overall }, 0.9);
      ws.publishState('learn', { signal: (heldOut.accuracy == null ? 0 : heldOut.accuracy * 2 - 1),
        accuracy, realAccuracy: heldOut.accuracy,
        feedRecordsIngested: feed.recordsIngested,
        feedSource: feedIn.chunkStats.length ? feedIn.chunkStats[0].source : null }, 0.7);
      ws.publishState('chain', { signal: 0, blocks: chain.blocks().length, generation }, 0.5);
      const b = ws.broadcast();
      if (b.ok) workspaceBroadcast = { winner: b.winner.from, topic: b.winner.topic,
        delivered: b.delivered, tick: b.tick, checksum: ws.snapshot().checksum, keeper: 9 };
    }
    // Chain anchor: one backend-chain block per batch carrying the
    // consciousness measurement (progress, verdict, coupling).
    let conAnchor = null;
    if (conFinal) {
      const d = conFinal.integrationDetail || {};
      block = chain.add({
        kind: 'consciousness-batch', backendGeneration: generation,
        consciousnessGeneration: conFinal.generation,
        generationsRun: conRun, generationsTarget: conTarget,
        progressPct: conFinal.progressPct,
        overall: conFinal.overall, scores: conFinal.scores,
        couplingDelta: (typeof d.delta === 'number') ? d.delta : null,
        workspaceMI: (typeof d.workspaceMI === 'number') ? d.workspaceMI : null,
        isolatedMI: (typeof d.isolatedMI === 'number') ? d.isolatedMI : null,
        keeper: 9
      }, 'measurement', 'consciousness-batch-gen-' + generation, { verdict: 'documented' });
      conAnchor = { hash: block && block.hash ? block.hash : null,
        consciousnessChainBlocks: MCon.chain().length,
        consciousnessChainValid: MCon.verifyChain().ok === true, keeper: 9 };
    }
    const consciousnessRunMs = Math.round((performance.now() - conStartedAt) * 10) / 10;
    const consciousness = consciousnessSummary(prev, conRun, consciousnessRunMs,
      conFinal ? { final: conFinal, target: conTarget,
        broadcast: workspaceBroadcast, chainAnchor: conAnchor } : null);
    /* ONE LOOP (Jawanza 2027-01-01): simplify/train/feed/consciousness/
       workspace above + anomaly Logic scoring + ELIZA interrogation +
       Baby timeline math + Photon SPAD simulation, unified as one
       generation record, chain-anchored once per batch. Verdicts never
       inflate by repetition: pattern-only claims stay unproven every
       generation unless new source evidence is added. Public state
       carries counts/verdicts only; private theory stays out. */
    const oneLoopStartedAt = performance.now();
    const anomalyScan = MA.scoreRegistry({
      repetitions: generation,
      prevVerdicts: prev && prev.anomaly && prev.anomaly.verdicts });
    const elizaQ = MA.ELIZA_QUESTIONS[generation % MA.ELIZA_QUESTIONS.length];
    const elizaR = MFIRST.createEliza().say(elizaQ);
    const logicC = MA.LOGIC_CLAIMS[generation % MA.LOGIC_CLAIMS.length];
    const logicR = MFIRST.logic.prove(logicC.formula);
    const intervalP = MA.INTERVALS[generation % MA.INTERVALS.length];
    const babyR = MA.babyInterval(intervalP[0], intervalP[1]);
    const photonR = MA.photonTimeline({ seed: 9 + generation });
    const forum = loadForumSummary(); // pages INTO MAAT, counts only
    const search = loadSearchSummary(); // rotating public search, counts only
    const seedGrammar = MSEED.runBatch({ generation }); // manifest summary only, capped
    const hybrid = MHYBRID.runBatch({ generation }); // manifest summary only, capped
    const hybrid2 = MHYBRID2.runBatch({ generation }); // manifest summary only, capped
    const quantum2Qec = MQ2.qecShor({ q: generation % 9, type: ['x', 'z', 'y'][generation % 3] });
    const quantum2 = { ranThisRun: true, qecRestored: quantum2Qec.restored,
      syndromeBit: quantum2Qec.syndromeBit, syndromePhase: quantum2Qec.syndromePhase,
      label: 'simulation, not quantum hardware', keeper: 9 };
    const oneSystem = MOS.runBatch({ generation }); // glyph bus generation, capped
    const doubler = MDOUBLE.runBatch({ generation,
      batches: CONTROL.mode === 'eco' ? 1 : 3,
      critiqueRounds: CONTROL.mode === 'eco' ? 1 : 2 }); // capped; eco smaller
    const anomaly = {
      claims: anomalyScan.claims, counts: anomalyScan.counts,
      verdicts: anomalyScan.verdicts, changes: anomalyScan.changes,
      scoredThisRun: 1, repetitionsIgnored: generation,
      label: anomalyScan.label, keeper: 9
    };
    block = chain.add({
      kind: 'one-loop-batch', backendGeneration: generation,
      generationsThisRun, status, symbols: program.length,
      feedIngested: feed.ingestedThisRun, realAccuracy: heldOut.accuracy,
      consciousnessGeneration: consciousness.generation,
      consciousnessProgressPct: consciousness.progressPct,
      anomalyCounts: anomaly.counts, anomalyChanges: anomaly.changes,
      elizaKeyword: elizaR.keyword, logicFormula: logicC.formula,
      logicVerdict: logicR.verdict,
      babyInterval: babyR.from + '->' + babyR.to + '=' + babyR.years,
      photonGated: photonR.gated + '/' + photonR.photons + ' simulation',
      forumEntries: forum.entries, forumClaims: forum.claims,
      forumQuestionsPending: forum.questionsPending,
      forumHardPending: forum.hardQuestionsPending,
      forumVerdicts: forum.byVerdict,
      doublerVirtual: doubler.doubling.virtualLength,
      doublerStorage: doubler.doubling.storageSymbols,
      dictionaryImprovementPct: doubler.dictionary.improvementPct,
      superoptimizerSaved: doubler.superoptimizer.symbolsSaved,
      hybridBundleBytes: hybrid.bundleBytes || null,
      hybridExactFiles: hybrid.exactFiles || null,
      hybrid2BundleBytes: hybrid2.bundleBytes || null,
      hybrid2ExactFiles: hybrid2.exactFiles || null,
      quantum2QecRestored: quantum2.qecRestored,
      oneSystemOk: oneSystem.ok, oneSystemBusDelivered: oneSystem.busDelivered,
      keeper: 9
    }, 'measurement', 'one-loop-gen-' + generation, { verdict: 'documented' });
    const oneLoop = {
      generation, generationsThisRun, ranThisRun: true,
      simplify: { status, symbols: program.length, keeper: 9 },
      feed: { ingestedThisRun: feed.ingestedThisRun,
        recordsIngested: feed.recordsIngested,
        syntheticAccuracy: accuracy, realAccuracy: heldOut.accuracy, keeper: 9 },
      consciousness: { generation: consciousness.generation,
        generationsThisRun: consciousness.generationsThisRun,
        progressPct: consciousness.progressPct,
        overall: consciousness.allPass ? consciousness.overall : 'UNPROVEN',
        workspaceBroadcast, keeper: 9 },
      anomaly: { claims: anomaly.claims, counts: anomaly.counts,
        changes: anomaly.changes, keeper: 9 },
      eliza: { question: elizaQ, reply: elizaR.reply, keyword: elizaR.keyword,
        verdict: elizaR.verdict, keeper: 9 },
      logic: { label: logicC.label, formula: logicC.formula, ok: logicR.ok,
        verdict: logicR.verdict, keeper: 9 },
      baby: { from: babyR.from, to: babyR.to, years: babyR.years,
        steps: babyR.steps, program: babyR.program, verdict: babyR.verdict, keeper: 9 },
      photon: { photons: photonR.photons, gated: photonR.gated, gate: photonR.gate,
        label: photonR.label, verdict: photonR.verdict, keeper: 9 },
      forum: { direction: forum.direction, outbound: forum.outbound,
        forums: forum.forums, forumsPrepared: forum.forumsPrepared,
        forumsPosted: forum.forumsPosted, entries: forum.entries,
        claims: forum.claims, questions: forum.questions,
        questionsPending: forum.questionsPending,
        hardQuestionsPending: forum.hardQuestionsPending,
        repetitionsIgnored: forum.repetitionsIgnored,
        byVerdict: forum.byVerdict, keeper: 9 },
      doubler: Object.assign({ ranThisRun: true }, doubler),
      seedGrammar: Object.assign({ ranThisRun: true }, seedGrammar),
      hybrid: Object.assign({ ranThisRun: true }, hybrid),
      hybrid2: Object.assign({ ranThisRun: true }, hybrid2),
      quantum2,
      oneSystem: Object.assign({ ranThisRun: true }, oneSystem),
      search: Object.assign({ ranThisRun: true }, search),
      chainAnchor: { hash: block && block.hash ? block.hash : null, keeper: 9 },
      runMs: Math.round((performance.now() - oneLoopStartedAt) * 10) / 10,
      label: 'ONE loop: simplify+feed+consciousness+anomaly+ELIZA+Logic+Baby+photon simulation+forum pages into MAAT+compact infinite doubler; verdicts never inflate by repetition',
      keeper: 9
    };
    const batchRunMs = Math.round((performance.now() - batchStartedAt) * 10) / 10;
    const generationsPerMinute = Math.round((generationsThisRun / (batchRunMs / 60000)) * 10) / 10;
    const chainCheck = chain.verify();
    // Chain rollover: at 500 generations/run the internal chain would grow
    // unbounded and verify() is O(blocks). Past 2000 blocks, checkpoint the
    // verified head into a fresh chain; provenance of the prior chain is
    // anchored by its head hash + block count in the checkpoint record.
    let chainOut = chain, chainCheckpointed = false;
    if (chain.blocks().length > 2000) {
      chainOut = MC.createChain();
      block = chainOut.add({
        kind: 'checkpoint', generation, prevHead: block && block.hash,
        prevBlocks: chain.blocks().length, prevChainValid: !!(chainCheck && chainCheck.ok),
        keeper: 9
      }, 'record', 'checkpoint-gen-' + generation, { verdict: 'documented' });
      chainCheckpointed = true;
    }
    fs.writeFileSync(CHAIN_FILE, chainOut.export());
    // Next batch doubles (cap 5000) only on a completed batch. Time-guard
    // early stop caps nextBatch at what actually completed; env/eco/
    // doubling:false overrides hold the sequence instead of doubling.
    const doublingActive = CONTROL.doubling && !CONTROL.envOverride && CONTROL.mode !== 'eco';
    const nextBatch = earlyStopped
      ? Math.max(1, Math.min(BATCH_CAP, generationsThisRun))
      : doublingActive ? Math.min(BATCH_CAP, GENERATIONS_PER_RUN * 2)
      : (CONTROL.envOverride && plan.prevNext ? plan.prevNext : GENERATIONS_PER_RUN);
    const doubling = doublingRecord(plan, nextBatch,
      earlyStopped ? 'time guard: nextBatch capped at completed generations'
        : doublingActive ? null : 'control override holds doubling', earlyStopped);
    const timestamp = new Date().toISOString();
    const state = {
      format: 'maat-backend/1',
      status,
      generation,
      symbolsBefore,
      symbols: program.length,
      runMs: lastRunMs,
      firstRunMs, batchRunMs,
      generationsPerRun: generationsThisRun,
      generationsTargetPerRun: GENERATIONS_PER_RUN,
      nextBatch, doubling,
      earlyStopped,
      batchTimeLimitMs: BATCH_TIME_LIMIT_MS,
      generationsPerMinute,
      accuracy,
      keeper: 9,
      history,
      glyphs: L.maatEncode(program),
      program,
      original,
      output: outAfter,
      chainBlocks: chainOut.blocks().length,
      chainCheckpointed,
      chainValid: !!(chainCheck && (chainCheck.valid === true || chainCheck.ok === true || chainCheck === true)),
      chainHead: block && block.hash ? block.hash : null,
      consciousness,
      feed,
      anomaly,
      forum,
      doubler: Object.assign({ ranThisRun: true }, doubler),
      seedGrammar: Object.assign({ ranThisRun: true }, seedGrammar),
      hybrid: Object.assign({ ranThisRun: true }, hybrid),
      hybrid2: Object.assign({ ranThisRun: true }, hybrid2),
      quantum2,
      oneSystem: Object.assign({ ranThisRun: true }, oneSystem),
      search: Object.assign({ ranThisRun: true }, search),
      oneLoop,
      control: CONTROL,
      controlApplied: 'batch ' + generationsThisRun + '/' + GENERATIONS_PER_RUN +
        (CONTROL.mode === 'eco' ? ' (eco cap)' : '') +
        ', nextBatch ' + nextBatch + ' (' + doubling.source + ')',
      verdict: equivalent ? 'documented' : 'contradicted',
      timestamp
    };
    fs.writeFileSync(LEARNER_FILE, learner.exportState());
    fs.writeFileSync(REAL_LEARNER_FILE, realLearner.exportState());
    if (conFinal) fs.writeFileSync(CONSCIOUSNESS_FILE, MCon.exportState());
    writeState(state);
    console.log('maat-backend batch ' + generationsThisRun + '/' + GENERATIONS_PER_RUN +
      ' generations' + (earlyStopped ? ' (early stop: time guard)' : '') + ' -> gen ' + generation +
      ': ' + program.length + ' symbols, batch ' + batchRunMs + 'ms (' + generationsPerMinute +
      ' gen/min), per-gen runMs first ' + firstRunMs + ' -> last ' + lastRunMs +
      ', accuracy ' + (accuracy == null ? 'n/a' : (accuracy * 100).toFixed(2) + '%') +
      ', ' + status + ', consciousness ' + consciousness.generationsThisRun +
      ' gens -> gen ' + consciousness.generation + ', progress ' +
      consciousness.progressPct + '% toward frozen thresholds, ' +
      (consciousness.allPass ? consciousness.overall : 'UNPROVEN') +
      ', workspace coupling delta ' +
      (consciousness.coupling ? consciousness.coupling.delta : 'n/a') +
      ' (MI ' + (consciousness.coupling ? consciousness.coupling.workspaceMI : 'n/a') +
      ' vs isolated ' + (consciousness.coupling ? consciousness.coupling.isolatedMI : 'n/a') +
      '), feed +' + feed.ingestedThisRun + ' records (total ' + feed.recordsIngested +
      ', code ' + (feed.chunks[0] ? feed.chunks[0].source + '#' + feed.chunks[0].chunk : 'none') +
      ' symbols ' + feed.symbolsBefore + '->' + feed.symbolsAfter + ' glyphs, density ' +
      feed.densityBitsPerGlyph + ' bits/glyph) synthetic accuracy ' +
      (accuracy == null ? 'n/a' : (accuracy * 100).toFixed(2) + '%') +
      ' vs real held-out accuracy ' +
      (heldOut.accuracy == null ? 'n/a' : (heldOut.accuracy * 100).toFixed(2) + '%') +
      ', nextBatch ' + nextBatch + ' (doubling ' + GENERATIONS_PER_RUN + '->' + nextBatch +
      ', cap ' + BATCH_CAP + '), one-loop anomaly counts ' +
      JSON.stringify(anomaly.counts) + ' changes ' + anomaly.changes.length +
      ', ELIZA keyword ' + oneLoop.eliza.keyword + ', Logic ' + oneLoop.logic.formula +
      ' verdict ' + oneLoop.logic.verdict + ', Baby ' + oneLoop.baby.from + '->' +
      oneLoop.baby.to + '=' + oneLoop.baby.years + 'y, photon simulation gated ' +
      oneLoop.photon.gated + '/' + oneLoop.photon.photons +
      ', forum pages into MAAT entries ' + forum.entries + ' claims ' + forum.claims +
      ' questions pending ' + forum.questionsPending + ' hard ' + forum.hardQuestionsPending +
      ' verdicts ' + JSON.stringify(forum.byVerdict) +
      ', doubler virtual ' + doubler.doubling.virtualLength + ' stored ' + doubler.doubling.storageSymbols +
      ' dictionary held-out ' + doubler.dictionary.improvementPct + '% superoptimizer saved ' +
      doubler.superoptimizer.symbolsSaved + ', keeper 9');
    return 0;
  } catch (err) {
    const runMs = Math.round((performance.now() - batchStartedAt) * 10) / 10;
    const timestamp = new Date().toISOString();
    writeState({
      format: 'maat-backend/1', status: 'error', generation,
      symbols: program.length, runMs, accuracy,
      keeper: 9,
      history: history.concat([{
        timestamp, generation, symbols: program.length, runMs, accuracy, status: 'error', keeper: 9
      }]).slice(-HISTORY_CAP),
      glyphs: L.maatEncode(program), program, original,
      nextBatch: GENERATIONS_PER_RUN,
      doubling: doublingRecord(plan, GENERATIONS_PER_RUN, 'error: doubling held', false),
      consciousness: consciousnessSummary(prev, 0, 0, null),
      feed: (prev && prev.feed) || null,
      anomaly: (prev && prev.anomaly) || null,
      forum: (prev && prev.forum) || null,
      doubler: (prev && prev.doubler) || null,
      seedGrammar: (prev && prev.seedGrammar) || null,
      hybrid: (prev && prev.hybrid) || null,
      hybrid2: (prev && prev.hybrid2) || null,
      quantum2: (prev && prev.quantum2) || null,
      oneSystem: (prev && prev.oneSystem) || null,
      oneLoop: (prev && prev.oneLoop) || null,
      verdict: 'contradicted', error: String(err && err.message || err),
      timestamp
    });
    console.error('maat-backend error verdict recorded: ' + (err && err.message || err));
    return 1;
  } finally { releaseLock(lockFd); }
}
process.exit(main());
