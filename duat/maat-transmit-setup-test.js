const M=require('./maat-transmit-setup.js');let p=0,f=0;function t(n,c){c?(p++,console.log('pass',n)):(f++,console.log('FAIL',n));}
t('ceilings transmitted false',M.interlock({}).transmitted===false&&M.interlock({}).missing.length===8);
t('all green ready but code sends no RF',(()=>{let s={};M.INTERLOCKS.forEach(k=>s[k]=true);let r=M.interlock(s);return r.readyToTransmit&&r.transmitted===false;})());
t('US path exam 35/26 pool',/35/.test(M.US_PATH.exam)&&/2026-2030/.test(M.US_PATH.pool));
t('fees dated verify',/2027-01-27/.test(M.US_PATH.fees.fccApplication));
t('countries >=15 equal',M.COUNTRIES.length>=15&&M.COUNTRIES.some(c=>c.regulator==='Ofcom')&&M.COUNTRIES.some(c=>c.regulator==='ICASA'));
t('iaru regions',!!M.IARU_REGIONS[1]&&!!M.IARU_REGIONS[2]&&!!M.IARU_REGIONS[3]);
t('satellites ISS APRS',M.SATELLITES[0].uplinkMHz===145.825&&M.SATELLITES.length>=7);
t('packet NOCALL not transmitted',M.packet().callsign==='NOCALL'&&M.packet().transmitted===false);
t('doppler sign',M.dopplerHz(145.825,7)>0&&M.dopplerHz(145.825,-7)<0);
t('practice score',M.scorePractice(M.PRACTICE.map(q=>q.correct)).percent===100);
t('glyph keeper',M.glyphDrill().keeper===9);
t('accounts his step',M.ACCOUNTS.every(a=>a.hisStep&&a.url.startsWith('https://')));
t('bom tiers',M.BOM.length===3);
t('free path first $0',M.FREE_PATH.length>=8&&M.freeTotal().freeCost===0&&M.FREE_PATH.some(x=>/Laurel/.test(x.item)));
t('unavoidable FCC fee plain',/UNAVOIDABLE/.test(M.UNAVOIDABLE_FEE.note)&&/35/.test(M.UNAVOIDABLE_FEE.cost));
t('paid optional separated',M.PAID_OPTIONAL.length>=3&&M.PAID_OPTIONAL.every(x=>/Optional|optional|estimate|verify/.test(x.note+x.cost)));
t('free sources sounds data',M.FREE_SOURCES.length>=5&&M.FREE_SOURCES.some(x=>/NASA Sounds/.test(x.name)));
console.log(`maat-transmit-setup-test: ${p}/${p+f} passed`);process.exit(f?1:0);
