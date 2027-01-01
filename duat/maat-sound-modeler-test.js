/* MAAT sound modeler tests: tone->sector mapping, sequence order
   identical to maat-audio codec, keeper invariant, ribbon geometry. */
'use strict';
const S = require('./maat-sound-modeler.js');
const A = require('./maat-audio.js');
let pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; console.log('pass ' + name); } else { fail++; console.log('FAIL ' + name); } }
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function throws(fn) { try { fn(); return false; } catch (e) { return /keeper 9/.test(e.message); } }

/* frequencies identical to the audio codec, sync/end included */
ok('freqs match maat-audio', eq(S.FREQS, A.FREQS) && S.SYNC === A.SYNC && S.END === A.END);
ok('tone/gap match maat-audio', S.TONE === A.TONE && S.GAP === A.GAP);

/* digit -> sector bijection 0..8 -> 1..9 */
ok('digit->sector bijection', eq([0,1,2,3,4,5,6,7,8].map(S.digitToSector), [1,2,3,4,5,6,7,8,9]));
ok('sector->digit inverse', [1,2,3,4,5,6,7,8,9].every(s => S.sectorToDigit(S.digitToSector(s - 1)) === s - 1));
ok('keeper sector is value 8', S.digitToSector(8) === 9 && S.KEEPER === 9);

/* roles: circuit gold path, flip pair, keeper */
ok('circuit roles', eq(S.CIRCUIT, [1,2,4,8,7,5]) && S.CIRCUIT.every(s => S.roleOfSector(s) === 'circuit'));
ok('flip roles', eq(S.FLIP, [3,6]) && S.FLIP.every(s => S.roleOfSector(s) === 'flip'));
ok('keeper role', S.roleOfSector(9) === 'keeper');
ok('all 9 sectors classified', [1,2,3,4,5,6,7,8,9].every(s => ['circuit','flip','keeper'].includes(S.roleOfSector(s))));

/* sector angles: 40-degree steps, sector 1 at top */
ok('sector angles 40deg', Math.abs((S.sectorAngle(2) - S.sectorAngle(1)) - Math.PI * 2 / 9) < 1e-12);
ok('sector 1 at top', Math.abs(S.sectorAngle(1) + Math.PI / 2) < 1e-12);

/* frequency -> height monotonic, endpoints exact */
ok('height endpoints', S.heightForDigit(0) === 0 && S.heightForDigit(8) === 1);
ok('height monotonic', [0,1,2,3,4,5,6,7].every(d => S.heightForDigit(d) < S.heightForDigit(d + 1)));

/* sequence order identical to codec toneSequence for a real program */
const prog = A.programToGlyphs('circuit { print n; } flip { print n; } print keeper();');
const digits = A.glyphDigits(prog.glyphs);
ok('digits from glyphs match codec', eq(S.digitsFromGlyphs(prog.glyphs), digits));
ok('event frequencies identical to codec sequence',
  eq(S.frequenciesOf(digits), A.toneSequence(digits)));
const ev = S.toneEvents(digits);
ok('sync first, end last', ev[0].kind === 'sync' && ev[0].freq === 2400 &&
  ev[ev.length - 1].kind === 'end' && ev[ev.length - 1].freq === 400);
ok('event order = page glyph order', ev.slice(1, -1).every((e, i) => e.digit === digits[i] && e.index === i));
ok('event times step 100ms', ev.every((e, i) => Math.abs(e.at - i * 0.1) < 1e-9));

/* keeper invariant: center never moves */
ok('keeper point still center', eq(S.keeperPoint(), [0,0,0]) && eq(S.sectorPoint(9), [0,0,0]));
ok('end event at keeper center', eq(S.eventPoint(ev[ev.length - 1]), [0,0,0]));
ok('keeper invariant across heights', [0, 0.5, 1].every(h => eq(S.sectorPoint(9, h), [0,0,0])));
ok('value-8 glyph tone at keeper center', eq(S.eventPoint(S.toneEvents([8])[1]), [0,0,0]));

/* ring deformation: higher tone = larger radius + lift */
const lo = S.eventPoint(S.toneEvents([0])[1]), hi = S.eventPoint(S.toneEvents([7])[1]);
ok('higher freq lifts point', hi[1] > lo[1]);
const rLo = Math.hypot(lo[0], lo[2]), rHi = Math.hypot(hi[0], hi[2]);
ok('higher freq widens ring', rHi > rLo);

/* ribbon wraps window, keeps order + heights */
const rib = S.ribbonPoints(digits, 100, 72);
ok('ribbon window size', rib.length === 72);
ok('ribbon order preserved', rib.every((p, i) => p.index === rib[0].index + i && p.digit === digits[p.index]));
ok('ribbon heights from freq', rib.every(p => p.height === S.heightForDigit(p.digit)));

/* circuit particle travels the doubling path */
ok('particle starts at sector 1', eq(S.circuitParticle(0), S.sectorPoint(1)));
const mid = S.circuitParticle(1 / 6);
ok('particle reaches sector 2', mid.every((v, i) => Math.abs(v - S.sectorPoint(2)[i]) < 1e-9));

/* envelope matches codec ramps */
ok('envelope silent at edges, full middle',
  S.envelope(0) === 0 && S.envelope(1) === 0 && S.envelope(0.5) === 1 && S.envelope(-1) === 0);

/* refusals */
ok('bad digit refused', throws(() => S.digitToSector(9)) && throws(() => S.freqForDigit(-1)));
ok('bad sector refused', throws(() => S.roleOfSector(10)));

/* stats over the actual page-sized sequence shape */
const st = S.stats(digits);
ok('stats counts sum to glyphs',
  st.counts.circuit + st.counts.flip + st.counts.keeper === digits.length && st.keeper === 9);

console.log('maat-sound-modeler-test: ' + pass + '/' + (pass + fail) + ' passed');
if (fail) process.exit(1);
