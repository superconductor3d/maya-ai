/* MAAT audio code + satellite packet prep tests. No RF transmitted. */
'use strict';
const A=require('./maat-audio.js'), T=require('./maat-target.js');
let pass=0,fail=0;
const eq=(n,g,w)=>{JSON.stringify(g)===JSON.stringify(w)?pass++:(fail++,console.log('FAIL',n,g,w));};
const ok=(n,c)=>{c?pass++:(fail++,console.log('FAIL',n));};
const throws=(n,fn,p)=>{try{fn();fail++;console.log('FAIL',n,'no throw');}catch(e){(!p||e.message.includes(p))?pass++:(fail++,console.log('FAIL',n,e.message));}};

eq('freq mapping 0..8',A.FREQS,[700,850,1000,1150,1300,1450,1600,1750,1900]);
const r=A.audioRoundTrip('circuit { print n; } flip { print n; } print keeper();',8000);
eq('audio round-trip VM identical',r.output,[1,2,4,8,7,5,3,6,9]);
ok('audio identical flag',r.identical===true);
ok('digits = 3 per byte',r.digits.length===r.byteCount*3);
const r2=A.audioRoundTrip('let s=0; for i in 1..10 { s=s+i; } print s;',44100);
eq('audio round-trip 44.1k',r2.output,[55]);
// corrupted tone: flip one digit segment to another frequency
const p=A.programToGlyphs('print 42;'), digits=A.glyphDigits(p.glyphs);
const syn=A.synthesize(digits,8000), bad=Float32Array.from(syn.samples);
const step=Math.round((A.TONE+A.GAP)*8000), toneN=Math.round(A.TONE*8000);
for(let n=0;n<toneN;n++) bad[5*step+n]=0.7*Math.sin(2*Math.PI*A.FREQS[(digits[4]+1)%9]*n/8000);
throws('corrupted tone refused by keeper',()=>{
  const dec=A.decodeSamples(bad,8000); T.run(T.decodeGlyphs(A.digitsToGlyphs(dec)));
},'keeper');
throws('silence refused no sync',()=>A.decodeSamples(new Float32Array(8000),8000),'sync');
const wav=A.wavBytes(syn.samples,8000);
eq('wav header',String.fromCharCode(...wav.slice(0,4)),'RIFF');
ok('wav size',wav.length===44+syn.samples.length*2);
// packets
const f=A.ax25Frame('print 42;');
ok('ax25 verify',A.verifyAx25(f.frame)===true);
ok('ax25 not transmitted',f.transmitted===false && A.transmitted===false);
ok('callsign placeholder no invention',/placeholder/.test(f.callsign));
const fb=Uint8Array.from(f.frame); fb[20]^=1;
throws('ax25 corrupted refused',()=>A.verifyAx25(fb),'FCS');
const c=A.cspPacket('circuit { print n; } print keeper();');
ok('csp verify',A.verifyCsp(c.packet)===true);
eq('csp output',c.output,[1,2,4,8,7,5,9]);
const cb=Uint8Array.from(c.packet); cb[10]^=1;
throws('csp corrupted refused',()=>A.verifyCsp(cb),'CRC32');
throws('packet claim no source refused',()=>A.ax25Frame('print 1;',{claim:{text:'x',verdict:'proven'}}),'no source');
ok('legal steps named',A.LEGAL_STEPS.length>=5 && /license/i.test(A.LEGAL_STEPS[0]));
ok('keeper 9',A.keeper===9);
// audio as glyph text proof
const crypto=require('crypto');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const pa=A.phraseAudio('WE KNOW THE COSMOS REMEMBERS ITSELF',8000);
eq('phrase glyph count',[...pa.glyphs].length,105);
eq('keeper tone freq',pa.keeperFreq,1900);
eq('phrase audio duration',pa.durationSec,10.8);
const toneDec=A.decodePhraseTones(pa.samples,8000);
eq('tones decode to phrase',toneDec.phrase,'WE KNOW THE COSMOS REMEMBERS ITSELF');
const glyphText=A.wavToGlyphText(pa.wav);
eq('glyph text glyph count',[...glyphText].filter(c=>T.GLYPHS.includes(c)).length,pa.wav.length*3);
const wavBack=A.glyphTextToWav(glyphText);
ok('glyph text decodes WAV byte-identical',A.bytesEqual(wavBack,pa.wav));
eq('WAV sha256 identical',sha(wavBack),sha(pa.wav));
ok('marked glyph file with header decodes identical',A.bytesEqual(
  A.glyphTextToWav('header '+pa.glyphs+'\n--- BEGIN MAAT GLYPH AUDIO ---\n'+glyphText+'--- END MAAT GLYPH AUDIO ---\n'),pa.wav));
throws('non-WAV glyph text refused',()=>A.glyphTextToWav(T.encodeGlyphs(new Uint8Array([1,2,3]))),'does not decode to a WAV');
console.log('phrase wav bytes',pa.wav.length,'glyph text bytes',Buffer.byteLength(glyphText),'sha256',sha(pa.wav));
console.log('audio program bytes',r.byteCount,'digits',r.digits.length,'duration s',r.durationSec.toFixed(1),
  'ax25 bytes',f.frame.length,'csp bytes',c.packet.length);
console.log(`maat-audio-test: ${pass}/${pass+fail} passed`);
process.exit(fail?1:0);
