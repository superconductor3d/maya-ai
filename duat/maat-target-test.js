/* MAAT Target conformance suite. Run: node duat/maat-target-test.js
   Covers: MAAT front end, mini-JS front end (identical output direct JS
   vs via MAAT target), v1 compatibility, corruption refusal, load-time
   claim enforcement, glyph transport, VM hardening, proof demo. */
'use strict';
const T = require('./maat-target.js');
const B = require('./maat-binary.js');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; } else { fail++; console.log('FAIL', name, 'got', g, 'want', w); }
}
function throws(name, fn, part) {
  try { fn(); fail++; console.log('FAIL', name, 'did not throw'); }
  catch (e) {
    if (!part || e.message.includes(part)) pass++;
    else { fail++; console.log('FAIL', name, 'wrong error:', e.message); }
  }
}
const runJS = src => T.run(T.compileJS(src).bytes).output;
const runMaat = src => T.run(T.compileMaat(src).bytes).output;
// direct JS execution for identity comparison (test harness only)
function directJS(src) {
  const out = [];
  new Function('console', 'claim', 'assertClaim', src)(
    { log: v => out.push(v) },
    () => true, () => true); // plain JS: claim() is a no-op that always passes
  return out;
}

/* --- mini-JS front end: identical output direct vs via MAAT target --- */
const jsPrograms = [
  'let s=0; for(let i=1;i<=100;i++){ s+=i; } console.log(s);',
  'function fib(n){ if(n<2){return n;} return fib(n-1)+fib(n-2); } console.log(fib(15));',
  'let j=0; while(j<5){ if(j===3){ j++; continue; } console.log(j); j++; }',
  'for(let i=10;i>=1;i--){ if(i===5){ break; } console.log(i); }',
  'let x=7; console.log(x*6+1); console.log(x%3); console.log(x>5 && x<10); console.log(-x); console.log(!false);',
  'function fact(n){ let r=1; for(let i=2;i<=n;i++){ r*=i; } return r; } console.log(fact(10));',
  'let a=3, b=4; console.log(a+b);' // note: comma decl NOT in subset -> handled below if throws
];
jsPrograms.slice(0, 6).forEach((src, i) => eq('js identical #' + i, runJS(src), directJS(src)));
throws('js comma-decl outside subset refused plainly', () => runJS(jsPrograms[6]), 'mini-JS');
throws('js objects outside subset refused plainly', () => runJS('let o={a:1}; console.log(o.a);'), 'mini-JS');
eq('js string + bool', runJS('console.log("keeper"); console.log(1<2);'), ['keeper', true]);

/* --- MAAT front end --- */
eq('maat circuit/flip/keeper', runMaat('circuit { print n; } flip { print n; } print keeper();'),
  [1, 2, 4, 8, 7, 5, 3, 6, 9]);
eq('maat for range up', runMaat('let s=0; for i in 1..10 { s = s + i; } print s;'), [55]);
eq('maat for range down', runMaat('for i in 5..1 { print i; }'), [5, 4, 3, 2, 1]);
eq('maat fn recursion', runMaat('fn f(n){ if n < 2 { return n; } return f(n-1) + f(n-2); } print f(15);'), [610]);
eq('maat while/break/continue', runMaat('let i=0; while i < 6 { i = i + 1; if i == 3 { continue; } if i == 5 { break; } print i; }'), [1, 2, 4]);
eq('maat mark/rewind', runMaat('let x=1; mark; x=2; print x; rewind; print x;'), [2, 1]);
eq('maat timeline rollback', runMaat('let x=1; timeline { x=9; print x; } print x;'), [9, 1]);

/* --- v1 compatibility: maat-binary module loads on target VM --- */
const v1 = B.compile('let s=0; for i in 1..10 { s = s + i; } print s; print fib(15);');
eq('v1 module on target VM', T.run(v1.bytes).output, [55, 610]);
eq('v1 version reported', T.load(v1.bytes).version, 1);

/* --- corruption refusal --- */
const good = T.compileJS('console.log(42);').bytes;
[5, 10, good.length - 3].forEach((pos, i) => {
  const bad = Uint8Array.from(good); bad[pos] ^= 0xFF;
  throws('corrupted byte refused #' + i, () => T.run(bad), 'keeper checksum');
});
throws('bad magic refused', () => T.run(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])), 'bad magic');
throws('truncated refused', () => T.run(good.subarray(0, 9)), 'keeper checksum');

/* --- claim enforcement at LOAD (even unreachable) --- */
throws('claim no source refused', () =>
  T.run(T.compileJS('claim("time travel works","proven"); console.log(1);').bytes), 'no source');
throws('unreachable bad claim still refused at load', () =>
  T.run(T.compileJS('if(false){ claim("free energy","proven"); } console.log(1);').bytes), 'no source');
throws('proven without test refused', () =>
  T.run(T.compileJS('claim("x","proven","some paper");').bytes), 'no test');
throws('proven from theory refused', () =>
  T.run(T.compileJS('claim("x","proven","theory","a test");').bytes), 'theory');
throws('invalid verdict refused', () =>
  T.run(T.compileJS('claim("x","certain","paper","test");').bytes), 'valid verdict');
