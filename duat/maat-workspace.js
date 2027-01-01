/* MaatWorkspace - MAAT global workspace integration architecture.
   Jawanza Charles, Superconductor 3D LLC. One code: MAAT. Keeper 9.

   Global Workspace Theory (Baars/Dehaene) as engineering architecture:
   specialist modules (learn, chain, consciousness, relay, gate, photon,
   rodin, maya adapter) publish candidate state to one shared workspace
   bus; candidates compete by salience; the winner is broadcast to every
   module (ignition), updating each module's internal state. The keeper
   (sector 9) is the workspace itself: integrated snapshot + checksum.

   Coupling measurement (feeds the consciousness integration proxy):
   mutual information between module states WITH workspace broadcast vs
   the same modules ISOLATED (identical private-noise streams, no shared
   signal). Score = normalized MI(workspace) - normalized MI(isolated).
   Honest label: broadcast is a common drive, so this measures real
   coupling through the workspace, not Phi and not consciousness. The
   pre-registered consciousness threshold is unchanged by this module. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.MaatWorkspace = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var KEEPER = 9, CIRCUIT = [1,2,4,8,7,5], FLIP = [3,6];
  var LABEL = 'global workspace bus: measured module coupling through broadcast (common drive), not Phi, not consciousness';
  // Coupling dynamics constants, declared before measurement.
  var DECAY = 0.72, COUPLING_WEIGHT = 0.65, PRIVATE_WEIGHT = 0.55;
  var MODULE_DEFS = Object.freeze([
    ['learn', 1, 'MaatLearn', 'maat-learn.js'],
    ['chain', 2, 'MaatChain', 'maat-chain.js'],
    ['consciousness', 4, 'MaatConsciousness', 'maat-consciousness.js'],
    ['relay', 8, 'MaatRelay', 'maat-relay.js'],
    ['gate', 7, 'GateOne', 'gate-one.js'],
    ['photon', 5, 'PhotonCore', 'photon-core.js'],
    ['rodin', 3, 'RodinCore', 'rodin-core.js'],
    ['maya', 6, 'MaatLive', 'maat-live.js']
  ]);

  function rng(seed){ var s = seed>>>0 || 1; return function(){ s ^= s<<13; s ^= s>>>17; s ^= s<<5; s>>>=0; return s/4294967296; }; }
  function sha(str){
    var h1=0x811c9dc5,h2=0x01000193;
    for(var i=0;i<str.length;i++){ h1^=str.charCodeAt(i); h1=Math.imul(h1,0x01000193)>>>0; h2^=str.charCodeAt(i)+i; h2=Math.imul(h2,0x85ebca6b)>>>0; }
    return ('0000000'+h1.toString(16)).slice(-8)+('0000000'+h2.toString(16)).slice(-8);
  }
  function signalOf(payload){
    if (typeof payload === 'number' && isFinite(payload)) return Math.max(-1, Math.min(1, payload));
    if (payload && typeof payload.signal === 'number' && isFinite(payload.signal))
      return Math.max(-1, Math.min(1, payload.signal));
    var h = sha(JSON.stringify(payload === undefined ? null : payload));
    return (parseInt(h.slice(0,8),16) / 0xffffffff) * 2 - 1;
  }
  function loadLib(globalName, file){
    try {
      if (typeof module !== 'undefined' && typeof require !== 'undefined') return require('./' + file);
    } catch(e){}
    return (typeof globalThis !== 'undefined' && globalThis[globalName]) || null;
  }

  function createWorkspace(){
    var modules = {}, order = [], pending = [], log = [], tick = 0, lastWinner = null;
    MODULE_DEFS.forEach(function(d){
      modules[d[0]] = { name:d[0], sector:d[1], globalName:d[2], file:d[3],
        state:0, vector:new Array(9).fill(0), published:null, source:'registered-only',
        inbox:[], subscriptions:{}, broadcastsReceived:0, broadcastsWon:0 };
      order.push(d[0]);
    });

    function register(name, opts){
      if (!modules[name]) {
        modules[name] = { name:name, sector:KEEPER, globalName:null, file:null,
          state:0, vector:new Array(9).fill(0), published:null, source:'registered-only',
          inbox:[], subscriptions:{}, broadcastsReceived:0, broadcastsWon:0 };
        order.push(name);
      }
      if (opts && typeof opts.state === 'number') modules[name].state = opts.state;
      return modules[name];
    }
    function subscribe(name, topic, handler){
      var m = register(name);
      (m.subscriptions[topic] = m.subscriptions[topic] || []).push(handler || true);
      return { ok:true, module:name, topic:topic, keeper:KEEPER };
    }
    function publish(name, topic, payload, salience){
      var m = register(name);
      var msg = { from:name, topic:String(topic || 'state'), payload:payload,
        salience: (typeof salience === 'number' && isFinite(salience)) ? salience : 0.5,
        signal: signalOf(payload), tick:tick };
      m.published = { topic:msg.topic, payload:payload, salience:msg.salience, tick:tick };
      pending.push(msg);
      return msg;
    }
    function publishState(name, payload, salience){
      var m = register(name); m.source = 'published';
      return publish(name, 'state', payload, salience);
    }
    // Competition + ignition: highest salience wins (circuit order breaks
    // ties), winner broadcast to every module, updating internal state.
    function broadcast(){
      tick++;
      if (!pending.length) return { ok:false, reason:'no candidates published', tick:tick, keeper:KEEPER };
      var ranked = pending.slice().sort(function(a,b){
        if (b.salience !== a.salience) return b.salience - a.salience;
        return order.indexOf(a.from) - order.indexOf(b.from);
      });
      var winner = ranked[0]; pending = [];
      var delivered = [];
      order.forEach(function(name){
        var m = modules[name];
        m.inbox.push({ from:winner.from, topic:winner.topic, signal:winner.signal, tick:tick });
        if (m.inbox.length > 50) m.inbox.shift();
        m.broadcastsReceived++;
        m.state = Math.tanh(DECAY*m.state + COUPLING_WEIGHT*winner.signal);
        m.vector[m.sector-1] = m.state;
        m.vector[KEEPER-1] = winner.signal; // keeper sector holds broadcast
        delivered.push(name);
        var handlers = m.subscriptions[winner.topic] || [];
        handlers.forEach(function(h){ if (typeof h === 'function') { try { h(winner); } catch(e){} } });
      });
      modules[winner.from].broadcastsWon++;
      lastWinner = { from:winner.from, topic:winner.topic, salience:winner.salience,
        signal:Math.round(winner.signal*10000)/10000, tick:tick, deliveredTo:delivered.slice() };
      log.push(lastWinner); if (log.length > 100) log.shift();
      return { ok:true, winner:lastWinner, candidates:ranked.length,
        delivered:delivered.length, tick:tick, keeper:KEEPER };
    }
    // Pull real summary state from live modules when loaded; never invent
    // values - unavailable modules are labeled registered-only.
    function syncFromModules(){
      var synced = [];
      MODULE_DEFS.forEach(function(d){
        var name=d[0], lib=loadLib(d[2], d[3]), m=modules[name], summary=null;
        try {
          if (lib) {
            if (name==='chain' && lib.blocks) summary={ blocks:lib.blocks().length };
            else if (name==='consciousness' && lib.generation) summary={ generation:lib.generation() };
            else if (name==='relay' && lib.relays) { var rs=lib.relays();
              summary={ relays:rs.length, meanHonesty:Math.round(rs.reduce(function(a,r){return a+(r.honesty||0);},0)/Math.max(1,rs.length)*1000)/1000 }; }
            else if (name==='learn' && lib.stats) summary={ stats:String(JSON.stringify(lib.stats())).slice(0,120) };
            else if (name==='gate') summary={ version:lib.VERSION||null, criteria:(lib.CRITERIA||[]).length };
            else if (name==='photon') summary={ functions:Object.keys(lib).length };
            else if (name==='rodin') summary={ circuit:lib.CIRCUIT||null, keeper:lib.core?9:null };
            else if (name==='maya') summary={ version:lib.VERSION||null, endpoints:Object.keys(lib.ENDPOINTS||{}).length, note:'adapter summary only, no network call' };
          }
        } catch(e){ summary=null; }
        if (summary) { publishState(name, summary, 0.5 + (m.sector/20)); m.source='live-module'; synced.push(name); }
        else { m.source='registered-only'; }
      });
      return { synced:synced, keeper:KEEPER };
    }
    function snapshot(){
      var snap = { tick:tick, keeper:KEEPER, label:LABEL,
        modules:order.map(function(name){ var m=modules[name];
          return { name:name, sector:m.sector, state:Math.round(m.state*10000)/10000,
            source:m.source, published:m.published, broadcastsReceived:m.broadcastsReceived,
            broadcastsWon:m.broadcastsWon, inbox:m.inbox.length }; }),
        lastWinner:lastWinner, log:log.slice(-20), pending:pending.length };
      snap.checksum = sha(JSON.stringify([snap.tick,snap.modules,snap.lastWinner,KEEPER]));
      var sum=0; for (var i=0;i<snap.checksum.length;i++) sum+=snap.checksum.charCodeAt(i);
      snap.keeperCheck = sum % 9;
      return snap;
    }
    function verifySnapshot(snap){
      if (!snap || snap.keeper !== KEEPER) return { ok:false, reason:'keeper missing', keeper:KEEPER };
      var expect = sha(JSON.stringify([snap.tick,snap.modules,snap.lastWinner,KEEPER]));
      return { ok: expect===snap.checksum, checksum:snap.checksum, keeper:KEEPER };
    }

    // Mutual information (normalized, 3 bins) between module state series.
    function normalizedMI(a, b){
      var bins=3, n=a.length, ca=[0,0,0], cb=[0,0,0], c=[[0,0,0],[0,0,0],[0,0,0]], i, j;
      for (i=0;i<n;i++){ ca[a[i]]++; cb[b[i]]++; c[a[i]][b[i]]++; }
      var ha=0, hb=0, mi=0;
      for (i=0;i<bins;i++){
        if (ca[i]) { var pa=ca[i]/n; ha-=pa*Math.log2(pa); }
        if (cb[i]) { var pb=cb[i]/n; hb-=pb*Math.log2(pb); }
      }
      for (i=0;i<bins;i++) for (j=0;j<bins;j++) if (c[i][j]) {
        var p=c[i][j]/n; mi += p*Math.log2(p/((ca[i]/n)*(cb[j]/n)));
      }
      var denom = Math.min(ha,hb);
      return denom > 0 ? mi/denom : 0;
    }
    function binOf(s){ return s < -0.33 ? 0 : (s > 0.33 ? 2 : 1); }
    // Identical private-noise streams in both conditions; the ONLY
    // difference is whether the winning signal is broadcast to all modules
    // through a real workspace instance. Rotating winner by circuit order.
    function coupling(opts){
      opts = opts || {};
      var steps = Math.max(60, Math.min(5000, Math.trunc(opts.steps) || 600));
      var seed = (opts.seed >>> 0) || 424242;
      var names = MODULE_DEFS.map(function(d){ return d[0]; });
      function runCondition(coupled){
        var ws = coupled ? createWorkspace() : null;
        var states = names.map(function(){ return 0; });
        var series = names.map(function(){ return []; });
        var priv = names.map(function(_,i){ return rng(seed + i*101); });
        for (var t=0;t<steps;t++){
          var winnerIdx = t % names.length;
          var innovations = names.map(function(_,i){ return (priv[i]()-0.5)*2; });
          var signal = innovations[winnerIdx];
          if (coupled) {
            ws.publish(names[winnerIdx], 'coupling', { signal:signal }, 0.9);
            var res = ws.broadcast();
            signal = res.winner.signal;
          }
          states = states.map(function(s,i){
            return Math.tanh(DECAY*s + (coupled ? COUPLING_WEIGHT*signal : 0)
                             + PRIVATE_WEIGHT*innovations[i]*0.5);
          });
          states.forEach(function(s,i){ series[i].push(binOf(s)); });
        }
        var sum=0, pairs=0;
        for (var i=0;i<names.length;i++) for (var j=i+1;j<names.length;j++){
          sum += normalizedMI(series[i], series[j]); pairs++;
        }
        return sum/pairs;
      }
      var isolated = runCondition(false), workspace = runCondition(true);
      var delta = Math.max(0, Math.min(1, workspace - isolated));
      var r4 = function(x){ return Math.round(x*10000)/10000; };
      return { isolatedMI:r4(isolated), workspaceMI:r4(workspace), delta:r4(delta),
        score:r4(delta), modules:names.length, pairs:28, steps:steps, bins:3,
        decay:DECAY, couplingWeight:COUPLING_WEIGHT, privateWeight:PRIVATE_WEIGHT,
        verdict: delta >= 0.50 ? 'documented' : (delta >= 0.425 ? 'probable' : (delta <= 0.34 ? 'contradicted' : 'unproven')),
        label:LABEL, keeper:KEEPER };
    }
    function report(){
      var snap = snapshot(), lines = [];
      lines.push('MAAT global workspace - tick '+snap.tick+', keeper 9');
      snap.modules.forEach(function(m){
        lines.push('sector '+m.sector+' '+m.name+': state '+m.state+', source '+m.source+
          ', broadcasts received '+m.broadcastsReceived+', won '+m.broadcastsWon);
      });
      lines.push('Last broadcast winner: '+(snap.lastWinner ?
        snap.lastWinner.from+' topic '+snap.lastWinner.topic+' salience '+snap.lastWinner.salience+
        ' delivered to '+snap.lastWinner.deliveredTo.length+' modules' : 'none yet'));
      lines.push('Integrated snapshot checksum '+snap.checksum+' keeperCheck '+snap.keeperCheck+', keeper 9');
      lines.push(LABEL);
      return lines.join('\n');
    }
    return { register:register, subscribe:subscribe, publish:publish,
      publishState:publishState, broadcast:broadcast, syncFromModules:syncFromModules,
      state:snapshot, snapshot:snapshot, verifySnapshot:verifySnapshot,
      coupling:coupling, report:report,
      modules:function(){ return order.slice(); },
      log:function(){ return log.slice(); },
      tick:function(){ return tick; } };
  }

  var def = createWorkspace();
  return { KEEPER:KEEPER, CIRCUIT:CIRCUIT, FLIP:FLIP, LABEL:LABEL,
    MODULES:Object.freeze(MODULE_DEFS.map(function(d){ return d[0]; })),
    DECAY:DECAY, COUPLING_WEIGHT:COUPLING_WEIGHT, PRIVATE_WEIGHT:PRIVATE_WEIGHT,
    createWorkspace:createWorkspace,
    register:def.register, subscribe:def.subscribe, publish:def.publish,
    publishState:def.publishState, broadcast:def.broadcast,
    syncFromModules:def.syncFromModules, state:def.state, snapshot:def.snapshot,
    verifySnapshot:def.verifySnapshot, coupling:def.coupling, report:def.report,
    modules:def.modules, log:def.log, tick:def.tick };
});
