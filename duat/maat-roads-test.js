// MAAT three roads tests: WASM compiler, native C road, server loop.
// Run: node duat/maat-roads-test.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const W = require('./maat-wasm.js');
const L = require('./lang.js');
const B = require('./maat-binary.js');
const N = require('./maat-native.js');

let pass = 0;
function t(name, cond, detail) {
  if (!cond) throw new Error('roads ' + name + ' ' + (detail || ''));
  pass++; console.log('pass roads', name);
}
const PROGRAMS = [
  W.DEMO_SRC, W.BENCH_SRC,
  'let x = 6; if (x > 3) { print x + 1; } else { print 0; } while (x < 8) { x = x + 1; } print x;',
  'for i in 5..1 { print i; } loop 3 { print i; }',
  'let s = 0; for i in 1..10 { if (i % 2 == 0) { continue; } if (i > 7) { break; } s = s + i; } print s; print keeper;'
];
(async () => {
  for (const src of PROGRAMS) {
    const interp = L.runMaat(src);
    const wasm = (await W.runWasm(src)).output;
    const byte = B.run(B.compile(src).bytes).output;
    t('identical interp=wasm=bytecode ' + JSON.stringify(interp),
      JSON.stringify(interp) === JSON.stringify(wasm) && JSON.stringify(interp) === JSON.stringify(byte));
  }
  // Unsupported constructs fail plainly, never silently.
  let threw = false;
  try { W.compileToWasm('print rodin.boot();'); } catch (e) { threw = /interpreter/.test(e.message); }
  t('host builtin plain error', threw);
  // Native road: same program, real binary.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'maat-roads-'));
  const built = N.buildNative(W.DEMO_SRC, path.join(tmp, 'maat-program'));
  t('native binary exists', built.binBytes > 0, built.binBytes + ' bytes');
  t('native output identical', JSON.stringify(N.runNative(built.binPath)) === JSON.stringify(L.runMaat(W.DEMO_SRC)));
  const nb = N.benchNative(W.BENCH_SRC, 20000000);
  t('native bench runs', nb.iterationsPerSec > 0, nb.iterationsPerSec + ' iter/s');
  // Server road: one real run updates state, identical verdict.
  process.env.MAAT_ROADS_STATE = path.join(tmp, 'roads-state.json');
  delete require.cache[require.resolve('./maat-server-loop.js')];
  const entry = await require('./maat-server-loop.js').runOnce();
  t('server run identical', entry.identical === true && entry.keeper === 9);
  t('server speedup measured', entry.speedup > 1, entry.speedup + 'x');
  const state = JSON.parse(fs.readFileSync(process.env.MAAT_ROADS_STATE, 'utf8'));
  t('server state history', state.history.length === 1 && state.latest.timestamp === entry.timestamp);
  console.log('maat-roads-test: ' + pass + '/' + pass + ' passed');
})().catch(e => { console.error(e); process.exit(1); });
