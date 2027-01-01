/* MAAT Audio Code + satellite packet preparation.
   Glyph tones: nonary value 0..8 -> 700 + value*150 Hz (700..1900 Hz).
   Sync tone 2400 Hz, end tone 400 Hz. Tone 80 ms, gap 20 ms.
   Program -> MAAT target bytes -> glyphs (real encoder) -> tones ->
   Goertzel decode -> glyphs -> bytes (keeper-validated) -> VM.
   LEGAL CEILING: this module prepares packets only. It does not transmit
   RF and no satellite transmission has occurred. Uplink requires an
   amateur radio license / authorized ground station and coordination. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./maat-target.js'));
  else root.MaatAudio = factory(root.MaatTarget);
})(typeof self !== 'undefined' ? self : this, function (T) {
  'use strict';
  var FREQS = [700,850,1000,1150,1300,1450,1600,1750,1900];
  var SYNC = 2400, END = 400, TONE = 0.08, GAP = 0.02;
  function fail(m){ throw new Error('MAAT audio: '+m+' - refused, keeper 9'); }

  function programToGlyphs(src){ var m=T.compileMaat(src); return {bytes:m.bytes, glyphs:T.encodeGlyphs(m.bytes), output:T.run(m.bytes).output}; }
  function glyphDigits(glyphs){ var d=[]; for (var ch of String(glyphs)){ var i=T.GLYPHS.indexOf(ch); if(i>=0)d.push(i);} return d; }
  function digitsToGlyphs(d){ return d.map(function(v){ if(v<0||v>8)fail('digit out of range'); return T.GLYPHS[v]; }).join(''); }
  function toneSequence(digits){ return [SYNC].concat(digits.map(function(d){return FREQS[d];})).concat([END]); }

  function synthesize(digits, sampleRate){
    sampleRate = sampleRate||44100;
    var seq=toneSequence(digits), step=Math.round((TONE+GAP)*sampleRate), toneN=Math.round(TONE*sampleRate);
    var out=new Float32Array(seq.length*step);
    seq.forEach(function(f,i){ for(var n=0;n<toneN;n++){ var t=n/sampleRate;
      var env=Math.min(1,n/(0.005*sampleRate),(toneN-n)/(0.005*sampleRate));
      out[i*step+n]=0.7*env*Math.sin(2*Math.PI*f*t); }});
    return {samples:out, sampleRate:sampleRate, frequencies:seq, durationSec:out.length/sampleRate};
  }
  function goertzel(samples,start,len,freq,sr){
    var w=2*Math.PI*freq/sr, cw=Math.cos(w), coeff=2*cw, s0=0,s1=0,s2=0;
    for(var n=0;n<len;n++){ s0=(samples[start+n]||0)+coeff*s1-s2; s2=s1; s1=s0; }
    return Math.sqrt(Math.max(0,s1*s1+s2*s2-coeff*s1*s2))/len;
  }
  function classifyWindow(samples,start,len,sr){
    var cands=FREQS.concat([SYNC,END]), best=-1,bv=-1,second=0;
    cands.forEach(function(f,i){ var v=goertzel(samples,start,len,f,sr);
      if(v>bv){second=bv;bv=v;best=i;} else if(v>second)second=v; });
    return {index:best, freq:cands[best], magnitude:bv, margin:second>0?bv/second:Infinity};
  }
  function decodeSamples(samples,sr){
    sr=sr||44100;
    var step=Math.round((TONE+GAP)*sr), toneN=Math.round(TONE*sr);
    // find sync: scan offsets in 5ms hops over first 0.5s
    var bestOff=0,bestMag=-1;
    for(var off=0;off<Math.min(samples.length-toneN, sr*0.5);off+=Math.round(sr*0.005)){
      var m=goertzel(samples,off,toneN,SYNC,sr); if(m>bestMag){bestMag=m;bestOff=off;}
    }
    if(bestMag<0.02) fail('sync tone not found');
    var digits=[], pos=bestOff+step, guard=0;
    while(pos+toneN<=samples.length && guard++<100000){
      var c=classifyWindow(samples,pos,toneN,sr);
      if(c.freq===END) break;
      if(c.index>8) fail('unexpected tone '+c.freq+' Hz in glyph stream');
      if(c.magnitude<0.02) fail('tone too weak at digit '+digits.length);
      digits.push(c.index); pos+=step;
    }
    if(guard>=100000) fail('end tone not found');
    return digits;
  }
  function audioRoundTrip(src,sampleRate){
    var p=programToGlyphs(src), digits=glyphDigits(p.glyphs);
    var syn=synthesize(digits,sampleRate), dec=decodeSamples(syn.samples,syn.sampleRate);
    if(JSON.stringify(dec)!==JSON.stringify(digits)) fail('decoded digits differ from encoded');
    var bytes=T.decodeGlyphs(digitsToGlyphs(dec));
    var output=T.run(bytes).output; // keeper checksum enforced in load/run
    if(JSON.stringify(output)!==JSON.stringify(p.output)) fail('VM output differs after audio');
    return {glyphs:p.glyphs, digits:digits, byteCount:p.bytes.length, output:output,
      durationSec:syn.durationSec, frequencies:syn.frequencies, identical:true};
  }
  function wavBytes(samples,sr){
    sr=sr||44100; var n=samples.length, buf=new ArrayBuffer(44+n*2), v=new DataView(buf);
    function str(o,s){for(var i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));}
    str(0,'RIFF'); v.setUint32(4,36+n*2,true); str(8,'WAVEfmt '); v.setUint32(16,16,true);
    v.setUint16(20,1,true); v.setUint16(22,1,true); v.setUint32(24,sr,true); v.setUint32(28,sr*2,true);
    v.setUint16(32,2,true); v.setUint16(34,16,true); str(36,'data'); v.setUint32(40,n*2,true);
    for(var i=0;i<n;i++){var s=Math.max(-1,Math.min(1,samples[i])); v.setInt16(44+i*2,s*32767,true);}
    return new Uint8Array(buf);
  }
  /* ---- satellite packet preparation (NOT transmission) ---- */
  function crc16x25(bytes){ var crc=0xFFFF; for(var i=0;i<bytes.length;i++){crc^=bytes[i];
    for(var b=0;b<8;b++) crc=(crc&1)?(crc>>>1)^0x8408:crc>>>1;} return (crc^0xFFFF)&0xFFFF; }
  function crc32(bytes){ var crc=0xFFFFFFFF; for(var i=0;i<bytes.length;i++){crc^=bytes[i];
    for(var b=0;b<8;b++) crc=(crc&1)?(crc>>>1)^0xEDB88320:crc>>>1;} return (crc^0xFFFFFFFF)>>>0; }
  function payload(src,claim){
    var p=programToGlyphs(src);
    var rec=claim?T.makeClaim(claim.text,claim.verdict,claim.source,claim.test,claim.assert)
      :T.makeClaim('MAAT glyph program prepared for licensed amateur uplink','documented',
        'local build and tests','audio round-trip identical output');
    T.validateClaim(rec);
    var cj=new TextEncoder().encode(JSON.stringify(rec));
    var out=new Uint8Array(4+2+cj.length+2+p.bytes.length), o=0;
    out.set([0x4D,0x41,0x41,0x54],o); o+=4; // MAAT
    out[o++]=cj.length>>8; out[o++]=cj.length&255; out.set(cj,o); o+=cj.length;
    out[o++]=p.bytes.length>>8; out[o++]=p.bytes.length&255; out.set(p.bytes,o);
    return {payload:out, glyphs:p.glyphs, output:p.output, claim:rec};
  }
  function ax25Address(call,ssid,last){
    call=(call||'NOCALL').toUpperCase().padEnd(6,' ').slice(0,6);
    var b=[]; for(var i=0;i<6;i++)b.push(call.charCodeAt(i)<<1);
    b.push(0x60|((ssid||0)<<1)|(last?1:0)); return b;
  }
  function ax25Frame(src,opts){
    opts=opts||{}; var pay=payload(src,opts.claim);
    var head=ax25Address(opts.dest||'CQ',0,false).concat(ax25Address(opts.callsign||'NOCALL',opts.ssid||0,true));
    head.push(0x03,0xF0); // UI frame, no layer-3 protocol
    var body=new Uint8Array(head.length+pay.payload.length);
    body.set(head); body.set(pay.payload,head.length);
    var fcs=crc16x25(body), frame=new Uint8Array(body.length+2);
    frame.set(body); frame[body.length]=fcs&255; frame[body.length+1]=fcs>>8;
    return {frame:frame, fcs:fcs, glyphs:pay.glyphs, output:pay.output, claim:pay.claim,
      callsign:opts.callsign||'NOCALL (placeholder - license/callsign TBD, never invented)',
      transmitted:false};
  }
  function verifyAx25(frame){
    if(frame.length<18) fail('AX.25 frame too short');
    var body=frame.subarray(0,frame.length-2);
    var fcs=frame[frame.length-2]|(frame[frame.length-1]<<8);
    if(crc16x25(body)!==fcs) fail('AX.25 FCS mismatch - corrupted packet');
    return true;
  }
  function cspPacket(src,opts){
    opts=opts||{}; var pay=payload(src,opts.claim);
    // CSP-style 4-byte header: priority(2) source(5) dest(5) dport(6) sport(6) flags(8)
    var pri=opts.priority||1, saddr=opts.source||1, daddr=opts.dest||2, dport=opts.dport||10, sport=opts.sport||10;
    var hdr=((pri&3)<<30)|((saddr&31)<<25)|((daddr&31)<<20)|((dport&63)<<14)|((sport&63)<<8);
    var pkt=new Uint8Array(4+pay.payload.length+4);
    pkt[0]=hdr>>>24; pkt[1]=hdr>>>16; pkt[2]=hdr>>>8; pkt[3]=hdr;
    pkt.set(pay.payload,4);
    var crc=crc32(pkt.subarray(0,4+pay.payload.length)), o=4+pay.payload.length;
    pkt[o]=crc>>>24; pkt[o+1]=crc>>>16; pkt[o+2]=crc>>>8; pkt[o+3]=crc;
    return {packet:pkt, crc32:crc, glyphs:pay.glyphs, output:pay.output, claim:pay.claim, transmitted:false};
  }
  function verifyCsp(pkt){
    if(pkt.length<12) fail('CSP packet too short');
    var o=pkt.length-4, crc=((pkt[o]<<24)|(pkt[o+1]<<16)|(pkt[o+2]<<8)|pkt[o+3])>>>0;
    if(crc32(pkt.subarray(0,o))!==crc) fail('CSP CRC32 mismatch - corrupted packet');
    return true;
  }
  /* ---- audio as MAAT glyph text: WAV bytes <-> glyph text ---- */
  var KEEPER_DIGIT=8; // sector 9, keeper tone 1900 Hz
  function phraseAudio(phrase,sampleRate){
    sampleRate=sampleRate||8000;
    var bytes=new TextEncoder().encode(String(phrase));
    var glyphs=T.encodeGlyphs(bytes), digits=glyphDigits(glyphs);
    var syn=synthesize(digits.concat([KEEPER_DIGIT]),sampleRate);
    var wav=wavBytes(syn.samples,sampleRate);
    return {phrase:String(phrase),phraseBytes:bytes,glyphs:glyphs,digits:digits,
      keeperDigit:KEEPER_DIGIT,keeperFreq:FREQS[KEEPER_DIGIT],samples:syn.samples,
      sampleRate:sampleRate,frequencies:syn.frequencies,durationSec:syn.durationSec,wav:wav};
  }
  function decodePhraseTones(samples,sampleRate){
    var dec=decodeSamples(samples,sampleRate||8000);
    if(dec[dec.length-1]!==KEEPER_DIGIT) fail('keeper tone missing at end of phrase audio');
    var digits=dec.slice(0,-1);
    var bytes=T.decodeGlyphs(digitsToGlyphs(digits));
    return {phrase:new TextDecoder().decode(bytes),digits:digits,keeperDigit:KEEPER_DIGIT};
  }
  function wavToGlyphText(wav){
    var glyphs=T.encodeGlyphs(wav), lines=[];
    var arr=Array.from(glyphs);
    for(var i=0;i<arr.length;i+=81) lines.push(arr.slice(i,i+81).join(''));
    return lines.join('\n')+'\n';
  }
  function glyphTextToWav(text){
    var s=String(text), a=s.indexOf('--- BEGIN MAAT GLYPH AUDIO ---'),
      b=s.indexOf('--- END MAAT GLYPH AUDIO ---');
    if(a>=0&&b>a) s=s.slice(a,b);
    var bytes=T.decodeGlyphs(s);
    if(bytes.length<44||String.fromCharCode(bytes[0],bytes[1],bytes[2],bytes[3])!=='RIFF')
      fail('glyph text does not decode to a WAV file');
    return bytes;
  }
  function bytesEqual(a,b){
    if(a.length!==b.length)return false;
    for(var i=0;i<a.length;i++)if(a[i]!==b[i])return false;
    return true;
  }
  function hex(bytes){ return Array.from(bytes).map(function(b){return b.toString(16).padStart(2,'0');}).join(' '); }
  var LEGAL_STEPS=[
    'Obtain FCC amateur radio license (Technician minimum for most satellite uplinks) - callsign issued by FCC, placeholder until then',
    'Use an authorized amateur ground station / radio + antenna rated for the satellite band, within license privileges and power limits',
    'Choose a satellite whose operators permit amateur digipeater/APRS uplink (many open-source CubeSats are receive-only telemetry - uplink to those is not permitted)',
    'Predict the pass, correct Doppler shift, coordinate frequency/mode per satellite operator rules',
    'Identify with your callsign per FCC rules; keep transmissions within amateur allocations',
    'SatNOGS network stations are primarily receive/scheduling infrastructure - receive first, transmit only through your own licensed station'];
  return {FREQS:FREQS,SYNC:SYNC,END:END,TONE:TONE,GAP:GAP,programToGlyphs:programToGlyphs,
    glyphDigits:glyphDigits,digitsToGlyphs:digitsToGlyphs,toneSequence:toneSequence,
    synthesize:synthesize,goertzel:goertzel,classifyWindow:classifyWindow,
    decodeSamples:decodeSamples,audioRoundTrip:audioRoundTrip,wavBytes:wavBytes,
    KEEPER_DIGIT:KEEPER_DIGIT,phraseAudio:phraseAudio,decodePhraseTones:decodePhraseTones,
    wavToGlyphText:wavToGlyphText,glyphTextToWav:glyphTextToWav,bytesEqual:bytesEqual,
    crc16x25:crc16x25,crc32:crc32,ax25Frame:ax25Frame,verifyAx25:verifyAx25,
    cspPacket:cspPacket,verifyCsp:verifyCsp,hex:hex,LEGAL_STEPS:LEGAL_STEPS,keeper:9,transmitted:false};
});
