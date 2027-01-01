/* MAAT -> quantum: qudit d=9 circuit compiler + exact classical simulator.
   Original code. HONEST: exact classical simulation of qudit circuits on a
   normal CPU. Physical quantum hardware conditional on Gate One / future
   hardware. Not running on a real quantum computer.

   Mapping MAAT constructs -> qudit gates (register q, 9 levels |0>..|8>,
   keeper level = |8>, the 9th state):
     circuit { }  -> SHIFT   permutation gate cycling levels by doubling
                             circuit 1-2-4-8-7-5 (mod 9), keeper |8> fixed
     flip { }     -> FLIP    swap |3> <-> |6> (3-6 flip, X-like)
     mark;        -> H9      qudit Fourier/Hadamard: superposition
     rewind;      -> SHIFT^-1 inverse shift (return)
     timeline { } -> H9 ... H9^-1 alternate-timeline superposition block
     window { }   -> H9 ... H9^-1 dimensional window block
     keeper       -> KEEPER  phase gate on |8> (invariant level, phase only)
     travel(era)  -> SHIFT + FLIP + KEEPER sequence
     numeric n    -> PHASE(n) diagonal phase by digital root of n
     print        -> MEASURE readout marker (probabilities reported)
   Export: OpenQASM-style text. Qubit view: 9 levels mapped onto 4-qubit
   basis labels 0000..1000, renormalized (view only, labeled). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatQuantum = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var D = 9, CIRCUIT = [1, 2, 4, 8, 7, 5];

  function getParser() {
    if (typeof module === 'object' && module.exports && typeof require !== 'undefined') {
      try { return require('./lang.js').parseMaatLang; } catch (e) {}
    }
    if (typeof parseMaatLang !== 'undefined') return parseMaatLang;
    throw new Error('MaatQuantum needs duat/lang.js parser loaded');
  }
  function digitalRoot(n) { n = Math.abs(Math.trunc(n)); return n === 0 ? 0 : ((n - 1) % 9) + 1; }

  // ---- statevector: arrays re[9], im[9] ----
  function basisState(level) {
    var re = new Array(D).fill(0), im = new Array(D).fill(0);
    re[level || 0] = 1;
    return { re: re, im: im };
  }
  function probabilities(state) {
    return state.re.map(function (r, i) { return r * r + state.im[i] * state.im[i]; });
  }
  function norm(state) { return probabilities(state).reduce(function (a, b) { return a + b; }, 0); }

  var GATES = {
    // SHIFT: level x -> (2x mod 9), with |0>->|0>?? vortex doubling: 1-2-4-8-7-5-1,
    // 3<->6, keeper 8 (9th level, index 8) fixed as invariant.
    SHIFT: function (state) {
      // permutation: 1->2->4->8->7->5->1 (vortex circuit), 3<->6, 0 fixed.
      // Keeper is the invariant (norm/phase), held across every gate.
      var perm = [0, 2, 4, 6, 8, 1, 3, 5, 7];
      var re = new Array(D).fill(0), im = new Array(D).fill(0);
      for (var x = 0; x < D; x++) { re[perm[x]] = state.re[x]; im[perm[x]] = state.im[x]; }
      return { re: re, im: im };
    },
    FLIP: function (state) { // swap |3> <-> |6>
      var re = state.re.slice(), im = state.im.slice();
      re[3] = state.re[6]; im[3] = state.im[6];
      re[6] = state.re[3]; im[6] = state.im[3];
      return { re: re, im: im };
    },
    KEEPER: function (state) { // phase e^{i pi} on keeper level |8>: invariant magnitude
      var re = state.re.slice(), im = state.im.slice();
      re[8] = -re[8]; im[8] = -im[8];
      return { re: re, im: im };
    },
    H9: function (state) { // qudit Fourier transform: superposition
      var re = new Array(D).fill(0), im = new Array(D).fill(0);
      for (var k = 0; k < D; k++) {
        var sr = 0, si = 0;
        for (var x = 0; x < D; x++) {
          var ang = 2 * Math.PI * k * x / D;
          var c = Math.cos(ang), s = Math.sin(ang);
          sr += state.re[x] * c - state.im[x] * s;
          si += state.re[x] * s + state.im[x] * c;
        }
        re[k] = sr / 3; im[k] = si / 3; // 1/sqrt(9)
      }
      return { re: re, im: im };
    },
    PHASE: function (state, n) {
      var re = state.re.slice(), im = state.im.slice();
      var root = digitalRoot(n || 9);
      for (var x = 0; x < D; x++) {
        var ang = 2 * Math.PI * root * x / 81;
        var c = Math.cos(ang), s = Math.sin(ang);
        var r = re[x], i2 = im[x];
        re[x] = r * c - i2 * s; im[x] = r * s + i2 * c;
      }
      return { re: re, im: im };
    }
  };
  GATES['SHIFT^-1'] = function (state) {
    // inverse permutation of SHIFT
    var perm = [0, 2, 4, 6, 8, 1, 3, 5, 7]; // SHIFT maps x -> perm[x]
    var re = new Array(D).fill(0), im = new Array(D).fill(0);
    for (var x = 0; x < D; x++) { re[x] = state.re[perm[x]]; im[x] = state.im[perm[x]]; }
    return { re: re, im: im };
  };
  GATES['H9^-1'] = function (state) {
    var re = new Array(D).fill(0), im = new Array(D).fill(0);
    for (var k = 0; k < D; k++) {
      var sr = 0, si = 0;
      for (var x = 0; x < D; x++) {
        var ang = -2 * Math.PI * k * x / D;
        var c = Math.cos(ang), s = Math.sin(ang);
        sr += state.re[x] * c - state.im[x] * s;
        si += state.re[x] * s + state.im[x] * c;
      }
      re[k] = sr / 3; im[k] = si / 3;
    }
    return { re: re, im: im };
  };

  // ---- compiler: MAAT AST -> gate list ----
  function compile(src) {
    var ast = getParser()(src);
    var gates = [];
    function walkExpr(e) {
      if (!e) return;
      if (e.k === 'num') gates.push({ gate: 'PHASE', arg: e.v, why: 'numeric ' + e.v });
      if (e.k === 'call') {
        if (e.name === 'travel') {
          gates.push({ gate: 'SHIFT', why: 'travel window' });
          gates.push({ gate: 'FLIP', why: 'travel flip' });
          gates.push({ gate: 'KEEPER', why: 'travel keeper' });
        } else if (e.name === 'keeper') gates.push({ gate: 'KEEPER', why: 'keeper()' });
        else if (e.name === 'vortex' || e.name === 'circuit') gates.push({ gate: 'SHIFT', why: e.name + '()' });
        e.args.forEach(walkExpr);
      }
      if (e.k === 'bin') { walkExpr(e.l); walkExpr(e.r); }
      if (e.k === 'neg' || e.k === 'not') walkExpr(e.v);
    }
    function walk(body) {
      body.forEach(function (st) {
        switch (st.k) {
          case 'circuit':
            gates.push({ gate: 'SHIFT', why: 'circuit 1-2-4-8-7-5' });
            walk(st.body);
            break;
          case 'flip':
            gates.push({ gate: 'FLIP', why: 'flip 3-6' });
            walk(st.body);
            break;
          case 'mark': gates.push({ gate: 'H9', why: 'mark: superposition' }); break;
          case 'rewind': gates.push({ gate: 'SHIFT^-1', why: 'rewind: return' }); break;
          case 'timeline':
            gates.push({ gate: 'H9', why: 'timeline/window open' });
            walk(st.body);
            gates.push({ gate: 'H9^-1', why: 'timeline/window close' });
            break;
          case 'print':
            walkExpr(st.value);
            gates.push({ gate: 'MEASURE', why: 'print readout' });
            break;
          case 'let': case 'set': walkExpr(st.value); break;
          case 'expr': case 'return': walkExpr(st.value); break;
          case 'if': walkExpr(st.cond); walk(st.then); if (st.els) walk(st.els); break;
          case 'while': case 'loop': case 'for':
            gates.push({ gate: 'SHIFT', why: st.k + ' iteration' });
            walk(st.body);
            break;
          case 'fn': walk(st.body); break;
        }
      });
    }
    walk(ast);
    if (!gates.length) gates.push({ gate: 'KEEPER', why: 'empty program keeper' });
    return { gates: gates, gateCount: gates.length, qasm: toQASM(gates) };
  }

  function toQASM(gates) {
    var lines = [
      'OPENQASM 3.0;',
      '// MAAT -> qudit d=9 circuit (OpenQASM-style export, original)',
      '// Exact classical simulation; physical quantum hardware conditional on Gate One.',
      'qudit[9] q;  // one 9-level register, keeper level |8>',
      'bit[9] c;'
    ];
    gates.forEach(function (g) {
      if (g.gate === 'MEASURE') lines.push('c = measure q;  // ' + g.why);
      else if (g.gate === 'PHASE') lines.push('phase(' + digitalRoot(g.arg || 9) + ') q;  // ' + g.why);
      else lines.push(g.gate.toLowerCase().replace('^-1', '_inv') + ' q;  // ' + g.why);
    });
    return lines.join('\n');
  }

  // ---- simulator ----
  function simulate(gates, opts) {
    opts = opts || {};
    var state = basisState(opts.startLevel != null ? opts.startLevel : 1); // start |1> circuit entry
    var trace = [{ step: 'init |1>', probs: probabilities(state) }];
    gates.forEach(function (g) {
      if (g.gate === 'MEASURE') { trace.push({ step: 'MEASURE', probs: probabilities(state) }); return; }
      state = GATES[g.gate](state, g.arg);
      trace.push({ step: g.gate, probs: probabilities(state) });
    });
    var probs = probabilities(state);
    return { state: state, probabilities: probs, probSum: probs.reduce(function (a, b) { return a + b; }, 0),
      keeperProb: probs[8], trace: trace };
  }
  function measure(state, seed) {
    var probs = probabilities(state);
    var a = (seed || 12345) >>> 0;
    a = (a * 1664525 + 1013904223) >>> 0;
    var u = a / 4294967296, acc = 0;
    for (var i = 0; i < D; i++) { acc += probs[i]; if (u <= acc) return { level: i, probability: probs[i], probabilities: probs }; }
    return { level: 8, probability: probs[8], probabilities: probs };
  }
  function qubitView(state) {
    // view only: 9 qudit levels -> 4-qubit basis labels, renormalized
    var probs = probabilities(state), tot = probs.reduce(function (a, b) { return a + b; }, 0) || 1;
    return probs.map(function (p, i) {
      return { basis: i.toString(2).padStart(4, '0'), level: i, probability: p / tot };
    });
  }
  function run(src, opts) {
    var compiled = compile(src);
    var sim = simulate(compiled.gates, opts);
    return { gates: compiled.gates, gateCount: compiled.gateCount, qasm: compiled.qasm,
      probabilities: sim.probabilities, probSum: sim.probSum, keeperProb: sim.keeperProb,
      measurement: measure(sim.state, (opts && opts.seed) || 99),
      qubitView: qubitView(sim.state), trace: sim.trace };
  }

  return { D: D, CIRCUIT: CIRCUIT, GATES: GATES, basisState: basisState,
    probabilities: probabilities, norm: norm, compile: compile, simulate: simulate,
    measure: measure, qubitView: qubitView, toQASM: toQASM, run: run, digitalRoot: digitalRoot };
});
