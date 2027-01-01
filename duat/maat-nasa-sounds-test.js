'use strict';
const M=require('./maat-nasa-sounds.js');
let pass=0,fail=0;
function ok(name,cond){if(cond){pass++;console.log('pass '+name);}else{fail++;console.log('FAIL '+name);}}
ok('source saved',M.SOURCE.url==='https://www.nasa.gov/sounds-from-beyond/'&&M.SOURCE.accessed==='2027-01-01');
ok('catalog verified count 14',M.CATALOG.length===14);
ok('catalog kinds honest',M.CATALOG.some(c=>c.kind==='actual-microphone')&&M.CATALOG.some(c=>c.kind==='seismometer-sonification')&&M.CATALOG.some(c=>c.kind==='radio-emission-conversion'));
ok('juno radio not vacuum sound',M.CATALOG.find(c=>c.id==='juno-ganymede').note.includes('Not sound traveling'));
ok('marsquake sonification',M.CATALOG.find(c=>c.id==='insight-quake37').note.includes('sped up'));
ok('all documented',M.CATALOG.every(c=>c.verdict==='documented'));
ok('assert proven alien-style refused',M.assertClaim('All NASA space sounds are direct microphone recordings','proven').refused===true);
ok('unknown claim refused',M.assertClaim('NASA recorded aliens','proven').refused===true);
for(const id of Object.keys(M.PROFILES)){
  const lab=M.runLab(id,{snrDb:12,beta:2.5});
  ok('lab '+id+' snr target',Math.abs(lab.measuredSnrDb-12)<0.01);
  ok('lab '+id+' labeled recreation',lab.label.includes('not agency audio'));
}
const strong=M.runLab('mars-laser',{snrDb:20,threshold:1.5});
ok('strong detected',strong.detected===true&&strong.peakSigma>=1.5);
const noise=M.coloredNoise(4000,2.5,1);
ok('black noise unit rms',Math.abs(M.rms(noise)-1)<1e-6);
ok('freq sector keeper high',M.freqToSector(3900)===9&&M.SECTOR_ROLE[9]==='keeper');
ok('freq sector low circuit',M.freqToSector(45)===1);
ok('sector roles flip',M.SECTOR_ROLE[3]==='flip'&&M.SECTOR_ROLE[6]==='flip');
const tr=M.trainGlyphFeed({});
console.log('glyph feed baseline '+(tr.baselineAccuracy*100).toFixed(1)+'% held-out '+(tr.heldOutAccuracy*100).toFixed(1)+'%');
ok('glyph training improves',tr.heldOutAccuracy>tr.baselineAccuracy&&tr.heldOutAccuracy>0.8);
ok('training deterministic',M.trainGlyphFeed({}).heldOutAccuracy===tr.heldOutAccuracy);
ok('examples verdict',tr.examples.every(e=>e.verdict==='documented'));
ok('freq table 17 profiles US first',M.FREQ_TABLE.length===17&&M.FREQ_TABLE.slice(0,5).every(f=>f.agency==='NASA (US)'));
ok('verified freq ingenuity+rosetta',M.FREQ_TABLE.filter(f=>f.verified).length===2&&M.FREQ_TABLE.find(f=>f.id==='mars-ingenuity').dominantHz===84&&M.FREQ_TABLE.find(f=>f.id==='rosetta-comet').dominantHz===450);
ok('unverified labeled recreation',M.FREQ_TABLE.filter(f=>!f.verified).every(f=>f.basis.includes('not measured')||f.basis.includes('recreation')));
ok('freq feeds sector/tone/filter',M.FREQ_TABLE.every(f=>f.sector>=1&&f.sector<=9&&f.glyphToneHz===700+(f.sector-1)*150&&f.filterCenterHz===f.dominantHz));
ok('profile training from frequencies',M.profileTraining().length===680&&M.profileTraining().every(e=>e.glyphToneHz>0));
ok('real audio 7 NASA wav links',M.REAL_AUDIO.length===7&&M.REAL_AUDIO.every(r=>r.url.startsWith('https://www.nasa.gov/wp-content/uploads/')&&r.url.endsWith('.wav')));
ok('real audio kinds labeled',M.REAL_AUDIO.filter(r=>r.kind.includes('microphone')).length===5&&M.REAL_AUDIO.some(r=>r.label.includes('sonification'))&&M.REAL_AUDIO.some(r=>r.label.includes('Radio')));
ok('real audio credits present',M.REAL_AUDIO.every(r=>r.credit.length>5));
ok('ingenuity real url',M.REAL_AUDIO.find(r=>r.id==='mars-ingenuity').url.includes('ingenuity'));
ok('agency catalog 12',M.AGENCY_CATALOG.length===12);
ok('huygens titan sounds',M.AGENCY_CATALOG.filter(a=>a.id.startsWith('huygens')).length===2&&M.CLAIMS.some(c=>c.text.includes('Huygens HASI')&&c.verdict==='documented')&&M.FREQ_TABLE.filter(f=>f.id.startsWith('huygens')).every(f=>!f.verified&&f.sector>=1));
ok('agency order ESA JAXA CSA',M.AGENCY_CATALOG.some(a=>a.agency==='ESA')&&M.AGENCY_CATALOG.some(a=>a.agency==='ESA/JAXA')&&M.AGENCY_CATALOG.some(a=>a.agency==='NASA/ESA/CSA'));
ok('agency link only official',M.AGENCY_CATALOG.every(a=>a.playMode==='link-only'&&(a.sourceUrl.includes('esa.int')||a.sourceUrl.includes('esawebb.org'))));
ok('rosetta not CC',M.AGENCY_CATALOG.find(a=>a.id==='rosetta-comet').license.includes('NOT CC'));
ok('cluster CC BY-SA',M.AGENCY_CATALOG.filter(a=>a.id.startsWith('cluster')).every(a=>a.license.includes('CC BY-SA')));
ok('philae actual vibration',M.AGENCY_CATALOG.find(a=>a.id==='philae-touchdown').kind==='actual-mechanical-vibration');
ok('bepi sonifications documented',M.AGENCY_CATALOG.filter(a=>a.id.startsWith('bepi')).length===4&&M.AGENCY_CATALOG.filter(a=>a.id.startsWith('bepi')).every(a=>a.kind.includes('sonification')&&a.verdict==='documented'));
ok('webb not actual claim contradicted',M.assertClaim('Webb sonifications are actual sounds recorded in space','proven').refused===true);
ok('us first order',M.US_FIRST.order.startsWith('America first')&&M.AGENCY_ORDER[0].includes('America first'));
ok('other agencies honest',M.OTHER_AGENCIES.note.includes('ISRO')&&M.OTHER_AGENCIES.note.includes('nothing invented'));
ok('agency freq feeds code',M.AGENCY_CATALOG.every(a=>{const f=M.FREQ_TABLE.find(x=>x.id===a.id);return f&&f.sector>=1&&f.glyphToneHz>0&&f.filterCenterHz===f.dominantHz;}));

