#!/usr/bin/env node
/* MAAT autonomous backend loop.
   Each scheduled run: load state, run program, simplify one generation,
   train learning weights, anchor chain block, write state, exit cleanly.
   Glyph kept. Original preserved in chain. Keeper 9. */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lang.js');
const ML = require('./maat-learn.js');
const MC = require('./maat-chain.js');

const STATE = process.env.MAAT_BACKEND_STATE || path.join(__dirname, '..', 'maat-backend-state.json');
const LOCK = STATE + '.lock';
const LEARNER_FILE = process.env.MAAT_BACKEND_LEARNER || path.join(__dirname, 'maat-backend-learner.json'); // internal, not deployed
const CHAIN_FILE = process.env.MAAT_BACKEND_CHAIN || path.join(__dirname, 'maat-backend-chain.json'); // internal, not deployed (keeps public state phone-light)
const GENERATIONS_PER_RUN = Math.max(1, Math.min(500,
  parseInt(process.env.MAAT_BACKEND_GENERATIONS || '50', 10) || 50));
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
  try {
    /* One-time loads cached across the whole batch: learner, chain, corpus.
       Per generation after the first: incremental training on a rotating
       5-record slice + cached equivalence for an unchanged program, so
       per-generation runMs drops sharply versus reloading/retraining all. */
    const learner = ML.createLearner({ persist: false, localStorage: false });
    try { learner.importState(fs.readFileSync(LEARNER_FILE, 'utf8')); } catch (e) {}
    const corpus = ML.generateCorpus(300, 9);
    const chain = MC.createChain();
    let chainJson = null;
    try { chainJson = fs.readFileSync(CHAIN_FILE, 'utf8'); } catch (e) {}
    if (!chainJson && prev && prev.chainExport) chainJson = prev.chainExport;
    if (chainJson) { try { chain.import(chainJson); } catch (e) {} }
    if (generation === 0) chain.add({ kind: 'genesis', original }, 'record', 'genesis', { verdict: 'documented' });
    const equivCache = new Map(); // program -> {simplified, equivalent, output}
    let firstRunMs = null, lastRunMs = null;
    for (let i = 0; i < GENERATIONS_PER_RUN; i++) {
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
      // Incremental training: rotating slice, weights carry across generations.
      const offset = ((generation * 5) % 200);
      learner.train(corpus.slice(offset, offset + 5));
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
    }
    // Held-out evaluation once per batch (expensive part), after the loop so
    // per-generation runMs reflects incremental training + cache. Accuracy
    // is carried in history entries and refreshed on the final entry.
    const ev = learner.evaluate(corpus, { testRatio: 0.25, seed: 9 });
    if (ev && ev.prediction && ev.prediction.trained) accuracy = ev.prediction.trained.accuracy;
    if (history.length) history[history.length - 1].accuracy = accuracy;
    const batchRunMs = Math.round((performance.now() - batchStartedAt) * 10) / 10;
    const generationsPerMinute = Math.round((GENERATIONS_PER_RUN / (batchRunMs / 60000)) * 10) / 10;
    const chainCheck = chain.verify();
    fs.writeFileSync(CHAIN_FILE, chain.export());
    const timestamp = new Date().toISOString();
    const state = {
      format: 'maat-backend/1',
      status,
      generation,
      symbolsBefore,
      symbols: program.length,
      runMs: lastRunMs,
      firstRunMs, batchRunMs,
      generationsPerRun: GENERATIONS_PER_RUN,
      generationsPerMinute,
      accuracy,
      keeper: 9,
      history,
      glyphs: L.maatEncode(program),
      program,
      original,
      output: outAfter,
      chainBlocks: chain.blocks().length,
      chainValid: !!(chainCheck && (chainCheck.valid === true || chainCheck.ok === true || chainCheck === true)),
      chainHead: block && block.hash ? block.hash : null,
      verdict: equivalent ? 'documented' : 'contradicted',
      timestamp
    };
    fs.writeFileSync(LEARNER_FILE, learner.exportState());
    writeState(state);
    console.log('maat-backend batch ' + GENERATIONS_PER_RUN + ' generations -> gen ' + generation +
      ': ' + program.length + ' symbols, batch ' + batchRunMs + 'ms (' + generationsPerMinute +
      ' gen/min), per-gen runMs first ' + firstRunMs + ' -> last ' + lastRunMs +
      ', accuracy ' + (accuracy == null ? 'n/a' : (accuracy * 100).toFixed(2) + '%') +
      ', ' + status + ', keeper 9');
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
      verdict: 'contradicted', error: String(err && err.message || err),
      timestamp
    });
    console.error('maat-backend error verdict recorded: ' + (err && err.message || err));
    return 1;
  } finally { releaseLock(lockFd); }
}
process.exit(main());
