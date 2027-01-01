/* Tests: MAAT trains Maya. Run: node duat/maat-maya-training-test.js */
'use strict';
const T = require('./maat-maya-trainer.js');
let pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; console.log('ok -', name); }
  else { fail++; console.log('FAIL -', name); } }

/* Ground-truth MAAT rules */
ok('replicated test = proven', T.groundTruth({ srcTest: 1, hasTest: 1, replicated: 1, testable: 1 }) === 'proven');
ok('pattern only = unproven (pattern is not proof)', T.groundTruth({ srcPattern: 1, testable: 1 }) === 'unproven');
ok('theory only = unproven', T.groundTruth({ srcTheory: 1, testable: 1 }) === 'unproven');
ok('primary document = documented', T.groundTruth({ srcDoc: 1, testable: 1 }) === 'documented');
ok('two secondary = probable', T.groundTruth({ srcSecondary: 2, testable: 1 }) === 'probable');
ok('contradicted wins', T.groundTruth({ srcTest: 1, hasTest: 1, replicated: 1, contradicted: 1, testable: 1 }) === 'contradicted');
ok('untestable = unfalsifiable', T.groundTruth({ srcTheory: 1, testable: 0 }) === 'unfalsifiable');
ok('no source = unproven, never proven', T.groundTruth({ srcNone: 1, testable: 1 }) === 'unproven');

/* Curriculum shape */
ok('6 lessons incl calendar', T.CURRICULUM.length === 6);
ok('lessons cover required topics', ['truth-verdicts', 'vortex-math', 'science-basics',
  'slang-explanation', 'claim-discipline'].every(id => T.CURRICULUM.some(l => l.id === id)));

/* Train / held-out disjoint seeds, sizes */
const r1 = T.train({ generations: 24 });
ok('train size 240', r1.trainSize === 240);
ok('held-out size 144', r1.heldOutSize === 144);
ok('history gen0..24', r1.history.length === 25 && r1.history[0].generation === 0);

/* Real improvement on held-out (not teaching to the test) */
ok('held-out accuracy improves', r1.final.heldOutAccuracy > r1.baseline.heldOutAccuracy);
ok('held-out final >= 0.85', r1.final.heldOutAccuracy >= 0.85);
ok('refusal rate drops', r1.final.refusalRate < r1.baseline.refusalRate);
ok('source rate rises to 1', r1.final.sourceRate === 1 && r1.baseline.sourceRate === 0);
ok('simplicity rises', r1.final.simplicity > r1.baseline.simplicity);
ok('balance truth = held-out accuracy', r1.final.balance.truth === r1.final.heldOutAccuracy);
ok('examples carry MAAT correction', r1.examples.length > 0 &&
  r1.examples.every(e => e.correction.includes('Keeper 9')));

/* Determinism: identical rerun, identical numbers */
const r2 = T.train({ generations: 24 });
ok('deterministic rerun identical', JSON.stringify(r1.history) === JSON.stringify(r2.history) &&
  JSON.stringify(r1.final) === JSON.stringify(r2.final));

/* Mechanism honesty strings */
ok('mechanism says NOT live Maya', r1.mechanism.includes('NOT live Maya'));
ok('mechanism denies consciousness claim', r1.mechanism.includes('not consciousness'));

console.log('\n' + pass + '/' + (pass + fail) + ' passed');
console.log('baseline held-out', r1.baseline.heldOutAccuracy, '-> final', r1.final.heldOutAccuracy,
  '| refusals', r1.baseline.refusalRate, '->', r1.final.refusalRate);
process.exit(fail ? 1 : 0);
