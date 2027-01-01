/* Run MAAT glyph training, append to state file (history capped at 5 runs).
   Usage: node duat/maat-glyph-training-run.js [--generations N]
   Writes maat-glyph-training-state.json at repo root. Live Maya untouched. */
'use strict';
const fs = require('fs');
const path = require('path');
const G = require('./maat-glyph-trainer.js');
const gens = (() => { const i = process.argv.indexOf('--generations');
  return i > -1 ? parseInt(process.argv[i + 1], 10) || 24 : 24; })();
const result = G.train({ generations: gens });
const statePath = path.join(__dirname, '..', 'maat-glyph-training-state.json');
let prev = null;
try { prev = JSON.parse(fs.readFileSync(statePath, 'utf8')); } catch (e) {}
const runs = (prev && Array.isArray(prev.runs) ? prev.runs : []).slice(-4);
const run = { timestamp: new Date().toISOString(), generations: result.generations,
  trainCount: result.trainCount, heldOutCount: result.heldOutCount,
  summary: result.summary, history: result.history, examples: result.examples,
  nativeProof: result.nativeProof, corruption: result.corruption,
  encodeSpeed: result.encodeSpeed, decodeSpeed: result.decodeSpeed };
runs.push(run);
const state = { title: 'MAAT Glyph Training — glyph becomes native',
  mechanism: result.mechanism,
  liveMaya: 'UNTOUCHED — glyph training runs beside Maya; wiring it into live Maya needs Jawanza approval.',
  latest: run, runs: runs };
fs.writeFileSync(statePath, JSON.stringify(state, null, 1));
console.log('MAAT glyph training run', run.timestamp);
console.log('held-out accuracy', result.summary.accuracyStart, '->', result.summary.accuracyEnd);
console.log('generation accuracy', result.summary.generationStart, '->', result.summary.generationEnd);
console.log('recognition glyphs/sec', result.summary.speedStartGlyphsPerSec, '->', result.summary.speedEndGlyphsPerSec);
console.log('native proof identical', result.nativeProof.identical, 'speedup', result.nativeProof.nativeSpeedup + 'x');
console.log('corruption refused', result.corruption.refused + '/' + result.corruption.total);
console.log('state', statePath, fs.statSync(statePath).size, 'bytes, runs kept', runs.length);
