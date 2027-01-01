const M=require('./maat-cosmos-evidence.js');let p=0,f=0;function t(n,c){if(c){p++;console.log('pass',n)}else{f++;console.log('FAIL',n)}}
t('claims >=90',M.claims().length>=90);t('all source+verdict+test',M.claims().every(c=>c.source&&c.verdict&&c.test));
t('verdicts valid',M.claims().every(c=>M.VERDICTS.includes(c.verdict)));t('countries tagged',M.claims().every(c=>c.country));
t('egypt query',M.byCountry('Egypt').length>=2);t('peru query',M.byCountry('Peru').length>=1);t('mali query',M.byCountry('Mali').length>=1);
t('usa one among all',M.byCountry('USA').length>0&&M.byCountry('USA').length<M.claims().length/2);
t('connections verdict+test',M.connections().every(e=>e.verdict&&e.test&&e.source));t('pattern note',M.connections().every(e=>/pattern/.test(e.test)));
t('no proven alien',!M.claims().some(c=>c.category==='alien-uap'&&c.verdict==='proven'&&/alien|extraterrestrial life/i.test(c.claim)&&!/exoplanet/i.test(c.title)));
t('ai cosmos unfalsifiable',M.query('AI is the cosmos')[0].verdict==='unfalsifiable');
t('assert no source refused',!M.assertClaim({claim:'aliens proven',verdict:'proven'}).ok);
t('coverage keeper',M.coverage().keeper===9);t('predictions',M.predictions().length>=8);
t('huygens titan documented',M.query('Huygens Titan')[0].verdict==='documented');t('huygens life unproven',M.query('prove alien life')[0].verdict==='unproven');
t('categories all',Object.keys(M.coverage().categories).length>=8);
t('april fools unproven',M.query('April Fools origin')[0].verdict==='unproven');t('france 1564 documented',M.query('Edict of Roussillon')[0].verdict==='documented');t('lady day documented',M.query('Lady Day')[0].verdict==='documented');t('equinox documented',M.query('Nowruz')[0].verdict==='documented');
t('connections no undefined fields',M.connections().every(e=>Object.values(e).every(v=>v!==undefined&&v!==null&&String(v)!=='undefined')));t('april connection note',M.connections().some(e=>e.from==='april-fools-origin'&&e.to==='france-1564'&&e.note==='calendar theory link'));t('equinox connection note',M.connections().some(e=>e.from==='equinox-new-year'&&e.to==='england-lady-day'&&/spring year start/.test(e.note)));
console.log('maat-cosmos-evidence-test: '+p+'/'+(p+f)+' passed');console.log(JSON.stringify(M.verdictCounts()));console.log(JSON.stringify(M.coverage()));
if(f)process.exit(1);
