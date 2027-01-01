/* MAAT glyph training tests. Run: node duat/maat-glyph-training-test.js */
'use strict';
const G = require('./maat-glyph-trainer.js');
const T = require('./maat-target.js');
let pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } }
function eq(name, a, b) { ok(name + ' (' + JSON.stringify(a) + ' vs ' + JSON.stringify(b) + ')',
  JSON.stringify(a) === JSON.stringify(b)); }

const data = G.buildDataset(9);
ok('train triples present', data.train.length > 150);
ok('held-out triples present', data.held.length > 100);
ok('all glyph strings real encoder output (round-trip)',
  data.train.concat(data.held).every(it => T.encodeGlyphs(T.decodeGlyphs(it.glyph)) === it.glyph));
ok('circuit/flip/keeper triples', ['circuit:1','circuit:5','flip:3','flip:6','keeper:9']
  .every(m => data.train.some(i => i.meaning === m)));
ok('all 6 verdicts in triples', G.VERDICTS.every(v => data.train.some(i => i.meaning === 'verdict:' + v)));
ok('all balance values in triples', G.BALANCE.every(b => data.train.some(i => i.meaning === 'balance:' + b)));
ok('claim records carry verdict', data.train.filter(i => i.kind === 'claim')
  .every(i => G.VERDICTS.indexOf(i.verdict) >= 0));
ok('program triples are executable modules', data.train.filter(i => i.kind === 'program')
  .every(i => Array.isArray(T.run(T.decodeGlyphs(i.glyph)).output)));

const r = G.train({ generations: 24 });
eq('history generations+1 rows', r.history.length, 25);
ok('held-out accuracy improves', r.summary.accuracyEnd > r.summary.accuracyStart);
eq('held-out accuracy ends 100%', r.summary.accuracyEnd, 1);
eq('generation accuracy ends 100%', r.summary.generationEnd, 1);
eq('verdict accuracy ends 100%', r.summary.verdictEnd, 1);
ok('recognition speed improves native vs dictionary',
  r.summary.speedEndGlyphsPerSec > r.summary.speedStartGlyphsPerSec);
ok('latency drops', r.summary.latencyEndMs < r.summary.latencyStartMs);
eq('final path native-weights', r.history[r.history.length - 1].path, 'native-weights');
eq('initial path dictionary-search', r.history[0].path, 'dictionary-search');
ok('examples captured', r.examples.length > 0);

const np = G.nativeProof(50);
eq('glyph-native output identical to human', np.glyphOutput, np.humanOutput);
eq('glyph-native output is circuit flip keeper', np.glyphOutput, [1,2,4,8,7,5,3,6,9]);
ok('glyph-native faster than translate-first', np.nativeSpeedup > 1);

const cor = G.corruptionRefusal(40);
eq('corrupted glyph refused all trials', cor.refused, cor.total);

/* determinism: accuracy curve identical on rerun (speed may vary) */
const r2 = G.train({ generations: 24 });
eq('deterministic accuracy curve',
  r.history.map(h => h.heldOutAccuracy), r2.history.map(h => h.heldOutAccuracy));
eq('deterministic generation curve',
  r.history.map(h => h.generationAccuracy), r2.history.map(h => h.generationAccuracy));

console.log('maat-glyph-training-test: ' + pass + '/' + (pass + fail) + ' passed');
process.exit(fail ? 1 : 0);
