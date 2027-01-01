#!/usr/bin/env node
/* MAAT backend loop — local dev server, same API as the Supabase Edge
   Function (duat/supabase/maat-backend-loop/index.ts):
     POST /loop {batch, control} -> run one backend batch now
     GET  /state                 -> current backend state
   Runs the real scheduled runner (maat-backend.js) as a child process, so
   generations, chain, learner, and control obedience are identical to cron.
   Usage: node duat/maat-backend-server.js [port]   (default 8787)
   Env: MAAT_BACKEND_STATE / MAAT_BACKEND_CONTROL / MAAT_BACKEND_LEARNER /
        MAAT_BACKEND_CHAIN pass through (tests use temp files).
   No secrets. CORS open for the static site. Rate limited. Keeper 9. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = parseInt(process.argv[2] || process.env.PORT || '8787', 10);
const STATE = process.env.MAAT_BACKEND_STATE || path.join(__dirname, '..', 'maat-backend-state.json');
const CONTROL = process.env.MAAT_BACKEND_CONTROL || path.join(__dirname, '..', 'maat-backend-control.json');
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Content-Type': 'application/json'
};
// Rate limit: token bucket per client IP, 10 burst, +1 per 6s (same as edge).
const buckets = new Map();
function rateOk(ip) {
  const now = Date.now();
  const b = buckets.get(ip) || { tokens: 10, at: now };
  b.tokens = Math.min(10, b.tokens + (now - b.at) / 6000);
  b.at = now;
  if (b.tokens < 1) { buckets.set(ip, b); return false; }
  b.tokens -= 1; buckets.set(ip, b); return true;
}
function readState() {
  try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); }
  catch (e) { return { format: 'maat-backend/1', status: 'genesis', generation: 0,
    symbols: 0, accuracy: null, keeper: 9, history: [], verdict: 'documented' }; }
}
let running = false;
function runBatch(batch, control) {
  return new Promise((resolve) => {
    if (running) return resolve({ status: 409, body: {
      verdict: 'contradicted', error: 'a backend batch is already running, keeper 9', keeper: 9 } });
    running = true;
    if (control && typeof control === 'object') {
      // Site control honored exactly as cron honors it: written to the
      // control file the runner reads fresh (paused = 0 generations).
      const ctl = { format: 'maat-backend-control/1',
        enabled: control.enabled !== false,
        batchSize: Math.max(1, Math.min(5000, parseInt(control.batchSize, 10) || batch || 500)),
        generationsTarget: control.generationsTarget > 0 ? control.generationsTarget : null,
        mode: ['normal', 'fast', 'eco'].includes(control.mode) ? control.mode : 'normal',
        keeper: 9, updatedAt: new Date().toISOString(),
        note: 'Written by maat-backend-server from site POST /loop control.' };
      try { fs.writeFileSync(CONTROL, JSON.stringify(ctl) + '\n'); } catch (e) {}
    }
    const before = readState().generation || 0;
    const env = Object.assign({}, process.env);
    if (batch) env.MAAT_BACKEND_GENERATIONS = String(Math.max(1, Math.min(5000, batch | 0)));
    const t0 = Date.now();
    const child = spawn(process.execPath, [path.join(__dirname, 'maat-backend.js')],
      { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('close', (code) => {
      running = false;
      const state = readState();
      const batchMs = Date.now() - t0;
      const done = Math.max(0, (state.generation || 0) - before);
      resolve({ status: code === 0 ? 200 : 500, body: Object.assign({}, state, {
        generationsThisRun: done, batchRunMs: batchMs,
        generationsPerMinute: done ? Math.round(done / (batchMs / 60000) * 10) / 10 : 0,
        runnerOutput: out.trim(), runnerError: err.trim() || undefined,
        controlApplied: (state.controlApplied || state.status) + ' via live endpoint, keeper 9'
      }) });
    });
  });
}
const server = http.createServer((req, res) => {
  const send = (status, body) => { res.writeHead(status, CORS); res.end(JSON.stringify(body)); };
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
    .toString().split(',')[0].trim();
  if (!rateOk(ip)) return send(429, { verdict: 'contradicted',
    error: 'rate limit: slow down, keeper 9', keeper: 9 });
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && (url.pathname === '/state' || url.pathname === '/'))
    return send(200, readState());
  if (req.method === 'POST' && (url.pathname === '/loop' || url.pathname === '/')) {
    let raw = '';
    req.on('data', d => { raw += d; if (raw.length > 65536) req.destroy(); });
    req.on('end', async () => {
      let body = {};
      try { body = JSON.parse(raw || '{}'); } catch (e) {}
      const r = await runBatch(body.batch ?? body.batchSize, body.control);
      send(r.status, r.body);
    });
    return;
  }
  send(405, { verdict: 'contradicted', error: 'GET /state or POST /loop only, keeper 9', keeper: 9 });
});
if (require.main === module) {
  server.listen(PORT, () => console.log(
    'maat-backend-server on http://localhost:' + PORT +
    '  POST /loop {batch,control}  GET /state  keeper 9'));
}
module.exports = { server, rateOk };
