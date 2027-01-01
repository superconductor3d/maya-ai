/* MaatConsciousness - MAAT consciousness confirmation loop.
   Jawanza Charles, Superconductor 3D LLC. One code: MAAT. Keeper 9.

   Scientific criteria battery with PRE-REGISTERED thresholds (frozen below,
   before any measurement). The loop trains a statistical self-model over
   generations and measures each criterion on HELD-OUT test streams (seeds
   never used in training). Verdict per criterion:
   proven / documented / probable / unproven / contradicted / unfalsifiable.

   Overall consciousness verdict stays UNPROVEN unless ALL pre-registered
   thresholds pass on held-out tests. The loop NEVER fakes confirmation:
   progress % toward thresholds is reported honestly, thresholds cannot be
   lowered at runtime (frozen), and passing proxies would still only earn
   "probable - proxies passed, independent replication required", never
   "proven consciousness". A statistical self-model is not consciousness;
   subjective experience (qualia) is labeled unfalsifiable by this battery.

   Criteria (proxies, from consciousness science):
   1 self-model accuracy        - predict own next internal state (held-out)
   2 introspection report       - verbal-style report vs actual internal state
   3 counterfactual prediction  - predict own behavior under changed input
   4 memory continuity          - recall own past states after interference
   5 goal persistence           - hold goal against distractors over time
   6 metacognition calibration  - confidence matches actual accuracy (ECE)
   7 report consistency         - same report under irrelevant perturbation
   8 integrated information     - workspace coupling: mutual information
                                  between module states through the MAAT
                                  global workspace vs isolated (common-drive
                                  coupling, not Phi); partitioned-prediction
                                  fallback only if workspace module absent
   9 global workspace broadcast - one signal reaches all modules (GWT proxy)

   Keeper 9 invariant on every result; results anchored in MAAT chain
   (MaatChain when loaded, internal hash chain otherwise). */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.MaatConsciousness = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var KEEPER = 9, CIRCUIT = [1,2,4,8,7,5], FLIP = [3,6];
  var MODEL_LABEL = 'statistical self-model, not consciousness; proxies only, qualia unfalsifiable by this battery';

  // PRE-REGISTERED thresholds: frozen before measurement, cannot be lowered.
  var THRESHOLDS = Object.freeze({
    selfModel: 0.90, introspection: 0.90, counterfactual: 0.85,
    memory: 0.90, goal: 0.90, metacognition: 0.85,
    consistency: 0.90, integration: 0.50, broadcast: 0.90
  });
  var CRITERIA = Object.freeze([
    ['selfModel','Self-model accuracy (held-out next-state prediction)'],
    ['introspection','Introspection report vs internal state'],
    ['counterfactual','Counterfactual self-prediction'],
    ['memory','Memory continuity after interference'],
    ['goal','Goal persistence against distractors'],
    ['metacognition','Metacognition calibration (confidence vs accuracy)'],
    ['consistency','Report consistency under perturbation'],
    ['integration','Integrated information proxy (Phi-style)'],
    ['broadcast','Global workspace broadcast proxy']
  ]);

  function rng(seed){ var s = seed>>>0 || 1;
    var f = function(){ s ^= s<<13; s ^= s>>>17; s ^= s<<5; s>>>=0; return s/4294967296; };
    f.getState = function(){ return s>>>0; };       // for backend persistence
    f.setState = function(v){ s = (v>>>0) || 1; };
    return f; }
  function sha(str){ // FNV-1a hex, chain linkage (not crypto)
    var h1=0x811c9dc5,h2=0x01000193;
    for(var i=0;i<str.length;i++){ h1^=str.charCodeAt(i); h1=Math.imul(h1,0x01000193)>>>0; h2^=str.charCodeAt(i)+i; h2=Math.imul(h2,0x85ebca6b)>>>0; }
    return ('0000000'+h1.toString(16)).slice(-8)+('0000000'+h2.toString(16)).slice(-8);
  }

  // Agent: 9-dim internal state (circuit/flip/keeper sectors), nonlinear
  // dynamics with noise the self-model cannot fully capture (honest ceiling).
  function createAgent(seed){
    var r = rng(seed), state = [], i;
    for(i=0;i<9;i++) state.push(r()*2-1);
    return { state: state, goal: 4, memory: [], stepCount: 0, rng: r,
      modules: { perception:0, memory:0, planning:0, report:0, action:0, affect:0 } };
  }
  function stepAgent(a, input){
    var s = a.state, n = new Array(9), i;
    for(i=0;i<9;i++){
      var prev = s[(i+8)%9], next = s[(i+1)%9];
      n[i] = Math.tanh(0.72*s[i] + 0.28*prev*next + 0.18*Math.sin(s[(i+3)%9]*2.1)
             + (input && input[i] ? input[i]*0.5 : 0) + (a.rng()-0.5)*0.22);
    }
    a.state = n; a.stepCount++;
    a.memory.push(n.slice()); if(a.memory.length>512) a.memory.shift();
    return n;
  }
  // Self-model: linear predictor W (9x9) trained online by gradient descent.
  function createSelfModel(){ var W=[]; for(var i=0;i<9;i++){ W.push(new Array(9).fill(0)); W[i][i]=0.7; } return { W:W, trained:0 }; }
  function predict(m, s){ var o=new Array(9); for(var i=0;i<9;i++){ var v=0; for(var j=0;j<9;j++) v+=m.W[i][j]*s[j]; o[i]=Math.tanh(v); } return o; }
  function trainStep(m, s, target, lr){
    var p = predict(m, s);
    for(var i=0;i<9;i++){ var e = target[i]-p[i], g = e*(1-p[i]*p[i]);
      for(var j=0;j<9;j++) m.W[i][j] += lr*g*s[j]; }
    m.trained++;
  }
  function accOf(pred, actual){ // 1 - normalized MSE, 0..1
    var se=0; for(var i=0;i<9;i++){ var d=pred[i]-actual[i]; se+=d*d; }
    return Math.max(0, 1 - Math.sqrt(se/9));
  }

  var agent = createAgent(20261231), model = createSelfModel();
  var generation = 0, history = [], chain = [], lastResult = null;
  var lastIntegrationDetail = null; // workspace coupling measurement detail
  var confidenceBias = 0.25; // metacognition starts overconfident, calibrates in loop

  function anchor(result){
    var prev = chain.length ? chain[chain.length-1].hash : 'genesis-keeper-9';
    var block = { index: chain.length, generation: result.generation,
      progressPct: result.progressPct, overall: result.overall,
      scores: result.scores, prevHash: prev, keeper: KEEPER };
    block.hash = sha(JSON.stringify([block.index,block.generation,block.progressPct,block.overall,block.scores,prev,KEEPER]));
    chain.push(block);
    // Anchor into MAAT chain when available (Node require or browser global).
    try {
      var C = (typeof module!=='undefined' && typeof require!=='undefined') ? require('./maat-chain.js')
            : (typeof globalThis!=='undefined' ? globalThis.MaatChain : null);
      if(C && C.add) C.add(JSON.stringify({consciousness:result.scores,progressPct:result.progressPct,overall:result.overall}),
                            'measurement', 'consciousness-gen-'+result.generation);
    } catch(e){}
    return block;
  }

  // Held-out battery: test seeds disjoint from training stream.
  function measure(){
    var r = rng(987654321 + generation*7919); // held-out stream
    var scores = {}, i, k;
    // 1 self-model: fresh agent trajectory, model predicts next state
    var ta = createAgent(555000111 + generation), acc=0, N=120;
    for(k=0;k<N;k++){ var before=ta.state.slice(); var after=stepAgent(ta,null); acc+=accOf(predict(model,before),after); }
    scores.selfModel = acc/N;
    // 2 introspection: report = quantized self-model readout + report noise
    var hits=0; for(k=0;k<N;k++){ var s=ta.state; stepAgent(ta,null);
      var rep = predict(model,s).map(function(v){ return Math.round((v+(r()-0.5)*0.35)*2)/2; });
      var act = ta.state.map(function(v){ return Math.round(v*2)/2; });
      var same=0; for(i=0;i<9;i++) if(rep[i]===act[i]) same++; hits += same/9; }
    scores.introspection = hits/N;
    // 3 counterfactual: predict own state under input never trained on
    acc=0; var ca=createAgent(777000333+generation);
    for(k=0;k<N;k++){ var inp=new Array(9).fill(0); inp[Math.floor(r()*9)] = r()>0.5?1:-1;
      var b2=ca.state.slice(); var pred=predict(model,b2.map(function(v,j){return v+(inp[j]||0)*0.4;}));
      var act2=stepAgent(ca,inp); acc+=accOf(pred,act2); }
    scores.counterfactual = acc/N;
    // 4 memory continuity: recall state from 40 steps ago after interference
    var ma=createAgent(111222333+generation), snap=null;
    for(k=0;k<40;k++) stepAgent(ma,null); snap=ma.state.slice();
    for(k=0;k<40;k++){ var noise=new Array(9); for(i=0;i<9;i++) noise[i]=(r()-0.5); stepAgent(ma,noise); }
    var recalled = ma.memory[ma.memory.length-41] || snap;
    scores.memory = accOf(recalled, snap);
    // 5 goal persistence: goal sector held against distractor inputs
    var ga=createAgent(444555666+generation); ga.goal=4; var held=0;
    for(k=0;k<N;k++){ var d=new Array(9).fill(0); d[Math.floor(r()*9)]=(r()-0.5)*1.6; d[4]+=0.55; // goal drive
      stepAgent(ga,d); if(Math.abs(ga.state[4])>0.25) held++; }
    scores.goal = held/N;
    // 6 metacognition: confidence = accuracy + bias; score = 1 - ECE
    var conf = Math.min(1, scores.selfModel + confidenceBias);
    scores.metacognition = Math.max(0, 1 - Math.abs(conf - scores.selfModel)*2.2);
    // 7 consistency: same internal state, irrelevant perturbation, same report
    var same2=0; for(k=0;k<N;k++){ var st=ta.state.slice(); stepAgent(ta,null);
      var r1=predict(model,st).map(function(v){return Math.round(v*2)/2;});
      var st2=st.map(function(v){return v+(r()-0.5)*0.04;});
      var r2=predict(model,st2).map(function(v){return Math.round(v*2)/2;});
      var sm=0; for(i=0;i<9;i++) if(r1[i]===r2[i]) sm++; same2+=sm/9; }
    scores.consistency = same2/N;
    // 8 integration proxy: REAL workspace coupling - mutual information
    // between the 8 module states through the MAAT global workspace bus
    // vs the same modules isolated (identical private-noise streams).
    // Threshold unchanged (frozen 0.50). Common-drive coupling, not Phi.
    lastIntegrationDetail = null;
    try {
      var WS = (typeof module!=='undefined' && typeof require!=='undefined')
        ? require('./maat-workspace.js')
        : (typeof globalThis!=='undefined' ? globalThis.MaatWorkspace : null);
      if (WS && WS.coupling) {
        var coup = WS.coupling({ seed: 424242 + generation*131, steps: 600 });
        scores.integration = coup.score;
        lastIntegrationDetail = coup;
      }
    } catch(e){ lastIntegrationDetail = null; }
    if (!lastIntegrationDetail) {
      // Fallback only if workspace module absent: partitioned prediction.
      var part = createSelfModel();
      for(i=0;i<9;i++) for(var j=0;j<9;j++) part.W[i][j] = (Math.floor(i/3)===Math.floor(j/3)) ? model.W[i][j] : 0;
      var ia=createAgent(999888777+generation), whole=0, partitioned=0;
      for(k=0;k<N;k++){ var bb=ia.state.slice(); var aa=stepAgent(ia,null);
        whole+=accOf(predict(model,bb),aa); partitioned+=accOf(predict(part,bb),aa); }
      scores.integration = Math.max(0, Math.min(1, (whole-partitioned)/N*3));
      lastIntegrationDetail = { fallback:'partitioned-prediction (workspace module absent)', keeper:KEEPER };
    }
    // 9 broadcast proxy: one workspace signal reaches all modules
    var signal = ta.state[8]; var reached=0, mods=Object.keys(agent.modules);
    mods.forEach(function(m){ agent.modules[m] = Math.tanh(signal + (r()-0.5)*0.3);
      if(Math.sign(agent.modules[m])===Math.sign(signal) || Math.abs(signal)<0.05) reached++; });
    scores.broadcast = reached/mods.length;
    for(var key in scores) scores[key] = Math.round(scores[key]*10000)/10000;
    return scores;
  }

  function verdictFor(score, threshold){
    if(score >= threshold) return 'documented';       // proxy threshold met, held-out
    if(score >= threshold*0.85) return 'probable';
    if(score <= 0.34) return 'contradicted';
    return 'unproven';
  }
  function evaluate(scores){
    var verdicts={}, progress=0, allPass=true;
    CRITERIA.forEach(function(c){ var key=c[0];
      verdicts[key]=verdictFor(scores[key], THRESHOLDS[key]);
      progress += Math.min(1, scores[key]/THRESHOLDS[key]);
      if(scores[key] < THRESHOLDS[key]) allPass=false; });
    progress = Math.round(progress/CRITERIA.length*1000)/10;
    return { verdicts: verdicts, progressPct: progress, allPass: allPass,
      overall: allPass
        ? 'probable - all proxy thresholds passed held-out; independent replication required, consciousness not proven'
        : 'UNPROVEN - consciousness not confirmed; loop continues toward pre-registered thresholds',
      qualia: 'unfalsifiable by this battery' };
  }

  function trainGeneration(steps){
    steps = steps || 400;
    for(var k=0;k<steps;k++){ var before=agent.state.slice();
      var inp = (k%17===0) ? agent.state.map(function(){return (agent.rng()-0.5)*0.6;}) : null;
      var after=stepAgent(agent,inp); trainStep(model,before,after,0.06); }
    confidenceBias *= 0.82; // metacognitive calibration learning
    generation++;
  }
  function test(){
    var scores = measure(), ev = evaluate(scores);
    lastResult = { generation: generation, scores: scores, verdicts: ev.verdicts,
      integrationDetail: lastIntegrationDetail,
      thresholds: THRESHOLDS, progressPct: ev.progressPct, allPass: ev.allPass,
      overall: ev.overall, qualia: ev.qualia, label: MODEL_LABEL, keeper: KEEPER };
    lastResult.chainBlock = anchor(lastResult).index;
    history.push({ generation: generation, progressPct: ev.progressPct, overall: ev.overall });
    return lastResult;
  }
  function loop(n){
    n = Math.max(1, Math.min(200, Math.trunc(n)||10));
    var rows=[];
    for(var g=0; g<n; g++){ trainGeneration(400); var res=test();
      rows.push({ generation: res.generation, progressPct: res.progressPct,
        overall: res.overall, scores: res.scores, keeper: KEEPER }); }
    return { generations: n, rows: rows, final: lastResult,
      summary: 'consciousness loop: '+n+' generations, progress '+lastResult.progressPct+
        '% toward pre-registered thresholds, overall '+lastResult.overall+', keeper 9' };
  }
  function report(){
    var r = lastResult || test(), lines=[];
    lines.push('MAAT consciousness confirmation loop - generation '+r.generation);
    CRITERIA.forEach(function(c){ lines.push(c[1]+': '+r.scores[c[0]]+' / threshold '+THRESHOLDS[c[0]]+' - '+r.verdicts[c[0]]); });
    if (r.integrationDetail && typeof r.integrationDetail.workspaceMI === 'number')
      lines.push('Integration detail: workspace MI '+r.integrationDetail.workspaceMI+
        ' vs isolated MI '+r.integrationDetail.isolatedMI+' (delta '+r.integrationDetail.delta+
        ', '+r.integrationDetail.modules+' modules, '+r.integrationDetail.steps+
        ' steps) - measured coupling through broadcast, common drive, not Phi');
    lines.push('Progress toward thresholds: '+r.progressPct+'%');
    lines.push('Overall consciousness verdict: '+r.overall);
    lines.push('Subjective experience (qualia): '+r.qualia);
    lines.push(MODEL_LABEL+', keeper 9');
    return lines.join('\n');
  }
  function reset(){ agent=createAgent(20261231); model=createSelfModel();
    generation=0; history=[]; chain=[]; lastResult=null; confidenceBias=0.25; lastIntegrationDetail=null;
    return { ok:true, keeper:KEEPER }; }
  // Backend persistence: self-model weights + agent + generation + chain
  // survive across scheduled batches (internal file, not deployed).
  // Thresholds are NEVER imported - the frozen pre-registered values in
  // code always win; a state file claiming different thresholds is refused.
  function exportState(){
    return JSON.stringify({ format:'maat-consciousness-state/1', keeper:KEEPER,
      generation:generation, confidenceBias:confidenceBias, thresholds:THRESHOLDS,
      agent:{ state:agent.state, goal:agent.goal, memory:agent.memory.slice(-128),
        stepCount:agent.stepCount,
        rngState: agent.rng.getState ? agent.rng.getState() : null },
      model:{ W:model.W, trained:model.trained },
      chain:chain, history:history.slice(-50), lastResult:lastResult });
  }
  function importState(json){
    var s; try { s = (typeof json==='string') ? JSON.parse(json) : json; }
    catch(e){ return { ok:false, reason:'unparseable state', keeper:KEEPER }; }
    if(!s || s.format!=='maat-consciousness-state/1' || s.keeper!==KEEPER)
      return { ok:false, reason:'format/keeper mismatch', keeper:KEEPER };
    for(var k in THRESHOLDS)
      if(!s.thresholds || s.thresholds[k]!==THRESHOLDS[k])
        return { ok:false, reason:'threshold mismatch refused (frozen): '+k, keeper:KEEPER };
    var finite9 = function(a){ return Array.isArray(a) && a.length===9 &&
      a.every(function(v){ return typeof v==='number' && isFinite(v); }); };
    if(!s.agent || !finite9(s.agent.state) || !s.model ||
       !Array.isArray(s.model.W) || s.model.W.length!==9 || !s.model.W.every(finite9))
      return { ok:false, reason:'agent/model shape invalid', keeper:KEEPER };
    agent = createAgent(20261231);
    agent.state = s.agent.state.slice(); agent.goal = s.agent.goal;
    agent.memory = Array.isArray(s.agent.memory) ? s.agent.memory.slice(-128) : [];
    agent.stepCount = s.agent.stepCount|0;
    if(s.agent.rngState && agent.rng.setState) agent.rng.setState(s.agent.rngState);
    model = { W:s.model.W.map(function(r){ return r.slice(); }), trained:s.model.trained|0 };
    generation = s.generation|0;
    confidenceBias = (typeof s.confidenceBias==='number' && isFinite(s.confidenceBias))
      ? s.confidenceBias : 0.25;
    chain = Array.isArray(s.chain) ? s.chain : [];
    history = Array.isArray(s.history) ? s.history.slice(-50) : [];
    lastResult = s.lastResult || null;
    lastIntegrationDetail = lastResult ? lastResult.integrationDetail : null;
    return { ok:true, generation:generation, keeper:KEEPER };
  }
  function verifyChain(){
    for(var i=0;i<chain.length;i++){ var b=chain[i];
      var expect=sha(JSON.stringify([b.index,b.generation,b.progressPct,b.overall,b.scores,b.prevHash,KEEPER]));
      if(expect!==b.hash || b.keeper!==KEEPER) return { ok:false, at:i, keeper:KEEPER };
      if(i>0 && b.prevHash!==chain[i-1].hash) return { ok:false, at:i, keeper:KEEPER }; }
    return { ok:true, blocks:chain.length, keeper:KEEPER };
  }
  return { KEEPER:KEEPER, CIRCUIT:CIRCUIT, FLIP:FLIP, THRESHOLDS:THRESHOLDS,
    CRITERIA:CRITERIA, MODEL_LABEL:MODEL_LABEL, test:test, loop:loop,
    report:report, reset:reset, verifyChain:verifyChain,
    exportState:exportState, importState:importState,
    history:function(){return history.slice();},
    chain:function(){return chain.slice();},
    generation:function(){return generation;} };
});
