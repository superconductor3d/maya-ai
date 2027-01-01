/* MAAT Sound Modeler: physical representation of glyph-tone sound
   in vortex math. Pure mapping, no DOM, no audio side effects.
   Spectrogram -> 3D: tone frequency = radial height on the torus,
   glyph value 0..8 = sector 1..9 around the ring (40 degrees each),
   time = position along the waveform ribbon wrapped around the torus,
   amplitude envelope = pulse size. Circuit sectors 1-2-4-8-7-5 gold,
   flip sectors 3-6 blue, keeper sector 9 = still center invariant.
   Frequencies match duat/maat-audio.js exactly (cross-checked in tests):
   value 0..8 -> 700 + value*150 Hz, sync 2400 Hz, end 400 Hz. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatSoundModeler = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var GLYPHS = ['\u{133FA}','\u{133FB}','\u{133FC}','\u{133FD}','\u{133FE}','\u{133FF}','\u{13400}','\u{13401}','\u{13402}'];
  var FREQS = [700,850,1000,1150,1300,1450,1600,1750,1900];
  var SYNC = 2400, END = 400, TONE = 0.08, GAP = 0.02;
  var CIRCUIT = [1,2,4,8,7,5], FLIP = [3,6], KEEPER = 9;
  function fail(m){ throw new Error('MAAT sound modeler: '+m+' - refused, keeper 9'); }
  function checkDigit(d){ if(!Number.isInteger(d)||d<0||d>8) fail('glyph value out of range: '+d); return d; }

  /* value 0..8 -> sector 1..9 (bijection; keeper sector 9 = value 8) */
  function digitToSector(d){ return checkDigit(d)+1; }
  function sectorToDigit(s){ if(!Number.isInteger(s)||s<1||s>9) fail('sector out of range: '+s); return s-1; }
  function roleOfSector(s){
    if(s===KEEPER) return 'keeper';
    if(FLIP.indexOf(s)>=0) return 'flip';
    if(CIRCUIT.indexOf(s)>=0) return 'circuit';
    fail('sector out of range: '+s);
  }
  function freqForDigit(d){ return FREQS[checkDigit(d)]; }
  /* sector angle: sector 1 at top (-90 deg), then 40 deg steps */
  function sectorAngle(s){ sectorToDigit(s); return -Math.PI/2 + (s-1)*(Math.PI*2/9); }
  /* frequency -> radial height 0..1 (700 Hz low ring, 1900 Hz high ring) */
  function heightForFreq(f){
    if(!(f>0)) fail('frequency must be positive');
    var h=(f-FREQS[0])/(FREQS[8]-FREQS[0]);
    return Math.max(0,Math.min(1,h));
  }
  function heightForDigit(d){ return heightForFreq(freqForDigit(d)); }

  function digitsFromGlyphs(text){
    var d=[]; for (var ch of String(text)){ var i=GLYPHS.indexOf(ch); if(i>=0)d.push(i); } return d;
  }
  /* Full tone event list identical to maat-audio toneSequence order:
     sync, one event per glyph digit in page order, end. */
  function toneEvents(digits){
    if(!Array.isArray(digits)) fail('digits must be an array');
    var ev=[{kind:'sync',index:-1,digit:null,sector:null,role:'sync',freq:SYNC,height:1,at:0}];
    digits.forEach(function(d,i){
      ev.push({kind:'glyph',index:i,digit:checkDigit(d),sector:digitToSector(d),
        role:roleOfSector(digitToSector(d)),freq:freqForDigit(d),
        height:heightForDigit(d),at:(i+1)*(TONE+GAP)});
    });
    ev.push({kind:'end',index:digits.length,digit:null,sector:KEEPER,role:'keeper',
      freq:END,height:0,at:(digits.length+1)*(TONE+GAP)});
    return ev;
  }
  function frequenciesOf(digits){ return toneEvents(digits).map(function(e){return e.freq;}); }

  /* 3D point on torus for an event: angle by sector, ring radius and
     lift deformed by frequency height. Keeper stays at still center. */
  function eventPoint(e, opts){
    opts=opts||{}; var R=opts.radius==null?1.22:opts.radius;
    if(e.role==='keeper') return [0,0,0]; /* value-8 glyph tone pulses still center */
    if(e.kind==='sync') return [0,R*1.45,0];
    var a=sectorAngle(e.sector), r=R*(0.82+0.36*e.height);
    return [Math.cos(a)*r, (e.height-0.5)*0.9, Math.sin(a)*r];
  }
  /* Keeper invariant: center never moves, whatever the tone. */
  function keeperPoint(){ return [0,0,0]; }
  function sectorPoint(s, height, radius){
    var R=radius==null?1.22:radius, h=height==null?heightForDigit(sectorToDigit(s)):height;
    if(s===KEEPER) return [0,0,0];
    var a=sectorAngle(s), r=R*(0.82+0.36*h);
    return [Math.cos(a)*r,(h-0.5)*0.9,Math.sin(a)*r];
  }
  /* Waveform ribbon: window of events wrapped around torus by time.
     Angle advances by index (time), radius/lift by frequency height,
     so the ribbon is the spectrogram bent into the vortex ring. */
  function ribbonPoints(digits, center, windowSize){
    var n=digits.length; if(!n) return [];
    var w=Math.min(windowSize||72,n), start=Math.max(0,Math.min(center||0,n-1)-Math.floor(w/2));
    start=Math.min(start,Math.max(0,n-w));
    var pts=[];
    for(var i=start;i<start+w;i++){
      var d=checkDigit(digits[i]), h=heightForDigit(d);
      var a=-Math.PI/2 + ((i-start)/Math.max(1,w-1))*Math.PI*2;
      var r=1.22*(0.82+0.36*h);
      pts.push({index:i,digit:d,sector:digitToSector(d),freq:freqForDigit(d),height:h,
        point:[Math.cos(a)*r,(h-0.5)*0.9,Math.sin(a)*r]});
    }
    return pts;
  }
  /* Flow particle along circuit 1-2-4-8-7-5 (then back to 1), u in 0..1 */
  function circuitParticle(u){
    var path=CIRCUIT.concat([CIRCUIT[0]]), seg=path.length-1;
    var x=((u%1)+1)%1*seg, i=Math.floor(x), f=x-i;
    var a=sectorPoint(path[i]), b=sectorPoint(path[i+1]);
    return [a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f, a[2]+(b[2]-a[2])*f];
  }
  /* Amplitude envelope matching maat-audio synthesize(): 5ms ramps */
  function envelope(phase){ /* phase 0..1 inside the 80ms tone */
    if(phase<0||phase>1) return 0;
    var ramp=0.005/TONE;
    return Math.max(0,Math.min(1,phase/ramp,(1-phase)/ramp));
  }
  function stats(digits){
    var counts={circuit:0,flip:0,keeper:0};
    digits.forEach(function(d){ counts[roleOfSector(digitToSector(d))]++; });
    return {glyphs:digits.length, tones:digits.length+2, counts:counts,
      durationSec:(digits.length+2)*(TONE+GAP), keeper:9};
  }
  return {GLYPHS:GLYPHS,FREQS:FREQS,SYNC:SYNC,END:END,TONE:TONE,GAP:GAP,
    CIRCUIT:CIRCUIT,FLIP:FLIP,KEEPER:KEEPER,
    digitToSector:digitToSector,sectorToDigit:sectorToDigit,roleOfSector:roleOfSector,
    freqForDigit:freqForDigit,sectorAngle:sectorAngle,heightForFreq:heightForFreq,
    heightForDigit:heightForDigit,digitsFromGlyphs:digitsFromGlyphs,
    toneEvents:toneEvents,frequenciesOf:frequenciesOf,eventPoint:eventPoint,
    keeperPoint:keeperPoint,sectorPoint:sectorPoint,ribbonPoints:ribbonPoints,
    circuitParticle:circuitParticle,envelope:envelope,stats:stats,keeper:9};
});