ok('world registry 15 America first',M.worldSources().length===15&&M.worldSources()[0].id==='us'&&M.worldSources()[0].country.includes('America first'));
ok('world countries complete',['esa-europe','japan','canada','india','china','russia','uk','france','germany','italy','australia','brazil','south-korea','uae'].every(id=>M.worldSources().some(w=>w.id===id)));
ok('world query india',M.queryWorld('india')[0].agency.includes('ISRO'));
ok('world query regulator FCC',M.queryWorld('FCC')[0].id==='us');
ok('world sounds honest thin',M.worldSources().filter(w=>w.soundsStatus==='none-found-thin').length>=9&&M.worldSources().find(w=>w.id==='us').soundsStatus==='verified');
ok('world claims source verdict',M.worldClaims().length===17&&M.worldClaims().every(c=>c.source&&c.verdict&&c.test));
ok('world transmitted contradicted',M.worldClaims().find(c=>c.text.includes('transmitted')).verdict==='contradicted');
ok('world freq to glyph',M.worldFreqToGlyph(84).sector===2&&M.worldFreqToGlyph(84).glyphToneHz===850&&M.worldFreqToGlyph(84).keeper===9);
ok('world radio frequencies verified',M.WORLD_RADIO_FREQUENCIES.length===6&&M.WORLD_RADIO_FREQUENCIES.every(r=>r.verified&&r.source.includes('amsat.org')));
ok('radio sector mapping',M.radioFreqToSector(145.9)>=1&&M.radioFreqToSector(10489)===9);
ok('world profiles training lab',M.WORLD_PROFILES.length===15&&M.worldTraining().length===300&&M.runWorldLab('india',{snrDb:12}).label.includes('not agency audio'));
ok('world topics six',M.WORLD_TOPICS.length===6);
ok('world data portals urls or null honest',M.worldSources().every(w=>w.dataPortal.name&&(w.dataPortal.url===null||w.dataPortal.url.startsWith('http'))));

console.log('freq table '+M.FREQ_TABLE.map(f=>f.id+' '+f.dominantHz+'Hz->sector'+f.sector+'/'+f.role+' tone'+f.glyphToneHz+'Hz'+(f.verified?' verified':' recreation')).join(' | '));
console.log('maat-nasa-sounds-test: '+pass+'/'+(pass+fail)+' passed');
if(fail)process.exit(1);
// WORLD registry added into MAAT (appended checks run via second pass below)
