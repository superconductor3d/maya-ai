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

const STATE = path.join(__dirname, '..', 'maat-backend-state.json');
const LOCK = STATE + '.lock';
const LEARNER_FILE = path.join(__dirname, 'maat-backend-learner.json'); // internal, not deployed
const CHAIN_FILE = path.join(__dirname, 'maat-backend-chain.json'); // internal, not deployed (keeps public state phone-light)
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
  const startedAt = performance.now();
  const prev = loadState();
  const generation = (prev && prev.generation ? prev.generation : 0) + 1;
  const program = (prev && prev.program) || GENESIS_PROGRAM;
  const original = (prev && prev.original) || GENESIS_PROGRAM;
  try {
    // 1) Run current program (step limits inside runMaat).
    const outBefore = L.runMaat(program);
    // 2) Simplify one generation; verify identical output before accepting.
    const simplified = L.maatSimplify(program);
    const outAfter = L.runMaat(simplified);
    const equivalent = JSON.stringify(outBefore) === JSON.stringify(outAfter);
    const next = equivalent ? simplified : program;
    const fixedPoint = next === program;
    // 3) Train learning weights on rotating corpus slice; held-out accuracy.
    const learner = ML.createLearner();
    try { learner.importState(fs.readFileSync(LEARNER_FILE, 'utf8')); } catch (e) {}
    const corpus = ML.generateCorpus(300, 9 + generation);
    learner.train(corpus.slice(0, 200));
    const ev = learner.evaluate(corpus, { testRatio: 0.25, seed: 9 });
    const accuracy = ev && ev.prediction && ev.prediction.trained
      ? ev.prediction.trained.accuracy : null;
    // 4) Anchor generation in hash chain (original preserved in genesis block).
    const chain = MC.createChain();
    let chainJson = null;
    try { chainJson = fs.readFileSync(CHAIN_FILE, 'utf8'); } catch (e) {}
    if (!chainJson && prev && prev.chainExport) chainJson = prev.chainExport; // migrate older public state
    if (chainJson) { try { chain.import(chainJson); } catch (e) {} }
    if (generation === 1) chain.add({ kind: 'genesis', original }, 'record', 'genesis', { verdict: 'documented' });
    const status = fixedPoint ? 'fixed-point-held' : 'simplifying';
    const runMs = Math.round((performance.now() - startedAt) * 10) / 10;
    const timestamp = new Date().toISOString();
    const block = chain.add({
      kind: 'backend-generation', generation,
      symbolsBefore: program.length, symbolsAfter: next.length,
      fixedPoint, accuracy, runMs, keeper: 9
    }, 'record', 'backend-generation-' + generation, { verdict: 'documented' });
    const chainCheck = chain.verify();
    fs.writeFileSync(CHAIN_FILE, chain.export());
    // 5) Write state (history capped; full chain stays internal, head/valid public).
    const state = {
      format: 'maat-backend/1',
      status,
      generation,
      symbolsBefore: program.length,
      symbols: next.length,
      runMs,
      accuracy,
      keeper: 9,
      history: pushHistory(prev, {
        timestamp, generation, symbols: next.length, runMs, accuracy, status, keeper: 9
      }),
      glyphs: L.maatEncode(next),
      program: next,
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
    console.log('maat-backend gen ' + generation + ': ' + program.length + ' -> ' +
      next.length + ' symbols, run ' + runMs + 'ms, accuracy ' +
      (accuracy == null ? 'n/a' : (accuracy * 100).toFixed(2) + '%') +
      ', ' + state.status + ', keeper 9');
    return 0;
  } catch (err) {
    const runMs = Math.round((performance.now() - startedAt) * 10) / 10;
    const timestamp = new Date().toISOString();
    const accuracy = prev ? prev.accuracy : null;
    writeState({
      format: 'maat-backend/1', status: 'error', generation,
      symbols: program.length, runMs, accuracy,
      keeper: 9,
      history: pushHistory(prev, {
        timestamp, generation, symbols: program.length, runMs, accuracy, status: 'error', keeper: 9
      }),
      glyphs: L.maatEncode(program), program, original,
      verdict: 'contradicted', error: String(err && err.message || err),
      timestamp
    });
    console.error('maat-backend error verdict recorded: ' + (err && err.message || err));
    return 1;
  } finally { releaseLock(lockFd); }
}
process.exit(main());
