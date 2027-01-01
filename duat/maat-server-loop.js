#!/usr/bin/env node
// MAAT server road: the backend loop running WITHOUT the page.
// Each run: compiles the same MAAT program three ways (interpreter,
// bytecode VM, WASM), verifies identical output, benchmarks interpreter
// vs WASM, and appends a timestamped entry to maat-roads-state.json
// (phone-light, history capped at 200). The site panel reads that file
// and shows speed over time; a stale timestamp reads OFFLINE, never faked.
//
// Honest ceiling: this environment has no persistent public server that
// stays up on its own. This script is the real loop; it runs when invoked
// (cron / scheduled job / `node duat/maat-server-loop.js --serve` locally).
// The already-deployed Supabase Edge endpoint + scheduled backend remain
// the public always-on path; this loop feeds the same state-file pattern.
// Usage: node duat/maat-server-loop.js          one run, update state
//        node duat/maat-server-loop.js --serve  HTTP GET /state POST /run
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const W = require('./maat-wasm.js');
const L = require('./lang.js');
const B = require('./maat-binary.js');

const STATE = process.env.MAAT_ROADS_STATE || path.join(__dirname, '..', 'maat-roads-state.json');

async function runOnce() {
  const demo = W.DEMO_SRC, bench = W.BENCH_SRC, N = 50, ITERS = 5000;
  const interpOut = L.runMaat(demo);
  const wasmOut = (await W.runWasm(demo)).output;
  const byteOut = B.run(B.compile(demo).bytes).output;
  const identical = JSON.stringify(interpOut) === JSON.stringify(wasmOut) &&
    JSON.stringify(interpOut) === JSON.stringify(byteOut);
  let t = performance.now();
  for (let k = 0; k < N; k++) L.runMaat(bench);
  const interpMs = (performance.now() - t) / N;
  const comp = W.compileToWasm(bench);
  const inst = await WebAssembly.instantiate(comp.bytes, { env: { print: () => {} } });
  t = performance.now();
  for (let k = 0; k < N; k++) inst.instance.exports.main();
  const wasmMs = (performance.now() - t) / N;
  const entry = {
    timestamp: new Date().toISOString(),
    identical,
    output: interpOut,
    wasmBytes: comp.byteCount,
    benchIterations: ITERS,
    interpreterMsPerRun: Math.round(interpMs * 1000) / 1000,
    wasmMsPerRun: Math.round(wasmMs * 1000) / 1000,
    speedup: Math.round((interpMs / wasmMs) * 10) / 10,
    wasmIterationsPerSec: Math.round(ITERS / (wasmMs / 1000)),
    interpreterIterationsPerSec: Math.round(ITERS / (interpMs / 1000)),
    keeper: 9
  };
  let state = { format: 'maat-roads/1', keeper: 9, history: [] };
  try { state = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) {}
  state.history = (state.history || []).concat([entry]).slice(-200);
  state.latest = entry;
  state.runs = (state.runs || 0) + 1;
  state.verdict = identical ? 'documented' : 'contradicted';
  fs.writeFileSync(STATE, JSON.stringify(state) + '\n');
  return entry;
}
if (require.main === module) {
  if (process.argv.includes('--serve')) {
    const port = parseInt(process.env.PORT || '8788', 10);
    http.createServer(async (req, res) => {
      const send = (code, body) => { res.writeHead(code, {
        'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' });
        res.end(JSON.stringify(body)); };
      if (req.method === 'GET') {
        try { return send(200, JSON.parse(fs.readFileSync(STATE, 'utf8'))); }
        catch (e) { return send(200, { format: 'maat-roads/1', status: 'no runs yet', keeper: 9 }); }
      }
      if (req.method === 'POST') return send(200, await runOnce());
      send(405, { error: 'GET /state or POST /run', keeper: 9 });
    }).listen(port, () => console.log('maat-server-loop on http://localhost:' + port + ' keeper 9'));
  } else {
    runOnce().then(e => console.log('MAAT server road run:', JSON.stringify(e)))
      .catch(e => { console.error(e); process.exit(1); });
  }
}
module.exports = { runOnce };
