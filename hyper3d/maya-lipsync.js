/* Recreated: merge/maya-lipsync.js
   Precise lip sync: viseme timeline from the words, gated by real
   audio amplitude. Calm closed mouth when silent; pauses close lips. */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.LipSync = (function () {
  var OPEN = {0:0, 1:.02, 2:1, 3:.55, 4:.35, 5:.28}; /* rest closed open round wide teeth */
  function visemeFor(chunk) {
    var c = chunk.toLowerCase();
    if (/^[mbp]/.test(c)) return 1;
    if (/^(oo|ou|ow|o|u|w)/.test(c)) return 3;
    if (/^(ee|ea|e|i|y)/.test(c)) return 4;
    if (/^[fvszltdn]/.test(c)) return 5;
    return 2;
  }
  function buildTimeline(text) {
    var words = String(text || '').match(/[A-Za-z']+|[.,!?;:]/g) || [];
    var total = 0, parts = [];
    words.forEach(function (w) {
      if (/^[.,!?;:]$/.test(w)) { var wt = /[.!?]/.test(w) ? 5 : 3; parts.push({viseme:0,weight:wt}); total += wt; return; }
      (w.match(/oo|ou|ow|ee|ea|ch|sh|th|[a-z]/gi) || [w]).forEach(function (ch) {
        var weight = /[aeiou]/i.test(ch) ? 1.25 : .8;
        parts.push({viseme:visemeFor(ch), weight:weight}); total += weight;
      });
      parts.push({viseme:0, weight:.45}); total += .45;
    });
    var at = 0;
    return parts.map(function (p) { var s = total ? at / total : 0; at += p.weight;
      return { start:s, end:total ? at / total : 1, viseme:p.viseme }; });
  }
  function create(face) {
    var active=false, timeline=[], audio=null, startedAt=0, estimatedMs=0;
    var ctx=null, analyser=null, sourceEl=null, data=null, amp=0;
    function ensureAnalyser(a) {
      try {
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume();
        if (sourceEl === a || sourceEl) return;
        sourceEl = a;
        var src = ctx.createMediaElementSource(a);
        analyser = ctx.createAnalyser(); analyser.fftSize = 512;
        analyser.smoothingTimeConstant = .35;
        src.connect(analyser); analyser.connect(ctx.destination);
        data = new Uint8Array(analyser.fftSize);
      } catch (e) { analyser = null; }
    }
    function stop() { active=false; face.talking=false; face.jaw=0; face.viseme=0; }
    function loop() {
      if (!active) return;
      if (audio && (audio.ended || (audio.paused && performance.now()-startedAt > 400))) { stop(); return; }
      if (!audio && performance.now()-startedAt > estimatedMs + 400) { stop(); return; }
      var frac = (audio && audio.duration && isFinite(audio.duration))
        ? Math.min(1, audio.currentTime / audio.duration)
        : Math.min(1, (performance.now()-startedAt) / estimatedMs);
      var ev = timeline.filter(function(x){ return frac>=x.start && frac<x.end; })[0] || {viseme:0};
      face.viseme = ev.viseme;
      var target = OPEN[ev.viseme];
      if (analyser && data) {
        analyser.getByteTimeDomainData(data);
        var sum=0; for (var i=0;i<data.length;i++){ var v=(data[i]-128)/128; sum+=v*v; }
        var raw = Math.sqrt(sum/data.length);
        amp += (raw-amp) * (raw>amp ? .65 : .35);
        var gate = Math.max(0, Math.min(1, (amp-.012)*9));
        target *= gate; if (gate < .04 && face.jaw < .03) face.jaw = 0;
      } else target *= .72 + .28 * Math.sin(performance.now()/55);
      face.jaw += (target-face.jaw) * (target>face.jaw ? .72 : .55);
      setTimeout(loop, 50);
    }
    return {
      start:function(text, audioEl){ timeline=buildTimeline(text); audio=audioEl||null;
        active=true; startedAt=performance.now();
        estimatedMs=Math.max(700, String(text||'').length*68);
        face.talking=true; if (audio) ensureAnalyser(audio); loop(); },
      stop:stop, buildTimeline:buildTimeline, visemeFor:visemeFor
    };
  }
  return { create:create, buildTimeline:buildTimeline, visemeFor:visemeFor, OPEN:OPEN };
})();
