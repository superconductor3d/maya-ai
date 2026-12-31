const fs=require('fs');const {parseMaat,queryMaat,balanceMaat}=require('./maat.js');
const c=parseMaat(fs.readFileSync(__dirname+'/seed.maat','utf8'));
let pass=0;function t(n,ok){if(!ok)throw new Error(n);pass++;console.log('pass',n)}
t('3 claims',c.length===3);t('query moors',queryMaat(c,'moors').length===1);t('verdict required',(()=>{try{parseMaat('claim "x" { }');return false}catch(e){return true}})());t('balance',balanceMaat(c[0]).truth);t('json',JSON.parse(JSON.stringify(c)).length===3);
console.log(pass+'/5 tests pass');
