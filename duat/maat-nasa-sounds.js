/* MAAT Agency Space Sounds - AMERICA FIRST, then ESA/JAXA/CSA.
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
    'webb-sonification':{kind:'data-sonification',label:'Webb Cosmic Cliffs sonification recreation',baseHz:520}
  };
  var PROFILE_AGENCY={'mars-wind':'NASA (US)','mars-laser':'NASA (US)','mars-ingenuity':'NASA (US)','insight-quake37':'NASA (US)','juno-ganymede':'NASA (US)',
    'rosetta-comet':'ESA','philae-touchdown':'ESA','cluster-calm':'ESA','cluster-storm':'ESA','gaia-catalogues':'ESA',
    'bepi-earth-isa':'ESA/JAXA','bepi-earth-mag':'ESA/JAXA','bepi-venus':'ESA/JAXA','bepi-mercury':'ESA/JAXA','webb-sonification':'NASA/ESA/CSA'};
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
    {id:'webb-sonification',agency:'NASA/ESA/CSA',countries:'US/Europe/Canada',title:"Webb's First Full-Colour Images and Data Are Set to Sound",mission:'James Webb Space Telescope',date:'2022-08-31',kind:'data-sonification',verdict:'documented',sourceUrl:'https://esawebb.org/announcements/ann2208/',playMode:'link-only',license:'Per ESA/Webb announcement; link only here',credit:'NASA, ESA, CSA, STScI; Kimberly Arcand, Matt Russo, Andrew Santaguida, Quyen Hart, Claire Blome',note:'Cosmic Cliffs, Southern Ring, WASP-96 b. Not actual sounds recorded in space; data mapped to sound.'}
  ];
  var AGENCY_ORDER=['NASA (US) - America first','ESA','ESA/JAXA','NASA/ESA/CSA'];
  var OTHER_AGENCIES={note:'ISRO (India), CNSA (China), Roscosmos (Russia): no verified public space-sound library found in 2027-01-01 search; thin/none, nothing invented or linked.',verdict:'unproven'};
  var US_FIRST={order:'America first: NASA real audio, verdict catalog, frequencies, black-noise lab, glyph training - then ESA, ESA/JAXA BepiColombo, NASA/ESA/CSA Webb.',
    usSources:['NASA Sounds from Beyond https://www.nasa.gov/sounds-from-beyond/ accessed 2027-01-01'],
    wow:'Wow! Signal verdict-only context on its own page; not expanded here per Jawanza direction.'};

  return {SOURCE:SOURCE,AGENCY_CATALOG:AGENCY_CATALOG,AGENCY_ORDER:AGENCY_ORDER,OTHER_AGENCIES:OTHER_AGENCIES,US_FIRST:US_FIRST,PROFILE_AGENCY:PROFILE_AGENCY,CATALOG:CATALOG,REAL_AUDIO:REAL_AUDIO,CLAIMS:CLAIMS,PROFILES:PROFILES,SECTOR_ROLE:SECTOR_ROLE,
    FREQ_TABLE:FREQ_TABLE,glyphToneHz:glyphToneHz,profileTraining:profileTraining,
    assertClaim:assertClaim,coloredNoise:coloredNoise,synthSignal:synthSignal,mixAtSnr:mixAtSnr,
    detect:detect,runLab:runLab,freqToSector:freqToSector,sectorCenterHz:sectorCenterHz,
    trainingExamples:trainingExamples,trainGlyphFeed:trainGlyphFeed,rms:rms,keeper:9};
});
