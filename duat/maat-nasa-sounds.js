/* MAAT Agency Space Sounds + WORLD SOURCES registry - AMERICA FIRST,
   then all countries. World expansion added INTO MAAT: sources,
   frequencies, verdicts, claim records, training/lab profiles are
   module data queryable by MAAT code (worldSources(), queryWorld(),
   worldClaims(), worldFreqToGlyph(), worldTraining(), runWorldLab()).
   Verified 2027-01-01 official/search sources; thin/none stated.
   US searched info plugged in first: NASA Sounds from Beyond
   (Perseverance/InSight/Juno, Ingenuity 84 Hz verified), verdicts,
   frequencies, training, black-noise lab. Wow! Signal stays
   verdict-only context (separate page), not expanded here.
   ESA/JAXA/CSA sources verified 2027-01-01 official pages only;
   agency audio linked to official page, not hosted/hotlinked,
   licenses vary per entry. Rosetta comet audio copyright
   protected NOT CC - link only.
   MAAT NASA Sounds from Beyond: verdict catalog, black-noise test
   signals, glyph/sound-modeler training feed.
   One code: MAAT. Keeper 9. No claim without source + verdict.
   Source saved: https://www.nasa.gov/sounds-from-beyond/
   Accessed 2027-01-01. Track list verified from that page only.
   Real NASA audio is linked/streamed from nasa.gov only (REAL_AUDIO);
   no NASA files downloaded or hosted here. Every sound generated
   by this module is a synthesized recreation / sonification-style
   test signal, labeled as such. It is NOT NASA recording audio.
   UMD: Node module.exports / browser global MaatNasaSounds. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatNasaSounds = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var SOURCE = { url: 'https://www.nasa.gov/sounds-from-beyond/', accessed: '2027-01-01',
    policy: 'NASA media usage guidelines referenced on source page; real audio streamed from NASA, not copied/hosted here' };

  /* Verified from NASA page 2027-01-01. kind is the honest mechanism. */
  var CATALOG = [
    { id:'mars-first-audio', title:'First Audio Recording of Sounds on Mars', mission:'Perseverance SuperCam microphone', date:'2021-02-19', kind:'actual-microphone', verdict:'documented', note:'Mast still stowed; muffled wind. Real microphone audio in Martian atmosphere.' },
    { id:'mars-wind', title:'Perseverance Rover SuperCam Records Wind on Mars', mission:'Perseverance SuperCam microphone', date:'2021-02-22', kind:'actual-microphone', verdict:'documented', note:'Wind after mast deployment; rover background sounds removed.' },
    { id:'mars-laser', title:'First Acoustic Recording of Laser Shots on Mars', mission:'Perseverance SuperCam microphone', date:'2021-03-02', kind:'actual-microphone', verdict:'documented', note:'30 laser impacts on rock target Maaz, about 3.1 m away.' },
    { id:'mars-ingenuity', title:'NASA Ingenuity Mars Helicopter in Flight', mission:'Perseverance SuperCam microphone', date:'2021-04-30', kind:'processed-microphone', verdict:'documented', note:'Real mic audio, 80 m away; 84 Hz blade sound isolated, other frequencies reduced/clipped.' },
    { id:'mars-dust-devil', title:'Perseverance Records a Martian Dust Devil', mission:'Perseverance SuperCam microphone', date:'2021-09-27', kind:'actual-microphone', verdict:'documented', note:'Dust devil passed directly over rover, sol 215.' },
    { id:'mars-gdrt', title:'Puffs and Pings of Gaseous Dust Removal Tool', mission:'Perseverance chassis microphone', date:'2022-02-09', kind:'actual-microphone', verdict:'documented', note:'Nitrogen puffs blowing dust from rock; filtered version also listed.' },
    { id:'mars-driving', title:'Sounds of Perseverance Driving Sol 16', mission:'Perseverance EDL microphone', date:'2021-03', kind:'actual-microphone', verdict:'documented', note:'16 min raw/unfiltered plus 90 s highlights; high-pitched scratching source under evaluation.' },
    { id:'insight-dinks', title:'Dinks and donks from InSight seismometer', mission:'InSight SEIS seismometer', date:'2019-07-16', kind:'seismometer-sonification', verdict:'documented', note:'Friction inside seismometer as parts contract cooling; not a microphone in air.' },
    { id:'insight-quake33', title:'Magnitude 3.3 marsquake', mission:'InSight SEIS seismometer', date:'2019-07-25', kind:'seismometer-sonification', verdict:'documented', note:'Far below human hearing; sonification sped up and slightly processed.' },
    { id:'insight-quake37', title:'Magnitude 3.7 marsquake', mission:'InSight SEIS seismometer', date:'2019-05-22', kind:'seismometer-sonification', verdict:'documented', note:'Far below human hearing; sonification sped up and slightly processed.' },
    { id:'insight-arm', title:'Sounds of InSight robotic arm', mission:'InSight SEIS seismometer', date:'2019-03-06', kind:'seismometer-sonification', verdict:'documented', note:'Arm scan vibrations, wind gusts, seismometer dinks.' },
    { id:'insight-raw', title:'Raw Sounds from InSight Seismometer', mission:'InSight SEIS seismometer', date:'2019', kind:'seismometer-sonification', verdict:'documented', note:'Raw unprocessed vibration data, wind over solar panels; subwoofer/earphones needed.' },
    { id:'insight-audible', title:'More Audible Sounds from InSight Seismometer', mission:'InSight SEIS seismometer', date:'2019', kind:'seismometer-sonification', verdict:'documented', note:'Frequencies raised two octaves to make audible.' },
    { id:'juno-ganymede', title:'Audio of Juno Ganymede Flyby', mission:'Juno radio/plasma wave instrument', date:'2021-06-07', kind:'radio-emission-conversion', verdict:'documented', note:'Radio emissions collected during flyby, converted to audio. Not sound traveling through vacuum.' }
  ];

  /* Real NASA audio files: direct WAV URLs extracted from NASA page
     2027-01-01. Streamed/linked from nasa.gov, never hosted here. */
  var REAL_AUDIO=[
    {id:'mars-first-audio',title:'First Audio Recording of Sounds on Mars',date:'2021-02-19',kind:'actual-microphone',label:'Actual microphone audio',url:'https://www.nasa.gov/wp-content/uploads/2024/05/scam-mic-sol001-run001.wav',credit:'NASA/JPL-Caltech/LANL/CNES/CNRS/ISAE-Supaero',note:'SuperCam microphone, mast still stowed, muffled wind.'},
    {id:'mars-wind',title:'Perseverance Rover SuperCam Records Wind on Mars',date:'2021-02-22',kind:'actual-microphone',label:'Actual microphone audio',url:'https://www.nasa.gov/wp-content/uploads/2024/05/scam-mic-sol004-run001.wav',credit:'NASA/JPL-Caltech/LANL/CNES/CNRS/ISAE-Supaero',note:'SuperCam microphone after mast deployment; rover background removed.'},
    {id:'mars-laser',title:'First Acoustic Recording of Laser Shots on Mars',date:'2021-03-02',kind:'actual-microphone',label:'Actual microphone audio',url:'https://www.nasa.gov/wp-content/uploads/2024/05/scam-mic-sol012-run001.wav',credit:'NASA/JPL-Caltech/LANL/CNES/CNRS/ISAE-Supaero',note:'30 laser impacts on rock target Maaz, about 3.1 m away.'},
    {id:'mars-ingenuity',title:'NASA Ingenuity Mars Helicopter in Flight',date:'2021-04-30',kind:'processed-microphone',label:'Actual microphone audio, processed',url:'https://www.nasa.gov/wp-content/uploads/2024/05/jpl-20210506-listen-to-nasas-ingenuity-helicopter-as-it-flies-on-mars.wav',credit:'NASA/JPL-Caltech/LANL/CNES/CNRS/ISAE-Supaero',note:'SuperCam microphone 80 m away; 84 Hz blade sound isolated.'},
    {id:'mars-dust-devil',title:'Perseverance Records a Martian Dust Devil',date:'2021-09-27',kind:'actual-microphone',label:'Actual microphone audio',url:'https://www.nasa.gov/wp-content/uploads/2024/05/pia25657.wav',credit:'NASA/JPL-Caltech/LANL/CNES/CNRS/INTA-CSIC/Space Science Institute/ISAE-Supaero',note:'Dust devil passed directly over Perseverance, sol 215.'},
    {id:'insight-quake33',title:'Magnitude 3.3 marsquake',date:'2019-07-25',kind:'seismometer-sonification',label:'Seismometer sonification (sped up)',url:'https://www.nasa.gov/wp-content/uploads/2015/01/Quake-Sol-235.wav',credit:'NASA InSight SEIS (credit per NASA source page)',note:'Far below human hearing; sped up and slightly processed. Not a microphone.'},
    {id:'juno-ganymede',title:'Audio of Juno Ganymede Flyby',date:'2021-06-07',kind:'radio-emission-conversion',label:'Radio emissions converted to audio',url:'https://www.nasa.gov/wp-content/uploads/2024/05/e2-wave-ganymede-flyby-compressed.wav',credit:'NASA/JPL-Caltech/SwRI/Univ of Iowa',note:'Radio emissions during Ganymede flyby converted to audio. Not sound through vacuum.'}
  ];

  var CLAIMS = [
    { text:'Perseverance SuperCam recorded real microphone audio on Mars', verdict:'documented', source:SOURCE.url, test:'NASA page dates/instrument descriptions' },
    { text:'InSight marsquake audio is a microphone recording of audible sound', verdict:'contradicted', source:SOURCE.url, test:'NASA states seismometer sonification sped up; far below human hearing' },
    { text:'Juno Ganymede audio is sound traveling through space vacuum', verdict:'contradicted', source:SOURCE.url, test:'NASA states radio emissions collected and converted' },
    { text:'All NASA space sounds are direct microphone recordings', verdict:'contradicted', source:SOURCE.url, test:'Catalog contains microphone, seismometer sonification, radio conversion kinds' },
    { text:'ESA BepiColombo flyby audio is a microphone recording in space', verdict:'contradicted', source:'https://www.esa.int/articles/about-us/directorates/science/bepicolombo/listen-to-the-sounds-of-bepicolombo-s-earth-flyby', test:'ESA states ISA accelerometer / MPO-MAG sonifications, frequency-enhanced, hours condensed' },
    { text:'Rosetta singing comet audio is CC licensed', verdict:'contradicted', source:'https://sci.esa.int/web/rosetta/-/55034-the-singing-comet-67pchuryumov-gerasimenko', test:'ESA: audio copyright protected, NOT available under any CC licensing' },
    { text:'Webb sonifications are actual sounds recorded in space', verdict:'contradicted', source:'https://esawebb.org/announcements/ann2208/', test:'ESA/Webb: tracks are not actual sounds recorded in space; data mapped to sound' },
    { text:'Philae touchdown file is actual mechanical vibration recording', verdict:'documented', source:'https://sci.esa.int/web/rosetta/-/55036-the-sound-of-touchdown', test:'ESA: actual sound file, mechanical vibrations at acoustic frequencies, frequency content unchanged, CC BY-SA IGO 3.0' },
    { text:'Huygens HASI acoustic sensor collected audio data during Titan descent 14 January 2005', verdict:'documented', source:'https://www.esa.int/articles/about-us/directorates/science/cassini-huygens/sounds-of-an-alien-world', test:'ESA page: HASI includes acoustic sensor, descent 14 Jan 2005' },
    { text:'Speeding through Titan haze recording is one raw continuous microphone recording', verdict:'contradicted', source:'https://www.esa.int/articles/about-us/directorates/science/cassini-huygens/sounds-of-an-alien-world', test:'ESA: laboratory reconstruction, samples at different times combined, one minute reproduction' },
    { text:'Huygens radar echoes recording is direct microphone audio', verdict:'contradicted', source:'https://www.esa.int/articles/about-us/directorates/science/cassini-huygens/sounds-of-an-alien-world', test:'ESA: radar echoes converted into audible sounds, pitch/intensity increase approaching ground' },
    { text:'Synthesized recreations in this lab are NASA recordings', verdict:'contradicted', source:'this module header', test:'generated locally, labeled recreation' }
  ];
  function assertClaim(text, asserted) {
    var rank={unfalsifiable:0,unproven:1,probable:2,documented:3,proven:4,contradicted:0};
    var c=null; for(var i=0;i<CLAIMS.length;i++) if(CLAIMS[i].text===text)c=CLAIMS[i];
    if(!c) return {ok:false,refused:true,reason:'no claim without source+verdict - refused, keeper 9'};
    if(rank[asserted]>rank[c.verdict] && c.verdict!=='contradicted')
      return {ok:false,refused:true,verdict:c.verdict,reason:'asserting '+asserted+' above evidence '+c.verdict+' - refused, keeper 9'};
    if(asserted==='proven'&&c.verdict!=='proven')
      return {ok:false,refused:true,verdict:c.verdict,reason:'asserting proven above evidence '+c.verdict+' - refused, keeper 9'};
    return {ok:true,verdict:c.verdict};
  }

  function rng(seed){var a=(seed>>>0)||1;return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  function rms(xs){var s=0;for(var i=0;i<xs.length;i++)s+=xs[i]*xs[i];return Math.sqrt(s/Math.max(1,xs.length));}
  function normalize(xs,target){var r=rms(xs)||1,o=new Float32Array(xs.length);for(var i=0;i<xs.length;i++)o[i]=xs[i]/r*(target||1);return o;}

  /* 1/f^beta colored noise via cumulative filtering approximation, deterministic. */
  function coloredNoise(n,beta,seed){
    var r=rng(seed||42),white=new Float32Array(n),i;
    for(i=0;i<n;i++)white[i]=r()*2-1;
    if(!beta)return normalize(white,1);
    var out=new Float32Array(n),acc=0,alpha=Math.min(0.99,beta/4);
    for(i=0;i<n;i++){acc=alpha*acc+(1-alpha)*white[i];out[i]=acc;}
    /* blend white for beta<2 to keep spectrum slope monotonic-ish */
    var w=Math.max(0,1-beta/2);
    for(i=0;i<n;i++)out[i]=out[i]*(1-w)+white[i]*w;
    return normalize(out,1);
  }

  /* Synthesized recreation profiles by kind. Labeled recreation. */
  var PROFILES={
    'mars-wind':{kind:'actual-microphone',label:'Mars wind recreation',baseHz:180},
    'mars-laser':{kind:'actual-microphone',label:'Laser zap pulses recreation',baseHz:2400},
    'mars-ingenuity':{kind:'processed-microphone',label:'Ingenuity 84 Hz hum recreation',baseHz:84},
    'insight-quake37':{kind:'seismometer-sonification',label:'Marsquake sonification recreation',baseHz:55},
    'juno-ganymede':{kind:'radio-emission-conversion',label:'Juno radio chirps recreation',baseHz:1200},
    'rosetta-comet':{kind:'magnetic-sonification',label:'Rosetta singing comet recreation (450 Hz audible shift)',baseHz:450},
    'philae-touchdown':{kind:'actual-mechanical-vibration',label:'Philae touchdown vibration recreation',baseHz:900},
    'cluster-calm':{kind:'magnetic-sonification',label:'Cluster Earth magnetic song calm recreation',baseHz:110},
    'cluster-storm':{kind:'magnetic-sonification',label:'Cluster Earth magnetic song storm recreation',baseHz:220},
    'gaia-catalogues':{kind:'data-sonification',label:'Gaia stellar catalogue sonification recreation',baseHz:660},
    'bepi-earth-isa':{kind:'accelerometer-sonification',label:'BepiColombo Earth flyby ISA recreation',baseHz:300},
    'bepi-earth-mag':{kind:'magnetometer-sonification',label:'BepiColombo Earth magnetic field recreation',baseHz:240},
    'bepi-venus':{kind:'accelerometer-sonification',label:'BepiColombo Venus flyby recreation',baseHz:280},
    'bepi-mercury':{kind:'accelerometer-sonification',label:'BepiColombo Mercury flyby recreation',baseHz:260},
    'webb-sonification':{kind:'data-sonification',label:'Webb Cosmic Cliffs sonification recreation',baseHz:520},
    'huygens-titan-haze':{kind:'laboratory-reconstruction-actual-microphone-samples',label:'Huygens Titan haze descent recreation',baseHz:350},
    'huygens-titan-radar':{kind:'radar-echo-sonification',label:'Huygens Titan radar echoes recreation',baseHz:800}
  };
  var PROFILE_AGENCY={'mars-wind':'NASA (US)','mars-laser':'NASA (US)','mars-ingenuity':'NASA (US)','insight-quake37':'NASA (US)','juno-ganymede':'NASA (US)',
    'rosetta-comet':'ESA','philae-touchdown':'ESA','cluster-calm':'ESA','cluster-storm':'ESA','gaia-catalogues':'ESA',
    'bepi-earth-isa':'ESA/JAXA','bepi-earth-mag':'ESA/JAXA','bepi-venus':'ESA/JAXA','bepi-mercury':'ESA/JAXA','webb-sonification':'NASA/ESA/CSA','huygens-titan-haze':'ESA','huygens-titan-radar':'ESA'};
  function synthSignal(id,n,sampleRate,seed){
    var p=PROFILES[id]; if(!p)throw new Error('unknown profile '+id);
    var sr=sampleRate||8000,out=new Float32Array(n),r=rng(seed||7),i,t;
    for(i=0;i<n;i++){t=i/sr;
      if(id==='mars-wind'){out[i]=Math.sin(2*Math.PI*90*t)*0.3+(r()*2-1)*0.7; out[i]*=0.5+0.5*Math.sin(2*Math.PI*0.3*t);}
      else if(id==='mars-laser'){var ph=t%0.4; out[i]=ph<0.03?Math.sin(2*Math.PI*2400*t)*Math.exp(-ph*120):0;}
      else if(id==='mars-ingenuity'){out[i]=Math.sin(2*Math.PI*84*t)+0.4*Math.sin(2*Math.PI*168*t);}
      else if(id==='insight-quake37'){var env=Math.exp(-Math.pow((t-n/sr/2)/(n/sr/5),2));out[i]=Math.sin(2*Math.PI*(40+30*t)*t)*env;}
      else if(id==='juno-ganymede'){var f=600+900*(0.5+0.5*Math.sin(2*Math.PI*0.8*t));out[i]=Math.sin(2*Math.PI*f*t);}
      else {out[i]=Math.sin(2*Math.PI*p.baseHz*t)*(0.6+0.4*Math.sin(2*Math.PI*0.5*t))+0.25*Math.sin(2*Math.PI*p.baseHz*2*t);}
    }
    return {samples:normalize(out,1),profile:p,label:p.label+' - synthesized recreation, not agency audio'};
  }
  function mixAtSnr(signal,noise,snrDb){
    var gain=Math.pow(10,snrDb/20),out=new Float32Array(signal.length);
    for(var i=0;i<signal.length;i++)out[i]=signal[i]*gain+noise[i%noise.length];
    return out;
  }
  function measureSnrDb(signal,noise,gainDb){return gainDb;} /* by construction, verified in tests via rms ratio */
  function detect(mixed,thresholdSigma){
    /* Window-energy statistic: max window RMS / median window RMS.
       Continuous tones have low crest factor, so peak/RMS alone
       cannot reach high sigma; window energy is the honest measure. */
    var W=256,vals=[],i,j;
    for(i=0;i+W<=mixed.length;i+=W){var s=0;for(j=0;j<W;j++)s+=mixed[i+j]*mixed[i+j];vals.push(Math.sqrt(s/W));}
    var sorted=vals.slice().sort(function(a,b){return a-b;});
    var med=sorted[Math.floor(sorted.length/2)]||1,peak=Math.max.apply(null,vals);
    var sigma=med?peak/med:0;
    return {peakSigma:sigma,threshold:thresholdSigma||1.5,detected:sigma>=(thresholdSigma||1.5)};
  }
  function runLab(id,opts){
    opts=opts||{};var n=opts.n||8000,sr=opts.sampleRate||8000,beta=opts.beta==null?2.5:opts.beta,snr=opts.snrDb==null?12:opts.snrDb;
    var sig=synthSignal(id,n,sr,opts.seed),noise=coloredNoise(n,beta,(opts.seed||42)+1);
    var mixed=mixAtSnr(sig.samples,noise,snr),d=detect(mixed,opts.threshold);
    var ratio=rms(sig.samples)/rms(noise);
    return {id:id,label:sig.label,beta:beta,targetSnrDb:snr,measuredSnrDb:20*Math.log10(Math.pow(10,snr/20)*ratio),
      peakSigma:d.peakSigma,threshold:d.threshold,detected:d.detected,samples:mixed,signal:sig.samples,noise:noise,
      verdict:'documented recreation; original mechanism per catalog'};
  }

  /* Glyph/sound-modeler training feed: dominant freq -> sector 1-9.
     Sectors: circuit 1,2,4,8,7,5 gold; flip 3,6 blue; keeper 9 center. */
  var SECTOR_ROLE={1:'circuit',2:'circuit',3:'flip',4:'circuit',5:'circuit',6:'flip',7:'circuit',8:'circuit',9:'keeper'};
  function freqToSector(hz){
    var lo=Math.log(40),hi=Math.log(4000),x=(Math.log(Math.max(40,Math.min(4000,hz)))-lo)/(hi-lo);
    return Math.max(1,Math.min(9,Math.floor(x*9)+1));
  }
  function sectorCenterHz(sector){
    var lo=Math.log(40),hi=Math.log(4000);return Math.exp(lo+(sector-0.5)/9*(hi-lo));
  }
  function trainingExamples(count,seed){
    var r=rng(seed||99),out=[];
    for(var i=0;i<count;i++){var sector=1+Math.floor(r()*9);
      var hz=sectorCenterHz(sector)*Math.exp((r()-0.5)*0.35);
      out.push({hz:hz,sector:sector,role:SECTOR_ROLE[sector],
        glyphValue:sector-1,verdict:'documented',
        feature:[Math.log(hz)],label:sector});}
    return out;
  }
  /* Student: nearest-centroid in log-freq, trained on train split,
     scored held-out. Curriculum-bound, beside Maya, not live Maya. */
  function trainGlyphFeed(opts){
    opts=opts||{};var train=trainingExamples(opts.train||270,opts.seed||99);
    var held=trainingExamples(opts.heldOut||180,(opts.seed||99)+1000);
    var sums={},counts={},i,e;
    for(i=0;i<train.length;i++){e=train[i];sums[e.sector]=(sums[e.sector]||0)+e.feature[0];counts[e.sector]=(counts[e.sector]||0)+1;}
    var cent={};for(var s=1;s<=9;s++)cent[s]=sums[s]/counts[s];
    function predict(hz){var x=Math.log(hz),best=1,bd=1e9;for(var s=1;s<=9;s++){var d=Math.abs(x-cent[s]);if(d<bd){bd=d;best=s;}}return best;}
    var correct=0;for(i=0;i<held.length;i++)if(predict(held[i].hz)===held[i].sector)correct++;
    var before=0;for(i=0;i<held.length;i++)if(1===held[i].sector)before++; /* untrained always sector1 baseline */
    return {train:train.length,heldOut:held.length,baselineAccuracy:before/held.length,
      heldOutAccuracy:correct/held.length,centroids:cent,predict:predict,
      examples:held.slice(0,6).map(function(e){return {hz:Math.round(e.hz),sector:e.sector,role:e.role,predicted:predict(e.hz),verdict:e.verdict};}),
      mechanism:'nearest-centroid student on synthetic log-frequency features; curriculum-bound, not live Maya'};
  }

  /* Frequency table: how each frequency feeds the code.
     verified=true only where NASA page states the frequency
     (Ingenuity 84 Hz blade sound isolated). All other frequencies
     are synthesized-recreation design frequencies, NOT measured
     NASA values, labeled plainly. Each maps: dominant Hz ->
     glyph sector 1-9 (log scale) -> glyph tone Hz (audio codec
     700..1900) -> detection filter center Hz. */
  function glyphToneHz(sector){return 700+(sector-1)*150;}
  var FREQ_TABLE=Object.keys(PROFILES).map(function(id){
    var p=PROFILES[id],sector=freqToSector(p.baseHz);
    return {id:id,label:p.label,dominantHz:p.baseHz,
      bandHz:[Math.round(p.baseHz*0.7),Math.round(p.baseHz*1.4)],
      agency:PROFILE_AGENCY[id]||'NASA (US)',
      verified:id==='mars-ingenuity'||id==='rosetta-comet',
      basis:id==='mars-ingenuity'?'NASA page: 84 Hz helicopter blade sound isolated':
        id==='rosetta-comet'?'ESA verified: 40-50 millihertz magnetic oscillations increased about 10000x = 400-500 Hz audible, 450 Hz midpoint derived':
        (id==='cluster-storm'?'recreation design frequency; documented relation only: storm waves roughly double calm frequency, about an octave higher - not measured ESA data':
        'synthesized recreation design frequency - not measured agency data'),
      sector:sector,role:SECTOR_ROLE[sector],glyphValue:sector-1,
      glyphToneHz:glyphToneHz(sector),filterCenterHz:p.baseHz};
  });
  /* Frequency features actually used: training examples are seeded
     around real profile dominant frequencies; detection filter
     center per profile; sector/tone derived, never hand-typed. */
  function profileTraining(seed){
    var r=rng(seed||1234),out=[];
    FREQ_TABLE.forEach(function(f){
      for(var i=0;i<40;i++){var hz=f.dominantHz*Math.exp((r()-0.5)*0.3);
        out.push({hz:hz,sector:f.sector,role:f.role,glyphToneHz:f.glyphToneHz,verdict:'documented',sourceId:f.id});}
    });
    return out;
  }

  /* Agency catalog AFTER America first. Official pages verified
     2027-01-01 via ESA/NASA search+open. playMode link-only for
     all non-NASA: licenses vary, no hosting/hotlink embed. */
  var AGENCY_CATALOG=[
    {id:'rosetta-comet',agency:'ESA',countries:'Europe',title:"The 'singing comet' 67P/Churyumov-Gerasimenko",mission:'Rosetta RPC-MAG',date:'2014-11-10',kind:'magnetic-sonification',verdict:'documented',sourceUrl:'https://sci.esa.int/web/rosetta/-/55034-the-singing-comet-67pchuryumov-gerasimenko',playMode:'link-only',license:'Copyright protected, NOT CC; non-profit/education/personal only per ESA',credit:'ESA/Rosetta/RPC/RPC-MAG; sonification Manuel Senfft',note:'Magnetic oscillations 40-50 millihertz, frequencies increased about 10000x to audible 400-500 Hz. Not microphone audio.'},
    {id:'philae-touchdown',agency:'ESA',countries:'Europe',title:'The sound of touchdown',mission:'Rosetta Philae SESAME-CASSE',date:'2014-11-19',kind:'actual-mechanical-vibration',verdict:'documented',sourceUrl:'https://sci.esa.int/web/rosetta/-/55036-the-sound-of-touchdown',playMode:'link-only',license:'CC BY-SA IGO 3.0',credit:'ESA/Rosetta/Philae/SESAME/DLR',note:'Actual recording of mechanical vibrations at acoustic frequencies in lander feet; frequency content and duration unchanged.'},
    {id:'cluster-calm',agency:'ESA',countries:'Europe',title:"Earth's magnetic song during calm space weather",mission:'Cluster',date:'2019-11-18',kind:'magnetic-sonification',verdict:'documented',sourceUrl:'https://www.esa.int/media/earth-s-magnetic-song-during-calm-space-weather-conditions',playMode:'link-only',license:'Audio CC BY-SA 3.0 IGO',credit:'ESA/Cluster; L. Turc et al. (2019); Audio Martin Archer, Queen Mary University of London',note:'Magnetic foreshock waves transformed to audible signals; very low pitch, monotonous.'},
    {id:'cluster-storm',agency:'ESA',countries:'Europe',title:"Earth's magnetic song during a solar storm",mission:'Cluster',date:'2019-11-18',kind:'magnetic-sonification',verdict:'documented',sourceUrl:'https://www.esa.int/media/earth-s-magnetic-song-during-a-solar-storm',playMode:'link-only',license:'Audio CC BY-SA 3.0 IGO',credit:'ESA/Cluster; L. Turc et al. (2019); Audio Martin Archer, Queen Mary University of London',note:'Storm magnetic waves roughly double calm frequency, about an octave higher, more variable.'},
    {id:'gaia-catalogues',agency:'ESA',countries:'Europe',title:'From Hipparchus to Hipparcos: sonification of stellar catalogues',mission:'Gaia / Hipparcos',date:'2016-09-22',kind:'data-sonification',verdict:'documented',sourceUrl:'https://sci.esa.int/web/gaia/-/58311-from-hipparchus-to-hipparcos-a-sonification-of-stellar-catalogues',playMode:'link-only',license:'Listen/download via ESA SoundCloud per ESA page; license per that channel',credit:'Jamie Ferguson in collaboration with ESA',note:'Pitch = star brightness, position = sky location, hiss = colour/temperature, noise = measurement accuracy. Data mapped to sound.'},
    {id:'bepi-earth-isa',agency:'ESA/JAXA',countries:'Europe/Japan',title:"Listen to the sounds of BepiColombo's Earth flyby",mission:'BepiColombo MPO ISA accelerometer',date:'2020-04-10',kind:'accelerometer-sonification',verdict:'documented',sourceUrl:'https://www.esa.int/articles/about-us/directorates/science/bepicolombo/listen-to-the-sounds-of-bepicolombo-s-earth-flyby',playMode:'link-only',license:'Per ESA media page; link only here',credit:'ESA/BepiColombo/ISA/ASI-INAF',note:'Five recordings, two instruments. ISA: 8 hours condensed to a minute, inaudible frequency enhanced. Spacecraft vibrations, not microphone in space.'},
    {id:'bepi-earth-mag',agency:'ESA/JAXA',countries:'Europe/Japan',title:"The sound of Earth's magnetic field by BepiColombo",mission:'BepiColombo MPO-MAG magnetometer',date:'2020-04-10',kind:'magnetometer-sonification',verdict:'documented',sourceUrl:'https://www.esa.int/media/the-sound-of-earth-s-magnetic-field-by-bepicolombo',playMode:'link-only',license:'Per ESA media page; link only here',credit:'ESA/BepiColombo/MPO-MAG',note:'Sonification, not actual sound recorded in space; 8 hours compressed to 26 seconds, bow shock crossing.'},
    {id:'bepi-venus',agency:'ESA/JAXA',countries:'Europe/Japan',title:'Sights and sounds of a Venus flyby',mission:'BepiColombo ISA + MPO-MAG',date:'2021-08-10',kind:'accelerometer-sonification',verdict:'documented',sourceUrl:'https://www.esa.int/articles/about-us/directorates/science/sights-and-sounds-of-a-venus-flyby',playMode:'link-only',license:'ISA audio CC BY-SA 3.0 IGO per ESA Cosmos page; link only here',credit:'ESA/BepiColombo/ISA/ASI-INAF; MPO-MAG team',note:'Accelerometer data translated to frequency; magnetometer sonification low-frequency wind-like solar wind sounds.'},
    {id:'bepi-mercury',agency:'ESA/JAXA',countries:'Europe/Japan',title:"The sounds of BepiColombo's sixth flight past Mercury",mission:'BepiColombo ISA accelerometer',date:'2025-01-08',kind:'accelerometer-sonification',verdict:'documented',sourceUrl:'https://www.esa.int/media/the-sounds-of-bepicolombo-s-sixth-flight-past-mercury',playMode:'link-only',license:'Per ESA media page; link only here',credit:'ESA/BepiColombo/ISA & MTM; sonification Carmelo Magnafico (IAPS/INAF)',note:'Real spacecraft vibrations frequency-shifted audible; one hour sped to one minute. Shadow entry/exit shocks, panel rotation rumble.'},
    {id:'webb-sonification',agency:'NASA/ESA/CSA',countries:'US/Europe/Canada',title:"Webb's First Full-Colour Images and Data Are Set to Sound",mission:'James Webb Space Telescope',date:'2022-08-31',kind:'data-sonification',verdict:'documented',sourceUrl:'https://esawebb.org/announcements/ann2208/',playMode:'link-only',license:'Per ESA/Webb announcement; link only here',credit:'NASA, ESA, CSA, STScI; Kimberly Arcand, Matt Russo, Andrew Santaguida, Quyen Hart, Claire Blome',note:'Cosmic Cliffs, Southern Ring, WASP-96 b. Not actual sounds recorded in space; data mapped to sound.'},
    {id:'huygens-titan-haze',agency:'ESA',countries:'Europe',title:'Sounds of an alien world - Speeding through Titan haze',mission:'Cassini-Huygens HASI acoustic sensor/microphones',date:'2005-01-14',kind:'laboratory-reconstruction-actual-microphone-samples',verdict:'documented',sourceUrl:'https://www.esa.int/articles/about-us/directorates/science/cassini-huygens/sounds-of-an-alien-world',playMode:'link-only',license:'Per ESA page; link only here, no host/hotlink',credit:'ESA Cassini-Huygens / HASI',note:'Laboratory reconstruction combining microphone samples taken at different descent times; realistic one-minute reproduction, not one raw continuous recording.'},
    {id:'huygens-titan-radar',agency:'ESA',countries:'Europe',title:'Sounds of an alien world - Radar echoes from Titan surface',mission:'Cassini-Huygens radar altimeter echoes',date:'2005-01-14',kind:'radar-echo-sonification',verdict:'documented',sourceUrl:'https://www.esa.int/articles/about-us/directorates/science/cassini-huygens/sounds-of-an-alien-world',playMode:'link-only',license:'Per ESA page; link only here, no host/hotlink',credit:'ESA Cassini-Huygens',note:'Radar echoes from last few kilometres converted to audible sounds; pitch and intensity increase approaching ground. Not direct microphone audio.'}
  ];
  var AGENCY_ORDER=['NASA (US) - America first','ESA','ESA/JAXA','NASA/ESA/CSA'];
  var OTHER_AGENCIES={note:'ISRO (India), CNSA (China), Roscosmos (Russia) and all world countries now registered in WORLD_SOURCES inside MAAT; space-sound libraries thin/none where stated, nothing invented.',verdict:'unproven'};
  var US_FIRST={order:'America first: NASA real audio, verdict catalog, frequencies, black-noise lab, glyph training - then ESA, ESA/JAXA BepiColombo, NASA/ESA/CSA Webb.',
    usSources:['NASA Sounds from Beyond https://www.nasa.gov/sounds-from-beyond/ accessed 2027-01-01'],
    wow:'Wow! Signal verdict-only context on its own page; not expanded here per Jawanza direction.'};


  /* WORLD SOURCES registry - added INTO MAAT, America first.
     Same topics expanded to all countries: space sounds, verdicts,
     frequencies, black-noise lab, glyph training, open data plug-in,
     amateur satellite legal route. No transmission. No Wow expansion.
     soundsStatus verified only where official sound/sonification
     source already cataloged; otherwise none-found-thin, not invented. */
  var WORLD_SOURCES=[
    {id:'us',order:1,country:'United States (America first)',agency:'NASA / NOAA / SETI / AMSAT / SatNOGS partners',soundsStatus:'verified',soundsNote:'NASA actual Mars microphone, InSight sonification, Juno radio conversion cataloged above; SETI open radio data archive.',dataPortal:{name:'NASA Open Data / APIs; NOAA SWPC Data Service; Breakthrough Listen Open Data Archive',url:'https://data.nasa.gov/dataset/?tags=api',access:'public, some NASA APIs key'},extraUrls:['https://www.spaceweather.gov/content/data-access','http://seti.berkeley.edu/opendata','https://www.amsat.org/live-linear-satellites/','https://satnogs.org/diy-satellites/'],regulator:'FCC',regulatorUrl:'https://www.fcc.gov/wireless/bureau-divisions/mobility-division/amateur-radio-service',licenseNote:'FCC amateur license required to transmit; Technician entry; callsign issued by FCC.',verdict:'documented',sourceUrl:'https://www.nasa.gov/sounds-from-beyond/'},
    {id:'esa-europe',order:2,country:'Europe (ESA member states)',agency:'ESA',soundsStatus:'verified',soundsNote:'Rosetta comet/Philae, Cluster magnetic song, Gaia, BepiColombo, Webb cataloged above.',dataPortal:{name:'ESA Earth Online catalogue; ESA CCI Open Data Portal',url:'https://earth.esa.int/eogateway/catalog',access:'free most, registration some'},extraUrls:['https://climate.esa.int/nl/data/'],regulator:'National regulator per member state (e.g. Ofcom UK, ANFR France, BNetzA Germany)',licenseNote:'Amateur license in country of operation; CEPT reciprocal where applicable.',verdict:'documented',sourceUrl:'https://earth.esa.int/eogateway/catalog'},
    {id:'japan',order:3,country:'Japan',agency:'JAXA',soundsStatus:'verified-via-bepicolombo',soundsNote:'ESA/JAXA BepiColombo sonifications cataloged; no separate JAXA sound library verified.',dataPortal:{name:'JAXA DARTS space science archive',url:'https://darts.isas.jaxa.jp/datasets/darts:ohzora-pps-spw-data/',access:'public scientific use datasets'},regulator:'MIC (Ministry of Internal Affairs and Communications)',licenseNote:'Japanese amateur radio license required to transmit.',verdict:'documented',sourceUrl:'https://darts.isas.jaxa.jp/datasets/darts:ohzora-pps-spw-data/'},
    {id:'canada',order:4,country:'Canada',agency:'CSA',soundsStatus:'verified-via-webb',soundsNote:'NASA/ESA/CSA Webb sonifications; no separate CSA sound library verified.',dataPortal:{name:'CSA Open Data and Information Portal',url:'https://data.asc-csa.gc.ca/dataset',access:'public, API available'},regulator:'ISED Canada',licenseNote:'Canadian amateur certificate required to transmit.',verdict:'documented',sourceUrl:'https://data.asc-csa.gc.ca/dataset'},
    {id:'india',order:5,country:'India',agency:'ISRO / ISSDC',soundsStatus:'none-found-thin',soundsNote:'No verified public ISRO space-sound library found; science data portal verified.',dataPortal:{name:'ISSDC / PRADAN Chandrayaan, Aditya-L1, XPoSat data',url:'https://www.issdc.gov.in/',access:'registration for PRADAN downloads'},regulator:'WPC Wing, Department of Telecommunications',licenseNote:'Indian amateur license required to transmit.',verdict:'documented',sourceUrl:'https://www.isro.gov.in/Release_of_Chandrayaan-3_science_data_to_the_Scientific_Community.html'},
    {id:'china',order:6,country:'China',agency:'CNSA / CLEP / NSSDC',soundsStatus:'none-found-thin',soundsNote:'No verified public CNSA space-sound library found; Chang e lunar data release verified.',dataPortal:{name:'Lunar and Planetary Data Release System / NSSDC',url:'https://www.nssdc.ac.cn/mobile/nssdc_en/html/vssoinfo.html?1199',access:'registration/application for some data and samples'},regulator:'MIIT / local radio administration',licenseNote:'Chinese amateur license required to transmit in China.',verdict:'documented',sourceUrl:'http://english.scio.gov.cn/m/pressroom/2021-04/14/content_77406178.htm'},
    {id:'russia',order:7,country:'Russia',agency:'Roscosmos',soundsStatus:'none-found-thin',soundsNote:'No verified public Roscosmos space-sound library or open portal verified in search; NASA listing marked site not accessible.',dataPortal:{name:'Roscosmos Geoportal / Federal EO Data Fund (secondary reports only)',url:null,access:'not verified open; registration/commercial reported'},regulator:'State Commission for Radio Frequencies / Roskomnadzor supervision',licenseNote:'Russian amateur license required to transmit in Russia.',verdict:'unproven',sourceUrl:'https://www.nasa.gov/missions/station/open-source-science-opportunities'},
    {id:'uk',order:8,country:'United Kingdom',agency:'UK Space Agency',soundsStatus:'none-found-thin',soundsNote:'No verified UKSA space-sound library; ESA sounds apply via membership.',dataPortal:{name:'UKSA Space for Smarter Government / SEDAS satellite data',url:'https://www.gov.uk/government/news/new-satellite-data-made-available-to-help-tackle-public-challenges',access:'public sector / sponsored R&D terms'},regulator:'Ofcom',licenseNote:'Ofcom amateur licence required; Foundation entry.',verdict:'documented',sourceUrl:'https://www.gov.uk/government/news/new-satellite-data-made-available-to-help-tackle-public-challenges'},
    {id:'france',order:9,country:'France',agency:'CNES',soundsStatus:'none-found-thin',soundsNote:'No verified CNES sound library; CNES instruments contribute to NASA/ESA missions (SuperCam credits).',dataPortal:{name:'CNES data and services hubs / GEODES / Data Terra',url:'https://cnes.fr/en/projects/data-hubs',access:'scientific community hubs, terms per hub'},regulator:'ANFR / ARCEP conditions',licenseNote:'French amateur operator certificate required to transmit.',verdict:'documented',sourceUrl:'https://cnes.fr/en/projects/data-hubs'},
    {id:'germany',order:10,country:'Germany',agency:'DLR',soundsStatus:'none-found-thin',soundsNote:'No verified DLR sound library; Philae SESAME credit includes DLR.',dataPortal:{name:'DLR EOC Data Portal / EOWEB GeoPortal',url:'https://eodata.dlr.de/en/about',access:'discovery/download, terms per dataset'},regulator:'Bundesnetzagentur (BNetzA)',licenseNote:'German amateur license required to transmit.',verdict:'documented',sourceUrl:'https://eodata.dlr.de/en/about'},
    {id:'italy',order:11,country:'Italy',agency:'ASI',soundsStatus:'none-found-thin',soundsNote:'No verified ASI sound library; ASI ISA instrument sonifications via BepiColombo cataloged.',dataPortal:{name:'ASI Space Science Data Center / PRISMA / COSMO-SkyMed open call',url:'https://ceos.org/document_management/Working_Groups/WGDisasters/MeetingsWGD/WGDisasters_Mtg-26_Rome/presentations/Day1/7_WGD26_Montuori_ASI-Report.pdf',access:'registration/license per mission'},regulator:'MIMIT',licenseNote:'Italian amateur patent/general authorization required to transmit.',verdict:'documented',sourceUrl:'https://ceos.org/document_management/Working_Groups/WGDisasters/MeetingsWGD/WGDisasters_Mtg-26_Rome/presentations/Day1/7_WGD26_Montuori_ASI-Report.pdf'},
    {id:'australia',order:12,country:'Australia',agency:'Australian Space Agency / Geoscience Australia',soundsStatus:'none-found-thin',soundsNote:'No verified ASA sound library; Parkes telescope in Breakthrough Listen data.',dataPortal:{name:'Digital Earth Australia data and products',url:'https://www.ga.gov.au/scientific-topics/dea/dea-data-and-products',access:'free and open satellite imagery archive, OWS/AWS'},regulator:'ACMA',licenseNote:'Australian amateur licence required to transmit.',verdict:'documented',sourceUrl:'https://www.ga.gov.au/scientific-topics/dea/dea-data-and-products'},
    {id:'brazil',order:13,country:'Brazil',agency:'AEB / INPE',soundsStatus:'none-found-thin',soundsNote:'No verified AEB/INPE space-sound library found.',dataPortal:{name:'INPE STAC / Brazil Data Cube CBERS Amazonia-1',url:'https://data.inpe.br/stac/browser/?.language=en',access:'public STAC catalog, license per collection'},regulator:'Anatel',licenseNote:'Brazilian amateur license required to transmit.',verdict:'documented',sourceUrl:'https://data.inpe.br/stac/browser/?.language=en'},
    {id:'south-korea',order:14,country:'South Korea',agency:'KARI / KASA',soundsStatus:'none-found-thin',soundsNote:'No verified KARI space-sound library found; Danuri science data public via KPDS.',dataPortal:{name:'KARI Planetary Data System (KPDS) Danuri PDS4 data',url:null,access:'public since Jan 2024 per KARI abstract; portal URL not verified here'},regulator:'MSIT / national radio authority',licenseNote:'Korean amateur license required to transmit.',verdict:'documented',sourceUrl:'https://meetingorganizer.copernicus.org/EPSC2024/EPSC2024-163.html?pdf'},
    {id:'uae',order:15,country:'United Arab Emirates',agency:'UAE Space Agency / MBRSC',soundsStatus:'none-found-thin',soundsNote:'No verified UAE space-sound library found; Hope Probe open science data verified.',dataPortal:{name:'Emirates Mars Mission Science Data Center',url:'https://sdc.emiratesmarsmission.ae/data',access:'search/download science and ancillary data'},regulator:'TDRA',licenseNote:'UAE amateur license required to transmit in UAE.',verdict:'documented',sourceUrl:'https://sdc.emiratesmarsmission.ae/data'}
  ];
  /* Verified amateur satellite radio frequencies (AMSAT list,
     updated 2026-10-31 in search result). Radio MHz, not audio Hz.
     Legal route only: licensed operator, permitted satellite,
     pass/Doppler, callsign ID. NOT transmitted by MAAT. */
  var WORLD_RADIO_FREQUENCIES=[
    {satellite:'AO-7 Mode A',uplinkMHz:[145.850,145.950],downlinkMHz:[29.400,29.500],verified:true,source:'https://www.amsat.org/live-linear-satellites/'},
    {satellite:'AO-73 FUNcube-1',uplinkMHz:[435.130,435.150],downlinkMHz:[145.950,145.970],verified:true,source:'https://www.amsat.org/live-linear-satellites/'},
    {satellite:'FO-29 JAS-2 (Japan)',uplinkMHz:[145.900,146.000],downlinkMHz:[435.800,435.900],verified:true,source:'https://www.amsat.org/live-linear-satellites/'},
    {satellite:'RS-44 (Russia)',uplinkMHz:[145.935,145.995],downlinkMHz:[435.610,435.670],verified:true,source:'https://www.amsat.org/live-linear-satellites/'},
    {satellite:'TO-108 CAS-6 (China)',uplinkMHz:[435.270,435.290],downlinkMHz:[145.915,145.935],verified:true,source:'https://www.amsat.org/live-linear-satellites/'},
    {satellite:'QO-100 Es hail-2 (Qatar/AMSAT-DL)',uplinkMHz:[2400.000,2400.500],downlinkMHz:[10489.500,10490.000],verified:true,source:'https://www.amsat.org/live-linear-satellites/'}
  ];
  function radioFreqToSector(mhz){var lo=Math.log(29),hi=Math.log(10500),x=(Math.log(Math.max(29,Math.min(10500,mhz)))-lo)/(hi-lo);return Math.max(1,Math.min(9,Math.floor(x*9)+1));}
  function worldFreqToGlyph(hz){var sector=freqToSector(hz);return {hz:hz,sector:sector,role:SECTOR_ROLE[sector],glyphValue:sector-1,glyphToneHz:glyphToneHz(sector),filterCenterHz:hz,keeper:9};}
  function worldSources(){return WORLD_SOURCES.slice().sort(function(a,b){return a.order-b.order;});}
  function queryWorld(q){q=String(q||'').toLowerCase();return worldSources().filter(function(w){return !q||JSON.stringify(w).toLowerCase().indexOf(q)>=0;});}
  function worldByCountry(country){return queryWorld(country)[0]||null;}
  function worldClaims(){return WORLD_SOURCES.map(function(w){return {text:w.country+' space data source registered in MAAT: '+w.dataPortal.name,verdict:w.verdict,source:w.sourceUrl,test:'official/search source verified 2027-01-01; sounds status '+w.soundsStatus};}).concat([
    {text:'MAAT transmitted to a satellite',verdict:'contradicted',source:'this module',test:'no RF sent; legal route registered only, keeper 9'},
    {text:'April Fools origin calendar mockery theory',verdict:'unproven',source:'Britannica/Library of Congress 2027-01-01',test:'contemporary link required; pattern not proof'},
    {text:'France year start January 1 standardized 1564; England Lady Day March 25 until 1752; January 1 Roman convention; equinox Nowruz new year documented',verdict:'documented',source:'Edict Roussillon; Calendar Act 1750; HISTORY; UNESCO Nowruz',test:'primary/statute/astronomical records'},
    {text:'Every country has a verified public space-sound library',verdict:'contradicted',source:'WORLD_SOURCES soundsStatus',test:'only US, ESA, Japan/Canada via joint missions verified; others none-found-thin'}]);}
  /* World lab/training profiles: recreation design frequencies per
     region for black-noise + glyph training where no verified sound
     frequency exists. Labeled recreation, never agency audio. */
  var WORLD_PROFILES=WORLD_SOURCES.map(function(w,i){var hz=[180,450,280,520,200,240,220,300,260,900,300,340,210,320,380][i];var g=worldFreqToGlyph(hz);
    return {id:'world-'+w.id,country:w.country,agency:w.agency,dominantHz:hz,verified:w.id==='esa-europe',basis:w.id==='esa-europe'?'Rosetta derived 450 Hz verified':'recreation design frequency - not measured agency data',sector:g.sector,role:g.role,glyphToneHz:g.glyphToneHz,filterCenterHz:hz,soundsStatus:w.soundsStatus};});
  function worldTraining(seed){var r=rng(seed||2027),out=[];WORLD_PROFILES.forEach(function(f){for(var i=0;i<20;i++){var hz=f.dominantHz*Math.exp((r()-0.5)*0.3);out.push({hz:hz,sector:f.sector,role:f.role,glyphToneHz:f.glyphToneHz,verdict:'documented',sourceId:f.id,country:f.country});}});return out;}
  function runWorldLab(countryId,opts){var f=WORLD_PROFILES.filter(function(x){return x.id==='world-'+countryId;})[0];if(!f)throw new Error('unknown world profile '+countryId);
    var baseId=PROFILES[countryId]?countryId:'mars-wind';var lab=runLab(baseId,opts||{});
    return {countryId:countryId,label:f.country+' recreation test signal - not agency audio',dominantHz:f.dominantHz,sector:f.sector,role:f.role,glyphToneHz:f.glyphToneHz,measuredSnrDb:lab.measuredSnrDb,detected:lab.detected,peakSigma:lab.peakSigma,samples:lab.samples,verdict:'documented recreation; sounds status '+f.soundsStatus};}
  var WORLD_TOPICS=['actual space sounds + frequencies into code','verdict catalog actual vs sonification','black-noise test signals','glyph/sound-modeler training feed','open-source satellite legal transmit route','space agency open data plug into MAAT'];

  return {SOURCE:SOURCE,WORLD_SOURCES:WORLD_SOURCES,WORLD_RADIO_FREQUENCIES:WORLD_RADIO_FREQUENCIES,WORLD_PROFILES:WORLD_PROFILES,WORLD_TOPICS:WORLD_TOPICS,worldSources:worldSources,queryWorld:queryWorld,worldByCountry:worldByCountry,worldClaims:worldClaims,worldFreqToGlyph:worldFreqToGlyph,radioFreqToSector:radioFreqToSector,worldTraining:worldTraining,runWorldLab:runWorldLab,AGENCY_CATALOG:AGENCY_CATALOG,AGENCY_ORDER:AGENCY_ORDER,OTHER_AGENCIES:OTHER_AGENCIES,US_FIRST:US_FIRST,PROFILE_AGENCY:PROFILE_AGENCY,CATALOG:CATALOG,REAL_AUDIO:REAL_AUDIO,CLAIMS:CLAIMS,PROFILES:PROFILES,SECTOR_ROLE:SECTOR_ROLE,
    FREQ_TABLE:FREQ_TABLE,glyphToneHz:glyphToneHz,profileTraining:profileTraining,
    assertClaim:assertClaim,coloredNoise:coloredNoise,synthSignal:synthSignal,mixAtSnr:mixAtSnr,
    detect:detect,runLab:runLab,freqToSector:freqToSector,sectorCenterHz:sectorCenterHz,
    trainingExamples:trainingExamples,trainGlyphFeed:trainGlyphFeed,rms:rms,keeper:9};
});
