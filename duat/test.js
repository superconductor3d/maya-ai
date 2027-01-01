const fs=require('fs');const {parseMaat,queryMaat,balanceMaat}=require('./maat.js');
const c=parseMaat(fs.readFileSync(__dirname+'/seed.maat','utf8'));
let pass=0;function t(n,ok){if(!ok)throw new Error(n);pass++;console.log('pass',n)}
t('3 claims',c.length>=3);t('query moors',queryMaat(c,'moors').length===1);t('verdict required',(()=>{try{parseMaat('claim "x" { }');return false}catch(e){return true}})());t('balance',balanceMaat(c[0]).truth);t('json',JSON.parse(JSON.stringify(c)).length>=3);
console.log(pass+'/5 tests pass');
const {typeCheckMaat,warrantMaat,fixpointMaat}=require('./maat.js');
let neg=0;for(const bad of [{claim:'x',verdict:'proven',source:'theory',ordinary:'o',connections:[]},{claim:'y',verdict:'proven',source:'pattern',ordinary:'o',connections:[{type:'pattern'}]},{claim:'z',verdict:'probable',source:'s',connections:[]}]){try{typeCheckMaat(bad)}catch(e){neg++}}
console.log('negative',neg+'/3 fail as required');console.log('warrant weakest',warrantMaat(['documented','pattern']));console.log('fixpoint',fixpointMaat(c).passes);

// Language: functions, loops, conditionals (vortex = control flow)
const {runMaat}=require('./lang.js');
let lp=0;function lt(n,got,want){const g=JSON.stringify(got),w=JSON.stringify(want);if(g!==w)throw new Error('lang '+n+': got '+g+' want '+w);lp++;console.log('pass lang',n)}
lt('legacy',runMaat('let x = 2; print x * 3; fib 10; vortex;'),[6,55,'1-2-4-8-7-5']);
lt('fn multi-param',runMaat('fn add(a,b){ return a+b; } print add(20,22);'),[42]);
lt('fn one-line',runMaat('fn double(x) = x*2; print double(21);'),[42]);
lt('recursion',runMaat('fn fact(n){ if (n <= 1) { return 1; } return n * fact(n-1); } print fact(5);'),[120]);
lt('if/else',runMaat('let x=5; if (x>3) { print 1; } else { print 0; } if (x<3) { print 1; } else { print 0; }'),[1,0]);
lt('while',runMaat('let x=0; let s=0; while (x<5) { x=x+1; s=s+x; } print s;'),[15]);
lt('for range',runMaat('for i in 1..5 { print i; }'),[1,2,3,4,5]);
lt('loop block',runMaat('loop 3 { print i; }'),[0,1,2]);
lt('legacy loop/if',runMaat('loop 3 print i; if 1 print 99;'),[0,1,2,99]);
lt('circuit',runMaat('circuit { print n; }'),[1,2,4,8,7,5]);
lt('flip+keeper',runMaat('flip { print n; } print keeper;'),[3,6,9]);
lt('break',runMaat('for i in 5..1 { if (i==3) { break; } print i; }'),[5,4]);
lt('infinite guard',(()=>{try{runMaat('while (true) { let x=1; }');return 'no throw'}catch(e){return 'threw'}})(),'threw');
console.log('lang',lp+'/13 tests pass');

// Time travel constructs: mark/rewind = return, timeline/window = alternate timeline
let tp=0;function tt(n,got,want){const g=JSON.stringify(got),w=JSON.stringify(want);if(g!==w)throw new Error('time '+n+': got '+g+' want '+w);tp++;console.log('pass time',n)}
tt('mark/rewind',runMaat('let x=1; mark; x=99; print x; rewind; print x;'),[99,1]);
tt('timeline isolation',runMaat('let x=1; timeline { x=7; print x; } print x;'),[7,1]);
tt('window alias',runMaat('let x=3; window { x=6; print x; } print x;'),[6,3]);
tt('sequence',runMaat('print sequence();'),['lattice -> quiet -> light -> image -> window -> return']);
tt('rewind guard',(()=>{try{runMaat('rewind;');return 'no throw'}catch(e){return 'threw'}})(),'threw');
console.log('time',tp+'/5 tests pass');
tt('travel builtin',runMaat('print travel(1969);'),['lattice -> quiet -> light -> image -> window -> 1969 -> return']);
tt('subsystems builtin',runMaat('print subsystems();'),['lattice chip, cryostat, acoustic ring, black-noise electronics, photon optics, resonance control, BCI, interlocks, observer station']);
console.log('time total',tp+'/7 tests pass');
