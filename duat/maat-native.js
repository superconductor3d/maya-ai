#!/usr/bin/env node
// MAAT native road: MAAT source -> C (same compiler as WASM road) -> gcc
// native binary -> run + benchmark vs interpreter.
// Usage: node duat/maat-native.js [program.maat] [--bench]
// Ceiling, plain: this produces a desktop/server native binary for THIS
// machine. iOS/Android packaging is NOT done and NOT app-store ready: it
// needs Apple Developer ($99/yr) / Google Play ($25) accounts, Xcode /
// Android SDK signing, and store review. The C core is portable; the
// packaging is Jawanza's account step when he chooses it. Keeper 9.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const W = require('./maat-wasm.js');
const L = require('./lang.js');

function buildNative(src, outBin) {
  const cPath = outBin + '.c';
  fs.writeFileSync(cPath, W.compileToC(src));
  execFileSync(process.env.CC || 'gcc', ['-O2', '-std=c11', '-Wall', '-Wextra', '-o', outBin, cPath], { stdio: 'pipe' });
  return { cPath, binPath: outBin, binBytes: fs.statSync(outBin).size };
}
function runNative(binPath) {
  const out = execFileSync(binPath, [], { encoding: 'utf8' });
  return out.trim().split('\n').filter(Boolean).map(Number);
}
function benchNative(src, iterations) {
  // Same loop body, scaled up inside the program so process startup does
  // not dominate; report iterations/sec of the loop body itself.
  const scaled = src.replace('1..5000', '1..' + iterations);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'maat-native-'));
  const built = buildNative(scaled, path.join(tmp, 'maat-bench'));
  const t0 = performance.now();
  const output = runNative(built.binPath);
  const ms = performance.now() - t0;
  return { iterations, ms: Math.round(ms * 100) / 100,
    iterationsPerSec: Math.round(iterations / (ms / 1000)), output, binBytes: built.binBytes };
}
if (require.main === module) {
  const args = process.argv.slice(2);
  const file = args.find(a => !a.startsWith('--'));
  const src = file ? fs.readFileSync(file, 'utf8') : W.DEMO_SRC;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'maat-native-'));
  const built = buildNative(src, path.join(tmp, 'maat-program'));
  const nativeOut = runNative(built.binPath);
  const interpOut = L.runMaat(src);
  console.log('MAAT native road — keeper 9');
  console.log('C source:', built.cPath);
  console.log('native binary:', built.binPath, built.binBytes, 'bytes');
  console.log('native output:    ', JSON.stringify(nativeOut));
  console.log('interpreter output:', JSON.stringify(interpOut));
  console.log('identical:', JSON.stringify(nativeOut) === JSON.stringify(interpOut));
  if (args.includes('--bench')) {
    const b = benchNative(W.BENCH_SRC, 50000000);
    console.log('native bench:', b.iterations, 'iterations in', b.ms, 'ms =',
      b.iterationsPerSec.toLocaleString(), 'iterations/sec, output', JSON.stringify(b.output));
  }
}
module.exports = { buildNative, runNative, benchNative };
