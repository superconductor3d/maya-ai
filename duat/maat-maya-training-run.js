/* Run MAAT->Maya training, append to state file (history capped).
   Usage: node duat/maat-maya-training-run.js [--generations N]
   Writes maat-maya-training-state.json at repo root. Live Maya untouched. */
'use strict';
const fs = require('fs');
const path = require('path');
const T = require('./maat-maya-trainer.js');
const gens = (() => { const i = process.argv.indexOf('--generations');
  return i > -1 ? parseInt(process.argv[i + 1], 10) || 24 : 24; })();
const result = T.train({ generations: gens });
const statePath = path.join(__dirname, '..', 'maat-maya-training-state.json');
let prev = null;
try { prev = JSON.parse(fs.readFileSync(statePath, 'utf8')); } catch (e) {}
const runs = (prev && Array.isArray(prev.runs) ? prev.runs : []).slice(-4);
const run = {
  timestamp: new Date().toISOString(),
  generations: result.generations,
  trainSize: result.trainSize, heldOutSize: result.heldOutSize,
  baseline: result.baseline, final: result.final,
  history: result.history.map(h => ({ generation: h.generation,
    trainAccuracy: h.trainAccuracy, heldOutAccuracy: h.heldOutAccuracy,
    refusalRate: h.refusalRate, sourceRate: h.sourceRate, simplicity: h.simplicity,
    balance: h.balance, wordsPerSentence: h.wordsPerSentence })),
  finalBreakdown: result.history[result.history.length - 1].breakdown,
  finalByLesson: result.history[result.history.length - 1].byLesson,
  examples: result.examples, student: result.student
};
runs.push(run);
const state = {
  title: 'MAAT trains Maya — progress',
  mechanism: result.mechanism,
  liveMaya: 'UNTOUCHED — training runs beside Maya; wiring trained rules into live Maya needs Jawanza approval.',
  curriculum: result.curriculum,
  latest: run, runs: runs
};
fs.writeFileSync(statePath, JSON.stringify(state, null, 1));
console.log('MAAT->Maya training run', run.timestamp);
console.log('held-out accuracy', result.baseline.heldOutAccuracy, '->', result.final.heldOutAccuracy);
console.log('refusal rate', result.baseline.refusalRate, '->', result.final.refusalRate);
console.log('source rate', result.baseline.sourceRate, '->', result.final.sourceRate);
console.log('simplicity', result.baseline.simplicity, '->', result.final.simplicity);
console.log('state', statePath, fs.statSync(statePath).size, 'bytes, runs kept', runs.length);