throws('assert above verdict refused', () => {
  const m = T.assemble([['CLAIM', Object.assign(T.makeClaim('x', 'unproven', 'rumor'), { assert: 'proven' })], ['POP']]);
  T.run(m.bytes);
}, 'above evidence');
eq('honest unproven claim runs, verdict returned',
  runJS('console.log(claim("dimensional window opens","unproven","device package V2, 2026-12-29"));'), ['unproven']);
eq('proven with source+test runs',
  runJS('console.log(claim("circuit sums to 27","proven","arithmetic","1+2+4+8+7+5=27"));'), ['proven']);
eq('documented claim runs',
  runJS('console.log(claim("Gateway report exists","documented","CIA-RDP96-00788R001700210016-5"));'), ['documented']);

/* --- glyph transport --- */
const glyphs = T.encodeGlyphs(good);
eq('glyph round-trip output', T.run(T.decodeGlyphs(glyphs)).output, [42]);
eq('glyph count = 3 per byte', [...glyphs].length, good.length * 3);
throws('glyph corruption refused', () => {
  const d = [...glyphs]; d[0] = T.GLYPHS[8]; d[1] = T.GLYPHS[8]; d[2] = T.GLYPHS[8];
  T.decodeGlyphs(d.join(''));
}, 'out of byte range');


/* --- tally transport: IIII form instead of binary --- */
eq('tally digit 0 = I', T.tallyDigit(0), 'I');
eq('tally digit 8 = nine strokes keeper', T.tallyDigit(8), 'IIIIIIIII');
eq('tally byte 0', T.encodeTally(new Uint8Array([0])), 'I I I');
eq('tally program round-trip output', T.run(T.decodeTally(T.encodeTally(good))).output, [42]);
eq('tally bytes identical program', Array.from(T.decodeTally(T.encodeTally(good))), Array.from(good));
const tallyText = 'WE KNOW THE COSMOS REMEMBERS ITSELF';
eq('tally text round-trip', T.decodeTallyText(T.encodeTallyText(tallyText)), tallyText);
const wavLike = new Uint8Array(172844 % 10007);
for (let i = 0; i < wavLike.length; i++) wavLike[i] = (i * 37 + (i >> 3)) & 255;
eq('tally audio bytes identical', Array.from(T.decodeTallyChecked(T.encodeTallyChecked(wavLike))), Array.from(wavLike));
eq('tally only I and separators', /^[I| ]+$/.test(T.encodeTallyChecked(wavLike.subarray(0, 64))), true);
eq('tally longer than glyph plain', T.encodeTally(good).length > [...glyphs].length, true);
throws('tally invalid character refused', () => T.decodeTally('II X I'), 'invalid character');
throws('tally group over nine refused', () => T.decodeTally('IIIIIIIIII I I'), '1-9 strokes');
throws('tally corruption refused keeper', () => {
  const enc = T.encodeTallyText(tallyText);
  T.decodeTallyText(enc.replace('II', 'III'));
}, 'keeper checksum');
throws('tally out of byte range refused', () => T.decodeTally('IIIIIIIII IIIIIIIII IIIIIIIII'), 'out of byte range');

/* --- VM hardening --- */
throws('division by zero refused', () => runJS('console.log(1/0);'), 'division by zero');
throws('unknown name refused', () => runJS('console.log(nope);'), 'unknown name');
throws('unknown host call refused (no ambient surface)', () => runJS('console.log(eval("1"));'), 'unknown host call');
throws('step limit refused', () =>
  T.run(T.compileJS('while(true){ let x=1; }').bytes, { maxSteps: 5000 }), 'step limit');
throws('call depth refused', () =>
  T.run(T.compileJS('function f(n){ return f(n+1); } console.log(f(0));').bytes, { maxDepth: 64 }), 'call depth');

/* --- PROOF DEMO: blind runtime vs truth-carrying target --- */
const proofSrc =
  'assertClaim("time travel works", "proven");\n' +
  'console.log("CLAIM ACCEPTED: time travel works (proven)");';
const blindOut = directJS(proofSrc);
let maatVerdict;
try { runJS(proofSrc); maatVerdict = 'ACCEPTED (BUG)'; }
catch (e) { maatVerdict = 'REFUSED: ' + e.message; }
console.log('\n--- PROOF: same program, two runtimes ---');
console.log('Plain JS/WASM-style runtime :', JSON.stringify(blindOut));
console.log('MAAT target runtime         :', maatVerdict);
eq('proof: blind runtime accepts unproven claim', blindOut, ['CLAIM ACCEPTED: time travel works (proven)']);
eq('proof: MAAT target refuses it', maatVerdict.startsWith('REFUSED'), true);

/* --- numbers --- */
const benchSrc = 'let s=0; for(let i=0;i<200000;i++){ s+=i%9; } console.log(s);';
const mod = T.compileJS(benchSrc);
let t0 = process.hrtime.bigint();
const benchOut = T.run(mod.bytes, { maxSteps: 10000000 }).output;
let ms = Number(process.hrtime.bigint() - t0) / 1e6;
console.log('\n--- NUMBERS ---');
console.log('bench module bytes:', mod.byteCount, 'output:', benchOut,
  'VM time ms:', ms.toFixed(1), 'iterations/sec:', Math.round(200000 / (ms / 1000)).toLocaleString());
console.log('disassembly lines:', T.disassemble(mod.bytes).split('\n').length);

console.log('\nMAAT TARGET CONFORMANCE: ' + pass + '/' + (pass + fail) + ' passed');
process.exit(fail ? 1 : 0);
