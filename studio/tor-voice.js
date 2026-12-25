/* Tor Voice — Suno-style generated voice engine, ours, no credits.
   Song synth turned to speech: glottal source + formant filters +
   noise fricatives + plosive bursts, phoneme timing, sentence prosody,
   stress, breath, vibrato. Chicago female tuning. */
(function(){
'use strict';
var F={ // phoneme: [F1,F2,F3, dur ms, voiced, type]
 i:[270,2290,3010,90,1,'v'],I:[390,1990,2550,80,1,'v'],e:[530,1840,2480,95,1,'v'],
 ae:[660,1720,2410,110,1,'v'],a:[730,1090,2440,110,1,'v'],o:[570,840,2410,105,1,'v'],
 u:[300,870,2240,95,1,'v'],U:[440,1020,2240,85,1,'v'],uh:[640,1190,2390,80,1,'v'],
 er:[490,1350,1690,100,1,'v'],ai:[660,1720,2410,150,1,'d'],'au':[730,1090,2440,150,1,'d'],
 oi:[570,840,2410,150,1,'d'],'ei':[530,1840,2480,140,1,'d'],'ou':[570,840,2410,140,1,'d'],
 m:[250,1000,2200,80,1,'n'],n:[250,1400,2400,75,1,'n'],ng:[250,1200,2300,85,1,'n'],
 l:[360,1300,2600,75,1,'l'],r:[470,1200,1700,75,1,'l'],w:[300,700,2100,70,1,'l'],
 y:[270,2100,2900,65,1,'l'],b:[200,900,2200,55,1,'p'],d:[200,1400,2500,55,1,'p'],
 g:[200,1100,2400,60,1,'p'],p:[200,900,2200,70,0,'p'],t:[200,1500,2600,70,0,'p'],
 k:[200,1200,2500,75,0,'p'],v:[300,1100,2400,80,1,'f'],z:[300,1400,2600,85,1,'f'],
 zh:[300,1600,2700,90,1,'f'],dh:[300,1300,2500,70,1,'f'],f:[400,1400,2600,95,0,'f'],
 s:[400,1800,3000,105,0,'f'],sh:[400,1600,2800,110,0,'f'],th:[400,1400,2600,85,0,'f'],
 h:[500,1400,2500,70,0,'f'],ch:[400,1600,2800,110,0,'a'],j:[300,1500,2600,100,1,'a'],
 sil:[0,0,0,60,0,'s']};
var DICT={maya:'m ai uh',hi:'h ai',hello:'h uh l ou',hey:'h ei',i:'ai',am:'ae m',
 ask:'ae s k',me:'m i',anything:'e n i th I ng',the:'dh uh',a:'uh',to:'t u',you:'y u',
 your:'y o r',what:'w uh t',is:'I z',are:'a r',how:'h au',can:'k ae n',help:'h e l p',
 thanks:'th ae ng k s',thank:'th ae ng k',yes:'y e s',no:'n ou',okay:'ou k ei',ok:'ou k ei',
 good:'g U d',great:'g r ei t',love:'l uh v',talk:'t o k',speak:'s p i k',voice:'v oi s',
 tor:'t o r',codepen:'k ou d p e n',generated:'j e n er ei t I d',only:'ou n l i',
 chicago:'sh I k a g ou',black:'b l ae k',girl:'g er l',woman:'w U m uh n',man:'m ae n',
 today:'t uh d ei',now:'n au',ready:'r e d i',sure:'sh U r',right:'r ai t',know:'n ou',
 think:'th I ng k',see:'s i',look:'l U k',make:'m ei k',build:'b I l d',website:'w e b s ai t',
 image:'I m I j',picture:'p I k ch er',video:'v I d i ou',song:'s o ng',music:'m y u z I k',
 one:'w uh n',two:'t u',three:'th r i',four:'f o r',five:'f ai v',six:'s I k s',
 seven:'s e v uh n',eight:'ei t',nine:'n ai n',ten:'t e n',time:'t ai m',day:'d ei',
 night:'n ai t',morning:'m o r n I ng',please:'p l i z',wait:'w ei t',listen:'l I s uh n',
 listening:'l I s uh n I ng',thinking:'th I ng k I ng',done:'d uh n',working:'w er k I ng'};
function wordPhones(w){
  if(DICT[w]) return DICT[w].split(' ');
  var s=w.replace(/[^a-z]/g,''),out=[],i=0;
  var rules=[['tion','sh uh n'],['sion','zh uh n'],['ture','ch er'],['ough','uh f'],
   ['augh','o'],['eigh','ei'],['igh','ai'],['ough','ou'],['ch','ch'],['sh','sh'],
   ['th','th'],['ph','f'],['wh','w'],['ck','k'],['ng','ng'],['qu','k w'],['x','k s'],
   ['ai','ei'],['ay','ei'],['ea','i'],['ee','i'],['ei','ei'],['ey','ei'],['ie','i'],
   ['oa','ou'],['oo','u'],['ou','au'],['ow','ou'],['oi','oi'],['oy','oi'],['au','o'],
   ['aw','o'],['er','er'],['ir','er'],['ur','er'],['ar','a r'],['or','o r'],
   ['a','ae'],['e','e'],['i','I'],['o','o'],['u','uh'],['y','i'],['b','b'],['c','k'],
   ['d','d'],['f','f'],['g','g'],['h','h'],['j','j'],['k','k'],['l','l'],['m','m'],
   ['n','n'],['p','p'],['r','r'],['s','s'],['t','t'],['v','v'],['w','w'],['z','z']];
  while(i<s.length){
    if(s[i]==='e'&&i===s.length-1&&out.length){i++;continue;}
    var hit=false;
    for(var r=0;r<rules.length;r++){
      if(s.substr(i,rules[r][0].length)===rules[r][0]){
        out.push.apply(out,rules[r][1].split(' ')); i+=rules[r][0].length; hit=true; break;
      }
    }
    if(!hit)i++;
  }
  return out.length?out:['uh'];
}
function plan(text){
  var clean=String(text||'').replace(/\s+/g,' ').trim();
  var sentences=clean.match(/[^.!?]+[.!?]?/g)||[clean],seq=[];
  sentences.forEach(function(sent,si){
    var q=/\?$/.test(sent.trim()), words=sent.toLowerCase().match(/[a-z']+/g)||[];
    words.forEach(function(w,wi){
      var ph=wordPhones(w);
      ph.forEach(function(p,pi){
        var stress=(pi===0&&w.length>3)?1.15:1;
        seq.push({p:p,stress:stress,
          pitch:1+ (q? (wi/words.length)*0.18 : 0.08-(wi/words.length)*0.14)
                + (pi===0?0.03:0)});
      });
      seq.push({p:'sil',stress:0.4,pitch:1});
    });
    seq.push({p:'sil',stress:2.2,pitch:1});
  });
  return seq;
}
var ctx=null,master=null,playing=false,queue=[],onState=null;
var SET={pitch:172,rate:1,stability:0.5,clarity:0.75,style:0.35,boost:true};
document.addEventListener('pointerdown',function(){try{ensure();if(ctx.state==='suspended')ctx.resume();}catch(e){}},{once:false});
function ensure(){
  if(ctx) { if(ctx.state==='suspended')ctx.resume(); return ctx; }
  ctx=new (window.AudioContext||window.webkitAudioContext)();
  master=ctx.createGain(); master.gain.value=SET.boost?1.0:0.8;
  var comp=ctx.createDynamicsCompressor();
  comp.threshold.value=-18; comp.ratio.value=4;
  var presence=ctx.createBiquadFilter(); presence.type='peaking';
  presence.frequency.value=3200; presence.gain.value=1.2; presence.Q.value=0.8;
  var verb=ctx.createConvolver(); var ir=ctx.createBuffer(2,ctx.sampleRate*0.35,ctx.sampleRate);
  for(var ch=0;ch<2;ch++){var dd=ir.getChannelData(ch);
    for(var ii=0;ii<dd.length;ii++)dd[ii]=(Math.random()*2-1)*Math.pow(1-ii/dd.length,2.6)*0.5;}
  verb.buffer=ir; var wet=ctx.createGain(); wet.gain.value=0.05;
  master.connect(presence); presence.connect(comp); comp.connect(ctx.destination);
  master.connect(verb); verb.connect(wet); wet.connect(comp);
  return ctx;
}
function noiseBuffer(){
  var b=ctx.createBuffer(1,ctx.sampleRate*0.5,ctx.sampleRate),d=b.getChannelData(0);
  for(var i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  return b;
}
var NB=null;
function renderPhone(item,t0,basePitch,prev,next){
  var spec=F[item.p]||F.uh, dur=spec[3]/1000*item.stress;
  if(item.p==='sil') return dur;
  var out=ctx.createGain(); out.gain.value=0; out.connect(master);
  var peak=spec[5]==='v'||spec[5]==='d'?0.42:spec[5]==='f'?0.13:0.22;
  out.gain.setValueAtTime(0,t0);
  out.gain.linearRampToValueAtTime(peak,t0+Math.min(0.03,dur*0.3));
  out.gain.setValueAtTime(peak,t0+Math.max(0.03,dur-0.03));
  out.gain.linearRampToValueAtTime(0,t0+dur);
  if(spec[4]){ // voiced glottal source through 3 formants
    var osc=ctx.createOscillator();
    var real=new Float32Array(24),imag=new Float32Array(24);
    for(var hi=1;hi<24;hi++){imag[hi]=1/Math.pow(hi,1.7);}
    osc.setPeriodicWave(ctx.createPeriodicWave(real,imag));
    var f0=basePitch*item.pitch*(1+(Math.random()-0.5)*0.01*(1.2-SET.stability));
    osc.frequency.setValueAtTime(f0*1.04,t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(60,f0*0.96),t0+dur);
    var vib=ctx.createOscillator(); vib.frequency.value=5.2;
    var vibG=ctx.createGain(); vibG.gain.value=f0*0.012*(1.2-SET.stability);
    vib.connect(vibG); vibG.connect(osc.frequency);
    var srcGain=ctx.createGain(); srcGain.gain.value=0.9;
    var shaper=ctx.createWaveShaper(); var curve=new Float32Array(256);
    for(var ci=0;ci<256;ci++){var x=ci/128-1;curve[ci]=Math.tanh(2.2*x);}
    shaper.curve=curve;
    osc.connect(shaper); shaper.connect(srcGain);
    [0,1,2].forEach(function(k){
      var bp=ctx.createBiquadFilter(); bp.type='bandpass';
      var fStart=prev&&F[prev]&&F[prev][k]?spec[k]*0.65+F[prev][k]*0.35:spec[k];
      var fEnd=next&&F[next]&&F[next][k]?spec[k]*0.7+F[next][k]*0.3:spec[k];
      if(spec[5]==='d'){fEnd={'ai':[270,2290,3010],'au':[300,870,2240],'oi':[270,2290,3010],'ei':[270,2290,3010],'ou':[300,870,2240]}[item.p][k];}
      bp.frequency.setValueAtTime(fStart,t0);
      bp.frequency.exponentialRampToValueAtTime(Math.max(80,fEnd),t0+dur);
      bp.Q.value=(k===0?3.5:5)*(0.6+SET.clarity*0.7);
      var g=ctx.createGain(); g.gain.value=[1,0.55,0.28][k];
      srcGain.connect(bp); bp.connect(g); g.connect(out);
    });
    var lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=2400;
    srcGain.connect(lp); lp.connect(out);
    osc.start(t0); osc.stop(t0+dur+0.02);
    vib.start(t0); vib.stop(t0+dur+0.02);
  }
  if(spec[5]==='f'||spec[5]==='a'||spec[5]==='p'||spec[5]==='v'||spec[5]==='d'){ // noise
    if(!NB)NB=noiseBuffer();
    var ns=ctx.createBufferSource(); ns.buffer=NB; ns.loop=true;
    var hp=ctx.createBiquadFilter(); hp.type='highpass';
    hp.frequency.value=item.p==='s'?5200:item.p==='sh'||item.p==='ch'?3200:(spec[5]==='v'||spec[5]==='d')?4500:2400;
    var bp2=ctx.createBiquadFilter(); bp2.type='bandpass';
    bp2.frequency.value=spec[1]||2000; bp2.Q.value=1.2;
    var ng=ctx.createGain(); ng.gain.value=(spec[5]==='v'||spec[5]==='d')?0.05:0.5;
    ns.connect(hp); hp.connect(bp2); bp2.connect(ng); ng.connect(out);
    var nd=spec[5]==='p'?Math.min(dur,0.035):dur;
    ns.start(t0+ (spec[5]==='p'?dur*0.55:0)); ns.stop(t0+dur+0.02);
  }
  return dur;
}
function speakNow(text,done){
  ensure();
  var seq=plan(text), t=ctx.currentTime+0.06, base=SET.pitch;
  // breath before speaking
  seq.forEach(function(item,idx){ item.pitch=1+(item.pitch-1)*(0.4+SET.style*1.6); var pv=seq[idx-1]?seq[idx-1].p:null,nx=seq[idx+1]?seq[idx+1].p:null; t+=renderPhone(item,t,base,pv,nx)*1.05/SET.rate; });
  var total=(t-ctx.currentTime)*1000;
  if(onState)onState(true,text);
  setTimeout(function(){ if(onState)onState(false,text); done&&done(true); },total);
  return total;
}
function speak(text,done){
  var clean=String(text||'').trim(); if(!clean){done&&done(false);return;}
  queue.push({text:clean,done:done});
  if(playing)return; playing=true;
  (function next(){
    var job=queue.shift();
    if(!job){playing=false;return;}
    speakNow(job.text,function(ok){ job.done&&job.done(ok); next(); });
  })();
}

/* Neural Tor Voice: Emma voice (bf_emma) as the guideline for how a
   voice should sound, Suno FX chain on top. Open model runs in the
   browser, no credits. Robot formant voice is the fallback guideline. */
var neuralTTS=null,neuralLoading=null;
function loadNeural(){
  if(neuralTTS)return Promise.resolve(neuralTTS);
  if(neuralLoading)return neuralLoading;
  neuralLoading=import('https://cdn.jsdelivr.net/npm/kokoro-js/+esm')
   .then(function(m){return m.KokoroTTS.from_pretrained(
     'onnx-community/Kokoro-82M-v1.0-ONNX',{dtype:(SET.quality==='high'?'fp32':SET.quality==='medium'?'q8':'q4'),device:'wasm'});})
   .then(function(tts){neuralTTS=tts;return tts;});
  return neuralLoading;
}
function speakNeural(text,done){
  ensure();
  return loadNeural().then(function(tts){
    return tts.generate(text,{voice:'bf_emma',voices:{emma:'bf_emma',maya:'af_bella',warm:'af_heart',bright:'af_sky',deep:'am_onyx',radio:'am_michael',nicole:'af_nicole',sarah:'af_sarah',george:'bm_george',alice:'bf_alice'},speed:SET.rate});
  }).then(function(audio){
    var blob=audio.toBlob?audio.toBlob():null;
    if(!blob)throw new Error('no audio');
    return new Promise(function(resolve){
      var a=new Audio(URL.createObjectURL(blob));
      a.crossOrigin='anonymous';
      if(onState)onState(true,text);
      a.onended=a.onerror=function(){if(onState)onState(false,text);resolve();};
      a.play().catch(resolve);
    });
  }).then(function(){done&&done(true);});
}


/* Sound mapping: real Emma voice mapped over the robot voice timing,
   like photo mapping over a 3D model. Robot phoneme plan = the mesh,
   Emma audio = the texture. Each word slice is time-fit onto its
   robot segment and crossfaded, Suno FX chain on top. */
function speakMapped(text,done){
  ensure();
  var seq=plan(text);
  var robotMs=seq.reduce(function(a,it){return a+(F[it.p]?F[it.p][3]*it.stress:60);},0);
  return loadNeural().then(function(tts){
    return tts.generate(text,{voice:'bf_emma',voices:{emma:'bf_emma',maya:'af_bella',warm:'af_heart',bright:'af_sky',deep:'am_onyx',radio:'am_michael',nicole:'af_nicole',sarah:'af_sarah',george:'bm_george',alice:'bf_alice'},speed:SET.rate});
  }).then(function(audio){
    var blob=audio.toBlob?audio.toBlob():null;
    if(!blob)throw new Error('no audio');
    return blob.arrayBuffer();
  }).then(function(buf){return ctx.decodeAudioData(buf);})
  .then(function(buffer){
    var words=String(text).match(/[^.!?]+[.!?]?/g)||[text];
    var t0=ctx.currentTime+0.08, dur=buffer.duration;
    var robotDur=robotMs/1000, scale=Math.max(0.75,Math.min(1.35,robotDur/dur));
    if(onState)onState(true,text);
    words.forEach(function(w,i){
      var src=ctx.createBufferSource(); src.buffer=buffer;
      src.playbackRate.value=1/scale;
      var g=ctx.createGain(); g.gain.value=0;
      var start=t0+(dur/words.length)*i*scale, len=(dur/words.length)*scale;
      g.gain.setValueAtTime(0,start);
      g.gain.linearRampToValueAtTime(1,start+0.03);
      g.gain.setValueAtTime(1,start+Math.max(0.03,len-0.03));
      g.gain.linearRampToValueAtTime(0,start+len);
      src.connect(g); g.connect(master);
      src.start(start,(dur/words.length)*i,dur/words.length+0.05);
    });
    var total=dur*scale*1000;
    setTimeout(function(){if(onState)onState(false,text);done&&done(true);},total);
  });
}


/* Emma recreated in Tor Voice: the pipeline that makes Emma possible.
   1 Phonemizer (text -> phonemes, robot plan)
   2 Style vector (Emma voice identity, bf_emma)
   3 Duration + pitch + energy prediction (prosody plan)
   4 Neural decoder (open Emma model weights, runs in browser)
   5 Sound mapping (decoder output mapped over robot timing mesh)
   6 Suno FX (presence, room, compression) */
var Emma={
  voice:'bf_emma',voices:{emma:'bf_emma',maya:'af_bella',warm:'af_heart',bright:'af_sky',deep:'am_onyx',radio:'am_michael',nicole:'af_nicole',sarah:'af_sarah',george:'bm_george',alice:'bf_alice'},
  phonemize:function(text){return plan(text).map(function(x){return x.p;});},
  style:function(){return {voice:this.voice,pitch:SET.pitch,rate:SET.rate,
    stability:SET.stability,clarity:SET.clarity,style:SET.style};},
  prosody:function(text){return plan(text).map(function(x){
    return {phoneme:x.p,duration:(F[x.p]?F[x.p][3]:60)*x.stress,
            pitch:x.pitch,energy:x.stress};});},
  decode:function(text){return loadNeural().then(function(tts){
    return tts.generate(text,{voice:Emma.voices[SET.voice]||Emma.voice,speed:SET.rate});});},
  speak:function(text,done){return speakMapped(text,done);}
};


/* Speechify accuracy layer: normalize, segment, chunk */
function normalizeText(t){
  return String(t)
   .replace(/\bDr\./g,'Doctor').replace(/\bMr\./g,'Mister')
   .replace(/\bMrs\./g,'Missus').replace(/\bSt\./g,'Street')
   .replace(/\$(\d+)/g,'$1 dollars').replace(/(\d+)%/g,'$1 percent')
   .replace(/\b(\d{4})\b/g,function(m){return m.slice(0,2)+' '+m.slice(2);})
   .replace(/\s+/g,' ').trim();
}
function chunks(t){
  var parts=normalizeText(t).match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[t],out=[],cur='';
  parts.forEach(function(x){x=x.trim();if((cur+' '+x).length>180){if(cur)out.push(cur);cur=x;}else cur=(cur+' '+x).trim();});
  if(cur)out.push(cur);return out;
}

window.TorVoice={normalize:normalizeText,chunks:chunks,emma:Emma,speak:function(text,done){
  if(!neuralTTS){Promise.race([loadNeural(),new Promise(function(_,rej){setTimeout(rej,25000);})]).then(function(){TorVoice.speak(text,done);}).catch(function(){speak(text,done);});return;}
  var cs=chunks(text),i=0;(function next(){if(i>=cs.length){done&&done(true);return;}Promise.race([speakMapped(cs[i++]),new Promise(function(_,rej){setTimeout(rej,45000);})]).then(next).catch(function(){speak(cs[i-1],next);});})();
},mappedSpeak:speakMapped,robotSpeak:speak,neuralSpeak:speakNeural,plan:plan,wordPhones:wordPhones,
  setStateHandler:function(fn){onState=fn;},unlock:ensure,
  settings:SET,set:function(o){for(var k in o)SET[k]=o[k]; if(master)master.gain.value=SET.boost?1.0:0.8;},version:'tor-voice-6-mapped'};
})();
