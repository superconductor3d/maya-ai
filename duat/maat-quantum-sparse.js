/* MAAT sparse quantum simulator — weakness A fix: quantum scaling.
   Original code. UMD: Node module.exports / browser global MaatQuantumSparse.

   maat-quantum.js is a dense simulator for ONE qudit (d=9, 9 amplitudes).
   This module generalizes to a register of sites (qubits d=2 or qudits
   d=9, or any d>=2) and stores only NONZERO amplitudes in a Map keyed by
   basis index (BigInt, mixed radix; site 0 = least significant digit).

   HONEST SCALING — read before quoting numbers:
   - Sparse wins only while the state stays sparse: permutation, phase and
     diagonal gates never grow the amplitude count; entangling gates like
     CNOT do not grow it either; a GHZ state on any number of qubits has
     exactly 2 amplitudes. Those circuits scale to 50+ qubits here.
   - Superposition gates multiply amplitudes: H on k qubits -> up to 2^k
     amplitudes, H9 on k qudits -> up to 9^k. A generic entangled state is
     dense and NO classical simulator escapes dim^sites amplitudes. That
     wall is physics (statevector size), not an implementation choice.
   - Caps are enforced, not hidden: applying a gate whose worst-case
     amplitude count exceeds maxAmplitudes (default 2^20) is refused
     BEFORE allocation (opts.onCap:'warn' downgrades to a recorded
     warning). toDense() refuses above maxDenseStates (default 2^22).
   - Exact classical simulation on a normal CPU. Not a quantum computer;
     physical quantum hardware conditional on Gate One / future hardware.

   Gate semantics for d=9 match maat-quantum.js exactly (SHIFT perm,
   FLIP 3<->6, KEEPER phase on |8>, H9 Fourier, PHASE by digital root),
   verified by equivalence tests against the dense module. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatQuantumSparse = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var D_QUDIT = 9;
  var SHIFT_PERM = [0, 2, 4, 6, 8, 1, 3, 5, 7]; // x -> perm[x], as dense
  var DEFAULT_MAX_AMPLITUDES = 1 << 20;   // 1,048,576 sparse amplitudes
  var DEFAULT_MAX_DENSE_STATES = 1 << 22; // 4,194,304 dense states (64 MiB)
  var DEFAULT_EPS = 1e-15;                // prune |amp|^2 below this
  // Rough per-amplitude sparse cost: BigInt key + [re,im] + Map entry.
  // Labeled an estimate wherever reported; measure RSS for hard numbers.
  var SPARSE_BYTES_PER_AMP_EST = 120;
  var DENSE_BYTES_PER_STATE = 16; // Float64 re + im

  function fail(msg) { throw new Error('MAAT sparse quantum verdict: ' + msg + ' - refused, keeper 9'); }
  function digitalRoot(n) { n = Math.abs(Math.trunc(n)); return n === 0 ? 0 : ((n - 1) % 9) + 1; }

  // ---- register / state ----
  // opts: {sites|qubits|qudits, dim|d, startLevels:[per site], startIndex,
  //        maxAmplitudes, maxDenseStates, eps, onCap:'throw'|'warn'}
  function createRegister(opts) {
    opts = opts || {};
    var dim = opts.dim || opts.d || (opts.qudits != null ? D_QUDIT : 2);
    var sites = opts.sites != null ? opts.sites
      : opts.qubits != null ? opts.qubits
      : opts.qudits != null ? opts.qudits : 1;
    if (!Number.isInteger(dim) || dim < 2) fail('dim must be an integer >= 2, got ' + dim);
    if (!Number.isInteger(sites) || sites < 1) fail('sites must be an integer >= 1, got ' + sites);
    if (sites > 10000) fail('sites ' + sites + ' beyond sane register cap 10000');
    var strides = [];
    var s = 1n, dBig = BigInt(dim);
    for (var i = 0; i < sites; i++) { strides.push(s); s *= dBig; }
    var state = {
      dim: dim, sites: sites, strides: strides, totalStates: s, // BigInt
      amps: new Map(), // BigInt index -> [re, im], nonzero only
      maxAmplitudes: opts.maxAmplitudes || DEFAULT_MAX_AMPLITUDES,
      maxDenseStates: opts.maxDenseStates || DEFAULT_MAX_DENSE_STATES,
      eps: opts.eps != null ? opts.eps : DEFAULT_EPS,
      onCap: opts.onCap || 'throw',
      warnings: [], gatesApplied: 0
    };
    var idx = 0n;
    if (opts.startIndex != null) idx = BigInt(opts.startIndex);
    else if (opts.startLevels) {
      opts.startLevels.forEach(function (lv, site) {
        if (!Number.isInteger(lv) || lv < 0 || lv >= dim) fail('start level ' + lv + ' out of range for d=' + dim);
        idx += BigInt(lv) * strides[site];
      });
    }
    if (idx < 0n || idx >= s) fail('start index out of register range');
    state.amps.set(idx, [1, 0]);
    return state;
  }
  function clone(state) {
    var c = Object.assign({}, state, { amps: new Map(), warnings: state.warnings.slice() });
    state.amps.forEach(function (a, k) { c.amps.set(k, [a[0], a[1]]); });
    return c;
  }
  function amplitudeCount(state) { return state.amps.size; }
  function norm(state) {
    var t = 0;
    state.amps.forEach(function (a) { t += a[0] * a[0] + a[1] * a[1]; });
    return t;
  }
  function prune(state) {
    state.amps.forEach(function (a, k) {
      if (a[0] * a[0] + a[1] * a[1] < state.eps) state.amps.delete(k);
    });
    return state;
  }
  function digitAt(state, index, site) {
    return Number((index / state.strides[site]) % BigInt(state.dim));
  }
  function ketLabel(state, index) {
    var parts = [];
    for (var site = state.sites - 1; site >= 0; site--) parts.push(digitAt(state, index, site));
    return '|' + parts.join('') + '>';
  }
  function probabilities(state) {
    var rows = [];
    state.amps.forEach(function (a, k) {
      rows.push({ index: k, ket: ketLabel(state, k), re: a[0], im: a[1],
        probability: a[0] * a[0] + a[1] * a[1] });
    });
    rows.sort(function (x, y) { return x.index < y.index ? -1 : x.index > y.index ? 1 : 0; });
    return rows;
  }

  // ---- cap honesty ----
  function capCheck(state, projectedAmps, gateName) {
    if (projectedAmps <= state.maxAmplitudes) return;
    var msg = gateName + ' would grow state to up to ' + projectedAmps +
      ' amplitudes, over cap ' + state.maxAmplitudes + ' (' + state.sites +
      ' sites d=' + state.dim + ', dense size ' + state.totalStates.toString() +
      ' states). Sparse simulation only scales while the state stays sparse; ' +
      'raise maxAmplitudes knowingly or reduce superposition width.';
    if (state.onCap === 'warn') { state.warnings.push('CAP WARNING: ' + msg); return; }
    fail(msg);
  }
  function capWarning(sites, dim, sparseAmps) {
    dim = dim || 2;
    var denseStates = BigInt(dim) ** BigInt(sites);
    var denseBytes = denseStates * BigInt(DENSE_BYTES_PER_STATE);
    return {
      sites: sites, dim: dim,
      denseStates: denseStates.toString(),
      denseMemoryBytes: denseBytes.toString(),
      denseMemoryHuman: humanBytes(denseBytes),
      sparseAmplitudes: sparseAmps != null ? sparseAmps : null,
      sparseMemoryEstimateBytes: sparseAmps != null ? sparseAmps * SPARSE_BYTES_PER_AMP_EST : null,
      warning: 'Dense statevector needs ' + denseStates.toString() + ' amplitudes (' +
        humanBytes(denseBytes) + ' at 16B/state) for ' + sites + ' sites d=' + dim +
        '. Sparse stores only nonzero amplitudes and scales only while the state ' +
        'stays sparse (permutation/phase/CNOT/GHZ-like). Superposition on k sites ' +
        'multiplies amplitudes by up to ' + dim + '^k; a generic state hits the ' +
        'dense wall on any classical machine.'
    };
  }
  function humanBytes(b) {
    var n = typeof b === 'bigint' ? Number(b) : b;
    if (!isFinite(n)) return b.toString() + ' B';
    var units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'];
    var i = 0;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return (Math.round(n * 100) / 100) + ' ' + units[i];
  }
  function scalingTable(opts) {
    opts = opts || {};
    var dim = opts.dim || 2;
    var maxSites = opts.maxSites || (dim === 2 ? 40 : 14);
    var sparseAmps = opts.sparseAmps != null ? opts.sparseAmps : 2; // e.g. GHZ
    var rows = [];
    for (var sites = 1; sites <= maxSites; sites++) {
      var w = capWarning(sites, dim, sparseAmps);
      rows.push({ sites: sites, dim: dim, denseStates: w.denseStates,
        denseMemoryBytes: w.denseMemoryBytes, denseMemoryHuman: w.denseMemoryHuman,
        sparseAmplitudesAssumed: sparseAmps,
        sparseMemoryEstimateBytes: w.sparseMemoryEstimateBytes });
    }
    return rows;
  }

  // ---- gate application (mutates state, returns it) ----
  function checkSite(state, site) {
    if (!Number.isInteger(site) || site < 0 || site >= state.sites)
      fail('site ' + site + ' out of range 0..' + (state.sites - 1));
  }
  function addAmp(map, idx, re, im) {
    var cur = map.get(idx);
    if (cur) { cur[0] += re; cur[1] += im; } else map.set(idx, [re, im]);
  }
  // matrix[out][in] = [re, im], dim x dim. Cost O(amps * dim).
  function applyMatrix(state, site, matrix, gateName) {
    checkSite(state, site);
    if (!matrix || matrix.length !== state.dim) fail('matrix must be ' + state.dim + 'x' + state.dim);
    capCheck(state, state.amps.size * state.dim, gateName || 'matrix gate');
    var stride = state.strides[site], dBig = BigInt(state.dim);
    var next = new Map();
    state.amps.forEach(function (a, idx) {
      var digit = Number((idx / stride) % dBig);
      var base = idx - BigInt(digit) * stride;
      for (var out = 0; out < state.dim; out++) {
        var m = matrix[out][digit];
        if (!m || (m[0] === 0 && m[1] === 0)) continue;
        addAmp(next, base + BigInt(out) * stride,
          a[0] * m[0] - a[1] * m[1], a[0] * m[1] + a[1] * m[0]);
      }
    });
    state.amps = next;
    state.gatesApplied++;
    return prune(state);
  }
  // perm[in] = out. Cost O(amps); amplitude count never grows.
  function applyPermutation(state, site, perm, gateName) {
    checkSite(state, site);
    if (!perm || perm.length !== state.dim) fail('permutation must have ' + state.dim + ' entries');
    var stride = state.strides[site], dBig = BigInt(state.dim);
    var next = new Map();
    state.amps.forEach(function (a, idx) {
      var digit = Number((idx / stride) % dBig);
      var base = idx - BigInt(digit) * stride;
      addAmp(next, base + BigInt(perm[digit]) * stride, a[0], a[1]);
    });
    state.amps = next;
    state.gatesApplied++;
    return state;
  }
  // phases[digit] = [re, im] multiplier. Cost O(amps); count never grows.
  function applyDiagonal(state, site, phases) {
    checkSite(state, site);
    if (!phases || phases.length !== state.dim) fail('diagonal must have ' + state.dim + ' entries');
    var stride = state.strides[site], dBig = BigInt(state.dim);
    state.amps.forEach(function (a, idx) {
      var digit = Number((idx / stride) % dBig);
      var p = phases[digit];
      var re = a[0] * p[0] - a[1] * p[1], im = a[0] * p[1] + a[1] * p[0];
      a[0] = re; a[1] = im;
    });
    state.gatesApplied++;
    return prune(state);
  }
  // Two-site permutation of digit pairs: fn(aDigit, bDigit) -> [aOut, bOut].
  function applyTwoSitePermutation(state, siteA, siteB, fn, gateName) {
    checkSite(state, siteA); checkSite(state, siteB);
    if (siteA === siteB) fail('two-site gate needs two different sites');
    var sA = state.strides[siteA], sB = state.strides[siteB], dBig = BigInt(state.dim);
    var next = new Map();
    state.amps.forEach(function (a, idx) {
      var da = Number((idx / sA) % dBig), db = Number((idx / sB) % dBig);
      var base = idx - BigInt(da) * sA - BigInt(db) * sB;
      var o = fn(da, db);
      addAmp(next, base + BigInt(o[0]) * sA + BigInt(o[1]) * sB, a[0], a[1]);
    });
    state.amps = next;
    state.gatesApplied++;
    return state;
  }
  function cnot(state, control, target) {
    if (state.dim !== 2) fail('CNOT is a qubit (d=2) gate; register d=' + state.dim);
    return applyTwoSitePermutation(state, control, target,
      function (c, t) { return [c, c ? t ^ 1 : t]; }, 'CNOT');
  }
  function cz(state, control, target) {
    if (state.dim !== 2) fail('CZ is a qubit (d=2) gate; register d=' + state.dim);
    var sA = state.strides[control], sB = state.strides[target];
    state.amps.forEach(function (a, idx) {
      if ((idx / sA) % 2n === 1n && (idx / sB) % 2n === 1n) { a[0] = -a[0]; a[1] = -a[1]; }
    });
    state.gatesApplied++;
    return state;
  }
  function swap(state, siteA, siteB) {
    return applyTwoSitePermutation(state, siteA, siteB,
      function (a, b) { return [b, a]; }, 'SWAP');
  }

  // ---- named gates ----
  function fourierMatrix(dim, sign) {
    var m = [], normF = 1 / Math.sqrt(dim);
    for (var k = 0; k < dim; k++) {
      m.push([]);
      for (var x = 0; x < dim; x++) {
        var ang = sign * 2 * Math.PI * k * x / dim;
        m[k].push([Math.cos(ang) * normF, Math.sin(ang) * normF]);
      }
    }
    return m;
  }
  var SQ = Math.SQRT1_2;
  var QUBIT_MATRICES = {
    H: [[[SQ, 0], [SQ, 0]], [[SQ, 0], [-SQ, 0]]],
    X: [[[0, 0], [1, 0]], [[1, 0], [0, 0]]],
    Y: [[[0, 0], [0, -1]], [[0, 1], [0, 0]]],
    Z: [[[1, 0], [0, 0]], [[0, 0], [-1, 0]]],
    S: [[[1, 0], [0, 0]], [[0, 0], [0, 1]]],
    T: [[[1, 0], [0, 0]], [[0, 0], [SQ, SQ]]]
  };
  function rotationMatrix(axis, theta) {
    var c = Math.cos(theta / 2), s = Math.sin(theta / 2);
    if (axis === 'x') return [[[c, 0], [0, -s]], [[0, -s], [c, 0]]];
    if (axis === 'y') return [[[c, 0], [-s, 0]], [[s, 0], [c, 0]]];
    return [[[Math.cos(theta / 2), -Math.sin(theta / 2)], [0, 0]],
            [[0, 0], [Math.cos(theta / 2), Math.sin(theta / 2)]]]; // Rz
  }
  // applyGate(state, name, site, arg): qubit H/X/Y/Z/S/T/Rx/Ry/Rz/phase;
  // qudit d=9 SHIFT/SHIFT^-1/FLIP/KEEPER/H9/H9^-1/PHASE (dense semantics).
  function applyGate(state, name, site, arg) {
    site = site || 0;
    var g = String(name).toUpperCase();
    if (state.dim === 2 && QUBIT_MATRICES[g]) return applyMatrix(state, site, QUBIT_MATRICES[g], g);
    if (state.dim === 2 && (g === 'RX' || g === 'RY' || g === 'RZ'))
      return applyMatrix(state, site, rotationMatrix(g[1].toLowerCase(), arg || 0), g);
    if (state.dim === 2 && g === 'PHASE')
      return applyDiagonal(state, site, [[1, 0], [Math.cos(arg || 0), Math.sin(arg || 0)]]);
    if (state.dim === D_QUDIT) {
      switch (g) {
        case 'SHIFT': return applyPermutation(state, site, SHIFT_PERM, g);
        case 'SHIFT^-1': case 'SHIFT_INV': {
          var inv = new Array(9);
          SHIFT_PERM.forEach(function (out, inp) { inv[out] = inp; });
          return applyPermutation(state, site, inv, g);
        }
        case 'FLIP': {
          var perm = [0, 1, 2, 6, 4, 5, 3, 7, 8];
          return applyPermutation(state, site, perm, g);
        }
        case 'KEEPER': {
          var ph = [];
          for (var i = 0; i < 9; i++) ph.push(i === 8 ? [-1, 0] : [1, 0]);
          return applyDiagonal(state, site, ph);
        }
        case 'H9': return applyMatrix(state, site, fourierMatrix(9, 1), g);
        case 'H9^-1': case 'H9_INV': return applyMatrix(state, site, fourierMatrix(9, -1), g);
        case 'PHASE': {
          var root = digitalRoot(arg == null ? 9 : arg), phases = [];
          for (var x = 0; x < 9; x++) {
            var ang = 2 * Math.PI * root * x / 81;
            phases.push([Math.cos(ang), Math.sin(ang)]);
          }
          return applyDiagonal(state, site, phases);
        }
      }
    }
    if (g === 'H' || g === 'FOURIER') return applyMatrix(state, site, fourierMatrix(state.dim, 1), g);
    fail('unknown gate ' + name + ' for d=' + state.dim);
  }

  // ---- dense conversion (small only, cap enforced) ----
  function toDense(state) {
    if (state.totalStates > BigInt(state.maxDenseStates))
      fail('toDense needs ' + state.totalStates.toString() + ' states, over dense cap ' +
        state.maxDenseStates + ' - sparse state stays sparse, dense view refused');
    var n = Number(state.totalStates);
    var re = new Float64Array(n), im = new Float64Array(n);
    state.amps.forEach(function (a, k) { re[Number(k)] = a[0]; im[Number(k)] = a[1]; });
    return { re: re, im: im, states: n };
  }
  function fromDense(re, im, opts) {
    opts = opts || {};
    var state = createRegister(opts);
    if (BigInt(re.length) !== state.totalStates)
      fail('dense length ' + re.length + ' != register states ' + state.totalStates.toString());
    state.amps.clear();
    for (var i = 0; i < re.length; i++) {
      var r = re[i], m = im ? im[i] : 0;
      if (r * r + m * m >= state.eps) state.amps.set(BigInt(i), [r, m]);
    }
    return state;
  }

  // ---- MAAT program path: same compiled gates as maat-quantum.js ----
  function quantumLib() {
    if (typeof module === 'object' && module.exports && typeof require !== 'undefined') {
      try { return require('./maat-quantum.js'); } catch (e) { /* fall through */ }
    }
    if (typeof MaatQuantum !== 'undefined') return MaatQuantum;
    fail('runMaatSparse needs duat/maat-quantum.js loaded');
  }
  function simulateGates(gates, opts) {
    opts = opts || {};
    var state = createRegister({ qudits: opts.qudits || 1, dim: D_QUDIT,
      startLevels: [opts.startLevel != null ? opts.startLevel : 1],
      maxAmplitudes: opts.maxAmplitudes, onCap: opts.onCap });
    var trace = [{ step: 'init', amplitudes: amplitudeCount(state) }];
    gates.forEach(function (g) {
      if (g.gate === 'MEASURE') { trace.push({ step: 'MEASURE', amplitudes: amplitudeCount(state) }); return; }
      applyGate(state, g.gate, g.site || 0, g.arg);
      trace.push({ step: g.gate, amplitudes: amplitudeCount(state) });
    });
    var probs9 = new Array(9).fill(0);
    if (state.sites === 1) probabilities(state).forEach(function (r) { probs9[Number(r.index)] = r.probability; });
    return { state: state, probabilities: probs9, probSum: norm(state),
      keeperProb: probs9[8], amplitudes: amplitudeCount(state),
      warnings: state.warnings, trace: trace };
  }
  function runMaatSparse(src, opts) {
    var compiled = quantumLib().compile(src);
    var sim = simulateGates(compiled.gates, opts);
    return { gates: compiled.gates, gateCount: compiled.gateCount,
      probabilities: sim.probabilities, probSum: sim.probSum,
      keeperProb: sim.keeperProb, amplitudes: sim.amplitudes,
      warnings: sim.warnings, trace: sim.trace, state: sim.state };
  }

  // ---- measured scaling (real timings, caller picks sizes) ----
  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now)
      ? performance.now() : Date.now();
  }
  function ghz(qubits, opts) {
    var state = createRegister(Object.assign({ qubits: qubits }, opts || {}));
    applyGate(state, 'H', 0);
    for (var i = 1; i < qubits; i++) cnot(state, 0, i);
    return state;
  }
  // Rows: GHZ (2 amps, any width) + H-on-k (2^k amps, the wall) measured.
  function benchmarkScaling(opts) {
    opts = opts || {};
    var ghzWidths = opts.ghzWidths || [4, 10, 20, 30, 50];
    var hWidths = opts.hWidths || [4, 8, 12, 16];
    var rows = [];
    ghzWidths.forEach(function (n) {
      var t0 = nowMs();
      var st = ghz(n, opts);
      var ms = nowMs() - t0;
      var w = capWarning(n, 2, amplitudeCount(st));
      rows.push({ circuit: 'GHZ', qubits: n, amplitudes: amplitudeCount(st),
        ms: Math.round(ms * 1000) / 1000, denseStates: w.denseStates,
        denseMemoryHuman: w.denseMemoryHuman,
        sparseMemoryEstimateBytes: w.sparseMemoryEstimateBytes });
    });
    hWidths.forEach(function (k) {
      var t0 = nowMs();
      var st = createRegister(Object.assign({ qubits: k }, opts));
      for (var i = 0; i < k; i++) applyGate(st, 'H', i);
      var ms = nowMs() - t0;
      var w = capWarning(k, 2, amplitudeCount(st));
      rows.push({ circuit: 'H on all', qubits: k, amplitudes: amplitudeCount(st),
        ms: Math.round(ms * 1000) / 1000, denseStates: w.denseStates,
        denseMemoryHuman: w.denseMemoryHuman,
        sparseMemoryEstimateBytes: w.sparseMemoryEstimateBytes });
    });
    return { rows: rows, note: 'GHZ stays at 2 amplitudes at any width (sparse win). ' +
      'H on k qubits makes 2^k amplitudes (the dense wall, same for every classical simulator).' };
  }

  return {
    D_QUDIT: D_QUDIT, SHIFT_PERM: SHIFT_PERM.slice(),
    DEFAULT_MAX_AMPLITUDES: DEFAULT_MAX_AMPLITUDES,
    DEFAULT_MAX_DENSE_STATES: DEFAULT_MAX_DENSE_STATES,
    SPARSE_BYTES_PER_AMP_EST: SPARSE_BYTES_PER_AMP_EST,
    DENSE_BYTES_PER_STATE: DENSE_BYTES_PER_STATE,
    createRegister: createRegister, clone: clone,
    amplitudeCount: amplitudeCount, norm: norm, prune: prune,
    digitAt: digitAt, ketLabel: ketLabel, probabilities: probabilities,
    capWarning: capWarning, scalingTable: scalingTable, humanBytes: humanBytes,
    applyMatrix: applyMatrix, applyPermutation: applyPermutation,
    applyDiagonal: applyDiagonal, applyTwoSitePermutation: applyTwoSitePermutation,
    applyGate: applyGate, cnot: cnot, cz: cz, swap: swap,
    fourierMatrix: fourierMatrix,
    toDense: toDense, fromDense: fromDense,
    simulateGates: simulateGates, runMaatSparse: runMaatSparse,
    ghz: ghz, benchmarkScaling: benchmarkScaling, digitalRoot: digitalRoot
  };
});
