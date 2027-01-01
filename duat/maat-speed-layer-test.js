// MAAT speed layer tests. Run: node duat/maat-speed-layer-test.js
'use strict';
const S = require('./maat-speed.js');
const T = require('./maat-target.js');
let pass = 0;
function t(name, cond, detail) {
  if (!cond) throw new Error('speed-layer ' + name + ' ' + (detail || ''));
  pass++; console.log('pass speed-layer', name);
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  // claim cache: pass cached, exact only
  S.clearClaimCache();
  const good = { text: 'circuit sums to 27', verdict: 'proven', source: 'arithmetic', test: '1+2+4+8+7+5=27' };
  const r1 = S.verifyClaim(good), r2 = S.verifyClaim(good);
  t('claim pass then cached', r1.ok && !r1.cached && r2.ok && r2.cached && r2.verdict === 'proven');
  const changedSource = S.verifyClaim({ ...good, source: 'other' });
  t('source change = miss, rechecked', changedSource.ok && !changedSource.cached);
  const changedTest = S.verifyClaim({ ...good, test: 'different' });
  t('test change = miss, rechecked', changedTest.ok && !changedTest.cached);

  // refusals still refuse, cached refusal still refuses
  const bad = { text: 'time travel works', verdict: 'proven' };
  const b1 = S.verifyClaim(bad), b2 = S.verifyClaim(bad);
  t('no-source refused', !b1.ok && /no source/.test(b1.error));
  t('cached refusal still refused', !b2.ok && b2.cached && /no source/.test(b2.error));
  t('proven without test refused', !S.verifyClaim({ text: 'x', verdict: 'proven', source: 'paper' }).ok);
  t('proven from theory refused', !S.verifyClaim({ text: 'x', verdict: 'proven', source: 'theory', test: 't' }).ok);
  t('assert above evidence refused', !S.verifyClaim(
    { text: 'x', verdict: 'unproven', source: 'paper', assert: 'proven' }).ok);
  t('assert at evidence passes', S.verifyClaim(
    { text: 'x', verdict: 'documented', source: 'paper', assert: 'documented' }).ok);
  let threw = false;
  try { S.assertClaim(bad); } catch (e) { threw = /refused, keeper 9/.test(e.message); }
  t('assertClaim throws refusal', threw);

  // source index matches linear
  const entries = Array.from({ length: 1000 }, (_, i) => ({ id: i, source: 'Src-' + i }));
  entries.push({ id: 1000, source: 'src-999' });
  const idx = new S.SourceIndex(entries);
  t('indexed lookup = linear lookup',
    eq(idx.lookup(' SRC-999 ').map(e => e.id), S.linearLookup(entries, 'src-999').map(e => e.id)));
  t('missing source empty', idx.lookup('nope').length === 0 && !idx.has('nope'));

  // memoization pure function identical
  let calls = 0;
  const sq = S.memoize(n => { calls++; return n * n; });
  t('memo identical + cached', sq(9) === 81 && sq(9) === 81 && calls === 1 && sq.stats.hits === 1);

  // fast path: wasm subset, identical output, cached prepare
  const src = 'circuit { print n; } flip { print n; } print keeper;';
  const p1 = S.prepare(src), p2 = S.prepare(src);
  t('prepare cached same object', p1 === p2);
  const fast = await S.runFast(src);
  t('fast output identical', eq(fast.output, [1, 2, 4, 8, 7, 5, 3, 6, 9]), JSON.stringify(fast));
  t('fast engine stated', ['wasm', 'target', 'interpreter'].includes(fast.engine) && !!p1.reason);

  // fallback with plain reason (string program outside wasm subset)
  const strSrc = 'print "maat";';
  const sp = S.prepare(strSrc);
  const sOut = await sp.run();
  t('fallback runs + reason stated', eq(sOut.output, ['maat']) && sp.engine !== 'wasm' && /wasm:/.test(sp.reason),
    sp.engine + ' ' + sp.reason);

  // corrupted module still refused by target loader (speed layer never bypasses)
  const mod = T.compileMaat('print 42;');
  const corrupted = Uint8Array.from(mod.bytes); corrupted[10] ^= 0xff;
  let corruptRefused = false;
  try { T.load(corrupted); } catch (e) { corruptRefused = /keeper checksum|refused/.test(e.message); }
  t('corrupted module refused', corruptRefused);

  // batch serial vs parallel identical verdicts incl refusals
  const claims = Array.from({ length: 1200 }, (_, i) => i % 3 === 0
    ? { text: 'bad ' + i, verdict: 'proven' }
    : { text: 'ok ' + i, verdict: 'documented', source: 'doc-' + i });
  const serial = S.verifyBatchSerial(claims, { cache: false });
  const par = await S.verifyBatch(claims);
  t('batch parallel = serial verdicts',
    eq(par.results.map(r => r.ok), serial.map(r => r.ok)) && par.results.length === 1200);
  t('batch mode honest', ['worker_threads', 'chunked-single-thread'].includes(par.mode), par.mode);
  t('batch refusals preserved', par.results.filter(r => !r.ok).length === 400);

  // benchmark: real numbers, outputs identical, speedups computed
  const bench = await S.benchmark({ progRuns: 30, claimRuns: 5000, sources: 5000, lookups: 5000, batchSize: 2000 });
  t('bench outputs identical', bench.outputsIdentical === true);
  t('bench program numbers', bench.program.before.msPerRun > 0 && bench.program.after.msPerRun > 0 &&
    bench.program.speedup > 1, JSON.stringify(bench.program));
  t('bench claim/source/memo numbers',
    [bench.claim, bench.source, bench.memo].every(r => r.before.msPerRun > 0 && r.after.msPerRun > 0 && r.speedup > 0));
  t('bench batch numbers', bench.batch.serialMs > 0 && bench.batch.parallelMs > 0 && bench.batch.okCount === 2000);
  console.log('bench program speedup', bench.program.speedup.toFixed(1) + 'x engine', bench.program.after.engine);
  console.log('bench claim speedup', bench.claim.speedup.toFixed(1) + 'x');
  console.log('bench source speedup', bench.source.speedup.toFixed(1) + 'x');
  console.log('bench memo speedup', bench.memo.speedup.toFixed(1) + 'x');
  console.log('bench batch', bench.batch.mode, bench.batch.workers, 'workers speedup',
    bench.batch.speedup.toFixed(2) + 'x serial', bench.batch.serialMs.toFixed(1),
    'ms parallel', bench.batch.parallelMs.toFixed(1), 'ms');
  t('stats keeper 9', S.stats().keeper === 9);

  console.log('maat-speed-layer-test: ' + pass + '/' + pass + ' passed');
})().catch(e => { console.error(e); process.exit(1); });
