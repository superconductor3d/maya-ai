/* MAAT Wow! Signal lab tests. Run: node duat/maat-wow-test.js */
'use strict';
var W = require('./maat-wow.js');
var pass = 0, fail = 0;
function t(name, cond) {
  if (cond) { pass++; console.log('pass wow ' + name); }
  else { fail++; console.log('FAIL wow ' + name); }
}
function near(a, b, eps) { return Math.abs(a - b) <= (eps || 1e-6); }

/* sequence decoding: 6 E Q U J 5 -> 6 14 26 30 19 5 */
var seq = W.decodeSequence('6EQUJ5');
t('sequence decodes', JSON.stringify(seq) === '[6,14,26,30,19,5]');
t('peak sigma 30', Math.max.apply(null, seq) === 30);
t('bad sequence char throws', (function () { try { W.decodeSequence('6!'); return false; } catch (e) { return true; } })());

/* envelope: peak mid-transit, symmetric, near zero at edges */
t('envelope peak at 36s', near(W.beamEnvelope(36, 72), 1, 1e-9));
t('envelope symmetric', near(W.beamEnvelope(18, 72), W.beamEnvelope(54, 72), 1e-12));
t('envelope low at edge', W.beamEnvelope(0, 72) < 0.14 && W.beamEnvelope(72, 72) < 0.14);

/* SNR math */
t('snr powers 100x = 20dB', near(W.snrDbFromPowers(100, 1), 20, 1e-9));
t('snr equal powers = 0dB', near(W.snrDbFromPowers(5, 5), 0, 1e-9));
t('snr arrays 10x amplitude = 20dB', near(W.snrDb([10, -10, 10, -10], [1, -1, 1, -1]), 20, 1e-9));

/* colored noise: unit RMS, deterministic per seed, beta changes character */
var n1 = W.coloredNoise(4096, 2.5, 42), n2 = W.coloredNoise(4096, 2.5, 42);
t('noise unit RMS', near(W.rms(n1), 1, 0.05));
t('noise deterministic', JSON.stringify(n1.slice(0, 8)) === JSON.stringify(n2.slice(0, 8)));
var white = W.coloredNoise(4096, 0, 42);
function lag1(xs) { var s = 0; for (var i = 1; i < xs.length; i++) s += xs[i] * xs[i - 1]; return s / (xs.length - 1); }
t('black noise more correlated than white', lag1(n1) > lag1(white) + 0.3);

/* synthesis hits target SNR, labeled simulation */
var r = W.synthesize({ seconds: 6, sampleRate: 8000, beta: 2.5, snrDbTarget: 12, seed: 7 });
t('synth SNR near target', near(r.snrDbMeasured, 12, 0.5));
t('synth labeled simulation', /simulation\/recreation/.test(r.label) && /not the original/.test(r.label));
var quiet = W.synthesize({ seconds: 6, sampleRate: 8000, beta: 2.5, snrDbTarget: -20, seed: 7 });
t('quiet synth SNR near -20', near(quiet.snrDbMeasured, -20, 0.5));

/* detection threshold: strong burst detected, weak not at high threshold */
var strong = W.synthesize({ seconds: 12, sampleRate: 8000, beta: 1, snrDbTarget: 20, seed: 3 });
t('strong burst detected at 6 sigma', W.detectionTest(strong, 6).detected === true);
t('weak burst not detected at 30 sigma', W.detectionTest(quiet, 30).detected === false);

/* verdicts + refusal */
t('all standing claims pass check', W.CLAIMS.every(function (c) { return W.checkClaim(c).ok; }));
t('detection documented', W.CLAIMS[0].verdict === 'documented');
t('artificial origin unproven', W.CLAIMS[1].verdict === 'unproven');
t('alien message unfalsifiable', W.CLAIMS[2].verdict === 'unfalsifiable');
t('recreation-as-original contradicted', W.CLAIMS[5].verdict === 'contradicted');
var refusal = W.refusalDemo();
t('asserting proven alien refused', refusal.ok === false && /refused, keeper 9/.test(refusal.error));
t('no-source claim refused', W.checkClaim({ text: 'x', verdict: 'proven', test: 'y' }).ok === false);
t('proven without test refused', W.checkClaim({ text: 'x', verdict: 'proven', source: 's' }).ok === false);

/* glyph record round-trip via existing target module */
try {
  var T = require('./maat-target.js');
  var bytes = W.CLAIMS.map(function (c) { return W.RANK[c.verdict]; });
  var glyphs = T.encodeGlyphs(bytes);
  var back = Array.prototype.slice.call(T.decodeGlyphs(glyphs));
  t('glyph verdict record round-trips', JSON.stringify(back) === JSON.stringify(bytes));
} catch (e) { t('glyph verdict record round-trips (' + e.message + ')', false); }

console.log('maat-wow-test: ' + pass + '/' + (pass + fail) + ' passed');
if (fail) process.exit(1);
