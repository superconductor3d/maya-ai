/* Maya precise lip sync: calm closed mouth when silent; while voice plays,
   words are chopped into visemes and composited into the Hyper3D mouth warp,
   gated by the real audio amplitude so pauses close her lips. */
window.mayaLipSync=(function(){
 var active=false,text='',timeline=[],audio=null,ctx=null,analyser=null,source=null,data=null;
 var lip=0,viseme=0,word='',startedAt=0,estimatedMs=0,amp=0;
 var OPEN={0:0,1:0.02,2:1,3:0.55,4:0.35,5:0.28}; // rest closed open round wide teeth
 function visemeFor(chunk){
  var c=chunk.toLowerCase();
  if(/^[mbp]/.test(c))return 1;
  if(/^(oo|ou|ow|o|u|w)/.test(c))return 3;
  if(/^(ee|ea|e|i|y)/.test(c))return 4;
  if(/^[fvsz]/.test(c))return 5;
  if(/^[aeiou]/.test(c))return 2;
  if(/^[ltdn]/.test(c))return 5;
  return 2;
 }
 function buildTimeline(t){
  var words=String(t||'').match(/[A-Za-z']+|[.,!?;:]/g)||[];
  var total=0,parts=[];
  words.forEach(function(w){
   if(/^[.,!?;:]$/.test(w)){parts.push({word:'',viseme:0,weight:/[.!?]/.test(w)?5:3});total+=parts[parts.length-1].weight;return;}
   var chunks=w.match(/oo|ou|ow|ee|ea|ch|sh|th|[a-z]/gi)||[w];
   chunks.forEach(function(ch){var weight=/[aeiou]/i.test(ch)?1.25:0.8;parts.push({word:w,viseme:visemeFor(ch),weight:weight});total+=weight;});
   parts.push({word:w,viseme:0,weight:0.45});total+=0.45;
  });
  var at=0;
  timeline=parts.map(function(p){var start=at/total;at+=p.weight;return{start:start,end:at/total,word:p.word,viseme:p.viseme};});
  estimatedMs=Math.max(700,String(t||'').length*68);
 }
 function prepare(t){text=t||'';buildTimeline(text);active=false;lip=0;viseme=0;word='';amp=0;}
 function ensureAnalyser(a){
  try{
   if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)();
   if(ctx.state==='suspended')ctx.resume();
   if(source&&source.mediaElement===a)return;
   if(source)return; // one source per element lifetime
   source=ctx.createMediaElementSource(a);
   analyser=ctx.createAnalyser();analyser.fftSize=512;analyser.smoothingTimeConstant=0.35;
   source.connect(analyser);analyser.connect(ctx.destination);
   data=new Uint8Array(analyser.fftSize);
  }catch(e){analyser=null;}
 }
 function startAudio(t,a){prepare(t);audio=a||null;active=true;startedAt=performance.now();if(audio)ensureAnalyser(audio);}
 function startEstimated(t){prepare(t);audio=null;active=true;startedAt=performance.now();}
 function stop(){active=false;lip=0;viseme=0;word='';amp=0;}
 function amplitude(){
  if(!analyser||!data)return null;
  analyser.getByteTimeDomainData(data);
  var sum=0;for(var i=0;i<data.length;i++){var v=(data[i]-128)/128;sum+=v*v;}
  return Math.sqrt(sum/data.length);
 }
 function update(){
  if(!active){lip+=(0-lip)*0.45;if(lip<0.01)lip=0;viseme=0;return{lip:lip,viseme:0,word:'',speaking:false,amp:0};}
  if(audio&&(audio.ended||(audio.paused&&performance.now()-startedAt>350))){stop();return{lip:0,viseme:0,word:'',speaking:false,amp:0};}
  if(!audio&&performance.now()-startedAt>estimatedMs+400){stop();return{lip:0,viseme:0,word:'',speaking:false,amp:0};}
  var frac;
  if(audio&&audio.duration&&isFinite(audio.duration))frac=Math.min(1,audio.currentTime/audio.duration);
  else frac=Math.min(1,(performance.now()-startedAt)/estimatedMs);
  var ev=timeline.find(function(x){return frac>=x.start&&frac<x.end;})||{viseme:0,word:''};
  viseme=ev.viseme;word=ev.word||'';
  var raw=amplitude();
  if(raw!==null){
   amp+=(raw-amp)*(raw>amp?0.65:0.35);
   var gate=Math.max(0,Math.min(1,(amp-0.012)*9));
   var target=OPEN[viseme]*gate;
   lip+=(target-lip)*(target>lip?0.72:0.55);
   if(gate<0.04&&lip<0.03)lip=0;
  }else{
   var target2=OPEN[viseme]*(0.72+0.28*Math.sin(performance.now()/55));
   lip+=(target2-lip)*0.55;
  }
  return{lip:lip,viseme:viseme,word:word,speaking:true,amp:amp};
 }
 return{prepare:prepare,startAudio:startAudio,startEstimated:startEstimated,stop:stop,update:update,
  state:function(){return{active:active,lip:lip,viseme:viseme,word:word,amp:amp};}};
})();
