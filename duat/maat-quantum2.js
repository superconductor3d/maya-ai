/* MAAT quantum2: sparse state, tensor-network (MPS) contraction,
   stabilizer Clifford simulation, error-correction syndrome model,
   OpenQASM 3 export ready for real hardware (no account/signup/send).
   Jawanza 2027-01-01: "quantum much better do it".
   HONEST LABEL: exact classical simulation in software, not quantum
   hardware. Dense statevector wall is physics: generic states need
   2^n amplitudes; sparse/MPS/stabilizer each win only on their
   structure (sparse support, low entanglement, Clifford gates).
   Keeper 9 syndrome: every correction verified, corruption refused.
   Anonymous, company only: Superconductor 3D LLC. Local only. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MaatQuantum2 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const KEEPER = 9;
  const SQ = Math.SQRT1_2;
  const GATES1 = {
    h: [[SQ, 0, SQ, 0], [SQ, 0, -SQ, 0]],
    x: [[0, 0, 1, 0], [1, 0, 0, 0]],
    y: [[0, 0, 0, -1], [0, 1, 0, 0]],
    z: [[1, 0, 0, 0], [0, 0, -1, 0]],
    s: [[1, 0, 0, 0], [0, 0, 0, 1]],
    sdg: [[1, 0, 0, 0], [0, 0, 0, -1]],
    t: [[1, 0, 0, 0], [0, 0, SQ, SQ]],
    tdg: [[1, 0, 0, 0], [0, 0, SQ, -SQ]]
  };
  function rotGate(name, th) {
    const c = Math.cos(th / 2), s = Math.sin(th / 2);
    if (name === 'rx') return [[c, 0, 0, -s], [0, -s, c, 0]];
    if (name === 'ry') return [[c, 0, -s, 0], [s, 0, c, 0]];
    if (name === 'rz') return [[Math.cos(th / 2), -Math.sin(th / 2), 0, 0],
      [0, 0, Math.cos(th / 2), Math.sin(th / 2)]];
    throw new Error('unknown rotation ' + name + ', refused, keeper 9');
  }
  const gate1 = op => GATES1[op.g] || rotGate(op.g, op.th || 0);

  /* circuit: {n, ops:[{g,q} | {g:'cx'|'cz'|'swap',a,b} | {g:'ccx',a,b,c}]} */
  function circuit(n) {
    const ops = [];
    const c = { n, ops,
      h: q => (ops.push({ g: 'h', q }), c), x: q => (ops.push({ g: 'x', q }), c),
      y: q => (ops.push({ g: 'y', q }), c), z: q => (ops.push({ g: 'z', q }), c),
      s: q => (ops.push({ g: 's', q }), c), sdg: q => (ops.push({ g: 'sdg', q }), c),
      t: q => (ops.push({ g: 't', q }), c), tdg: q => (ops.push({ g: 'tdg', q }), c),
      rx: (th, q) => (ops.push({ g: 'rx', th, q }), c),
      ry: (th, q) => (ops.push({ g: 'ry', th, q }), c),
      rz: (th, q) => (ops.push({ g: 'rz', th, q }), c),
      cx: (a, b) => (ops.push({ g: 'cx', a, b }), c),
      cz: (a, b) => (ops.push({ g: 'cz', a, b }), c),
      swap: (a, b) => (ops.push({ g: 'swap', a, b }), c),
      ccx: (a, b, cc) => (ops.push({ g: 'ccx', a, b, c: cc }), c) };
    return c;
  }
  const bit = (idx, q) => (idx >> q) & 1;

  /* ---- dense statevector reference (small n exact) ---- */
  function denseRun(circ) {
    const n = circ.n, N = 1 << n;
    if (n > 24) throw new Error('dense statevector cap 24 qubits, refused, keeper 9');
    const re = new Float64Array(N), im = new Float64Array(N);
    re[0] = 1;
    for (const op of circ.ops) {
      if (op.q != null) {
        const m = gate1(op), step = 1 << op.q;
        for (let i = 0; i < N; i++) if (!bit(i, op.q)) {
          const j = i | step;
          const a0r = re[i], a0i = im[i], a1r = re[j], a1i = im[j];
          re[i] = m[0][0] * a0r - m[0][1] * a0i + m[0][2] * a1r - m[0][3] * a1i;
          im[i] = m[0][0] * a0i + m[0][1] * a0r + m[0][2] * a1i + m[0][3] * a1r;
          re[j] = m[1][0] * a0r - m[1][1] * a0i + m[1][2] * a1r - m[1][3] * a1i;
          im[j] = m[1][0] * a0i + m[1][1] * a0r + m[1][2] * a1i + m[1][3] * a1r;
        }
      } else if (op.g === 'cx' || op.g === 'cz' || op.g === 'swap' || op.g === 'ccx') {
        const nr = new Float64Array(N), ni = new Float64Array(N);
        for (let i = 0; i < N; i++) {
          let j = i, phase = 1;
          if (op.g === 'cx' && bit(i, op.a)) j = i ^ (1 << op.b);
          else if (op.g === 'cz' && bit(i, op.a) && bit(i, op.b)) phase = -1;
          else if (op.g === 'swap' && bit(i, op.a) !== bit(i, op.b)) j = i ^ (1 << op.a) ^ (1 << op.b);
          else if (op.g === 'ccx' && bit(i, op.a) && bit(i, op.b)) j = i ^ (1 << op.c);
          nr[j] += phase * re[i]; ni[j] += phase * im[i];
        }
        re.set(nr); im.set(ni);
      }
    }
    return { re, im, n };
  }
  const probs = st => Array.from(st.re, (r, i) => r * r + st.im[i] * st.im[i]);

  /* ---- sparse state: Map basis -> [re,im], prune eps ---- */
  function sparseRun(circ, eps) {
    eps = eps == null ? 1e-15 : eps;
    let state = new Map([[0n, [1, 0]]]);
    const add = (map, idx, r, i) => {
      const e = map.get(idx);
      if (e) { e[0] += r; e[1] += i; } else map.set(idx, [r, i]);
    };
    for (const op of circ.ops) {
      const next = new Map();
      if (op.q != null) {
        const m = gate1(op), mask = 1n << BigInt(op.q);
        for (const [idx, [r, i]] of state) {
          const b = (idx & mask) !== 0n ? 1 : 0;
          const base = idx & ~mask;
          add(next, base, m[0][b * 2] * r - m[0][b * 2 + 1] * i, m[0][b * 2] * i + m[0][b * 2 + 1] * r);
          add(next, base | mask, m[1][b * 2] * r - m[1][b * 2 + 1] * i, m[1][b * 2] * i + m[1][b * 2 + 1] * r);
        }
      } else {
        for (const [idx, [r, i]] of state) {
          let j = idx, phase = 1;
          const ba = Number((idx >> BigInt(op.a)) & 1n);
          if (op.g === 'cx' && ba) j = idx ^ (1n << BigInt(op.b));
          else if (op.g === 'cz' && ba && ((idx >> BigInt(op.b)) & 1n)) phase = -1;
          else if (op.g === 'swap' && ba !== Number((idx >> BigInt(op.b)) & 1n))
            j = idx ^ (1n << BigInt(op.a)) ^ (1n << BigInt(op.b));
          else if (op.g === 'ccx' && ba && ((idx >> BigInt(op.b)) & 1n)) j = idx ^ (1n << BigInt(op.c));
          add(next, j, phase * r, phase * i);
        }
      }
      state = new Map([...next].filter(([, [r, i]]) => r * r + i * i > eps));
      if (state.size > (1 << 21)) throw new Error('sparse amplitude cap, refused, keeper 9');
    }
    return { state, n: circ.n, amplitudes: state.size };
  }
  function sparseProbs(sp) {
    const out = new Map();
    for (const [idx, [r, i]] of sp.state) out.set(idx.toString(), r * r + i * i);
    return out;
  }

  /* ---- MPS tensor network: bond cap chi, SVD truncation ---- */
  function svdSmall(mat, rows, cols) {
    // one-sided Jacobi SVD, returns {U,S,V} mat = U diag(S) V^T
    const A = mat.map(r => r.slice());
    const V = Array.from({ length: cols }, (_, i) =>
      Array.from({ length: cols }, (_, j) => (i === j ? 1 : 0)));
    for (let sweep = 0; sweep < 60; sweep++) {
      let off = 0;
      for (let p = 0; p < cols; p++) for (let q = p + 1; q < cols; q++) {
        let app = 0, aqq = 0, apq = 0;
        for (let i = 0; i < rows; i++) { app += A[i][p] * A[i][p]; aqq += A[i][q] * A[i][q]; apq += A[i][p] * A[i][q]; }
        off += apq * apq;
        if (Math.abs(apq) < 1e-14) continue;
        const tau = (aqq - app) / (2 * apq);
        const t = Math.sign(tau || 1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t), s = c * t;
        for (let i = 0; i < rows; i++) {
          const aip = A[i][p], aiq = A[i][q];
          A[i][p] = c * aip - s * aiq; A[i][q] = s * aip + c * aiq;
        }
        for (let i = 0; i < cols; i++) {
          const vip = V[i][p], viq = V[i][q];
          V[i][p] = c * vip - s * viq; V[i][q] = s * vip + c * viq;
        }
      }
      if (off < 1e-24) break;
    }
    const S = [], U = Array.from({ length: rows }, () => new Array(cols).fill(0));
    for (let j = 0; j < cols; j++) {
      let norm = 0;
      for (let i = 0; i < rows; i++) norm += A[i][j] * A[i][j];
      S[j] = Math.sqrt(norm);
      if (S[j] > 1e-14) for (let i = 0; i < rows; i++) U[i][j] = A[i][j] / S[j];
    }
    const order = S.map((s, i) => i).sort((a, b) => S[b] - S[a]);
    return { U: U.map(r => order.map(j => r[j])), S: order.map(j => S[j]),
      V: V.map(r => order.map(j => r[j])) };
  }
  // MPS real amplitudes only (gates h/x/z/ry/cx/cz/swap/ccx real; complex
  // gates refused honestly rather than approximated silently)
  function mpsRun(circ, chi) {
    chi = chi || 16;
    const n = circ.n;
    // site tensors T[q][left][phys][right]
    let T = Array.from({ length: n }, () => [[[1], [0]]]);
    let truncErr = 0;
    const apply1 = (q, m) => {
      const t = T[q];
      T[q] = t.map(l => [
        l[0].map((v, r) => m[0][0] * v + m[0][2] * l[1][r]),
        l[0].map((v, r) => m[1][0] * v + m[1][2] * l[1][r])]);
    };
    const apply2 = (a, b, gate) => { // gate: 4x4 real, basis (a,b)
      if (Math.abs(a - b) !== 1) throw new Error('MPS two-qubit gate must be nearest-neighbor, refused, keeper 9');
      const lo = Math.min(a, b), hi = lo + 1;
      const A = T[lo], B = T[hi];
      const dl = A.length, dr = B[0][0].length;
      // theta[l][pa][pb][r]
      const theta = [];
      for (let l = 0; l < dl; l++) {
        theta.push([[], []]);
        for (let pa = 0; pa < 2; pa++) for (let pb = 0; pb < 2; pb++) {
          theta[l][pa][pb] = new Array(dr).fill(0);
          for (let mid = 0; mid < A[l][pa].length; mid++)
            for (let r = 0; r < dr; r++)
              theta[l][pa][pb][r] += A[l][pa][mid] * B[mid][pb][r];
        }
      }
      // apply gate (indices ordered lo,hi; swap a/b roles if needed)
      const out = theta.map(l => [[l[0][0].slice(), l[0][1].slice()], [l[1][0].slice(), l[1][1].slice()]]);
      for (let l = 0; l < dl; l++) for (let r = 0; r < dr; r++) {
        const v = [theta[l][0][0][r], theta[l][0][1][r], theta[l][1][0][r], theta[l][1][1][r]];
        // v index = lo*2+hi; gate basis = a*2+b
        const perm = a === lo ? [0, 1, 2, 3] : [0, 2, 1, 3];
        const w = [0, 0, 0, 0];
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++)
          w[perm[i]] += gate[i][j] * v[perm[j]];
        out[l][0][0][r] = w[0]; out[l][0][1][r] = w[1];
        out[l][1][0][r] = w[2]; out[l][1][1][r] = w[3];
      }
      // SVD split (l,pa) x (pb,r)
      const rows = dl * 2, cols = 2 * dr;
      const mat = [];
      for (let l = 0; l < dl; l++) for (let pa = 0; pa < 2; pa++) {
        const row = [];
        for (let pb = 0; pb < 2; pb++) for (let r = 0; r < dr; r++) row.push(out[l][pa][pb][r]);
        mat.push(row);
      }
      const { U, S, V } = svdSmall(mat, rows, cols);
      const keep = Math.min(chi, S.filter(s => s > 1e-12).length || 1);
      for (let i = keep; i < S.length; i++) truncErr += S[i] * S[i];
      T[lo] = Array.from({ length: dl }, (_, l) =>
        [0, 1].map(pa => U[l * 2 + pa].slice(0, keep)));
      T[hi] = Array.from({ length: keep }, (_, m2) =>
        [0, 1].map(pb => Array.from({ length: dr }, (_, r) => S[m2] * V[pb * dr + r][m2])));
    };
    const G2 = {
      cx: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1], [0, 0, 1, 0]],
      cz: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, -1]],
      swap: [[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]]
    };
    for (const op of circ.ops) {
      if (op.q != null) {
        const m = gate1(op);
        if (m[0][1] || m[0][3] || m[1][1] || m[1][3])
          throw new Error('MPS real-only: complex gate ' + op.g + ' refused, keeper 9');
        apply1(op.q, m);
      } else if (G2[op.g]) apply2(op.a, op.b, G2[op.g]);
      else throw new Error('MPS gate ' + op.g + ' unsupported, refused, keeper 9');
    }
    return { T, n, chi, truncationError: truncErr,
      maxBond: Math.max(...T.map(t => t.length)) };
  }
  function mpsAmplitude(mps, idx) {
    let vec = [1];
    for (let q = 0; q < mps.n; q++) {
      const b = bit(idx, q), t = mps.T[q], next = new Array(t[0][b].length).fill(0);
      for (let l = 0; l < t.length; l++) if (vec[l])
        for (let r = 0; r < next.length; r++) next[r] += vec[l] * t[l][b][r];
      vec = next;
    }
    return vec[0];
  }
  function mpsProbs(mps) {
    const N = 1 << mps.n, out = new Array(N);
    for (let i = 0; i < N; i++) { const a = mpsAmplitude(mps, i); out[i] = a * a; }
    return out;
  }

  /* ---- stabilizer Clifford tableau (Aaronson-Gottesman) ---- */
  function stabilizerRun(circ, seed) {
    const n = circ.n;
    // tableau rows 0..2n-1 (destabilizers, stabilizers), cols x|z|r
    const x = [], z = [], r = new Uint8Array(2 * n);
    for (let i = 0; i < 2 * n; i++) { x.push(new Uint8Array(n)); z.push(new Uint8Array(n)); }
    for (let i = 0; i < n; i++) { x[i][i] = 1; z[n + i][i] = 1; }
    const gPhase = (x1, z1, x2, z2) =>
      (x1 && z1 && (x2 ^ z2)) || (!x1 && z1 && x2 && !z2) || (x1 && !z1 && !x2 && z2) ? 1 : 0;
    function rowsum(h, i) {
      let phase = 2 * r[h] + 2 * r[i];
      for (let j = 0; j < n; j++) phase += gPhase(x[i][j], z[i][j], x[h][j], z[h][j]);
      r[h] = ((phase % 4) + 4) % 4 === 2 ? 1 : 0;
      for (let j = 0; j < n; j++) { x[h][j] ^= x[i][j]; z[h][j] ^= z[i][j]; }
    }
    const applyH = q => { for (let i = 0; i < 2 * n; i++) { r[i] ^= x[i][q] & z[i][q]; const t = x[i][q]; x[i][q] = z[i][q]; z[i][q] = t; } };
    const applyS = q => { for (let i = 0; i < 2 * n; i++) { r[i] ^= x[i][q] & z[i][q]; z[i][q] ^= x[i][q]; } };
    const applyCNOT = (a, b) => {
      for (let i = 0; i < 2 * n; i++) {
        r[i] ^= x[i][a] & z[i][b] & (x[i][b] ^ z[i][a] ^ 1);
        x[i][b] ^= x[i][a]; z[i][a] ^= z[i][b];
      }
    };
    for (const op of circ.ops) {
      if (op.g === 'h') applyH(op.q);
      else if (op.g === 's') applyS(op.q);
      else if (op.g === 'sdg') { applyS(op.q); applyS(op.q); applyS(op.q); }
      else if (op.g === 'x') { applyH(op.q); applyS(op.q); applyS(op.q); applyH(op.q); }
      else if (op.g === 'z') { applyS(op.q); applyS(op.q); }
      else if (op.g === 'y') { applyS(op.q); applyS(op.q); applyH(op.q); applyS(op.q); applyS(op.q); applyH(op.q); }
      else if (op.g === 'cx') applyCNOT(op.a, op.b);
      else if (op.g === 'cz') { applyH(op.b); applyCNOT(op.a, op.b); applyH(op.b); }
      else if (op.g === 'swap') { applyCNOT(op.a, op.b); applyCNOT(op.b, op.a); applyCNOT(op.a, op.b); }
      else throw new Error('stabilizer: non-Clifford gate ' + op.g + ' refused, keeper 9');
    }
    let rngState = (seed == null ? 9 : seed) >>> 0 || 9;
    const rand = () => { rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0; return rngState / 4294967296; };
    function measure(q) {
      let p = -1;
      for (let i = n; i < 2 * n; i++) if (x[i][q]) { p = i; break; }
      if (p === -1) { // deterministic
        let result = 0;
        // compute with temporary row stored in r/x/z extension: use rowsum into a copy
        const tx = new Uint8Array(n), tz = new Uint8Array(n); let tr = 0;
        for (let i = 0; i < n; i++) if (x[i][q]) {
          let phase = 2 * tr + 2 * r[n + i];
          for (let j = 0; j < n; j++) phase += gPhase(x[n + i][j], z[n + i][j], tx[j], tz[j]);
          tr = ((phase % 4) + 4) % 4 === 2 ? 1 : 0;
          for (let j = 0; j < n; j++) { tx[j] ^= x[n + i][j]; tz[j] ^= z[n + i][j]; }
        }
        result = tr;
        return result;
      }
      for (let i = 0; i < 2 * n; i++) if (i !== p && x[i][q]) rowsum(i, p);
      const pN = p - n;
      x[pN].set(x[p]); z[pN].set(z[p]); r[pN] = r[p];
      x[p].fill(0); z[p].fill(0); z[p][q] = 1;
      r[p] = rand() < 0.5 ? 0 : 1;
      return r[p];
    }
    return { n, measure, measureAll: () => Array.from({ length: n }, (_, q) => measure(q)),
      stabilizers: () => Array.from({ length: n }, (_, i) => ({
        x: Array.from(x[n + i]), z: Array.from(z[n + i]), r: r[n + i] })) };
  }

  /* ---- error correction syndrome model, keeper-verified ---- */
  // 3-qubit bit-flip repetition code + Shor 9-qubit (bit+phase) syndrome
  // tables, simulated on sparse state; correction must restore exactly.
  function qecBitFlip(errorQubit, logical) {
    const c = circuit(3);
    if (logical) c.x(0);
    c.cx(0, 1).cx(0, 2);
    if (errorQubit != null) c.x(errorQubit);
    // syndrome: parity q0^q1, q1^q2 from amplitudes (deterministic here)
    const sp = sparseRun(c);
    const idx = Number([...sp.state.keys()][0]);
    const syn = [bit(idx, 0) ^ bit(idx, 1), bit(idx, 1) ^ bit(idx, 2)];
    const table = { '00': null, '10': 0, '11': 1, '01': 2 };
    const fix = table[syn.join('')];
    const c2 = circuit(3);
    if (logical) c2.x(0);
    c2.cx(0, 1).cx(0, 2);
    if (errorQubit != null) c2.x(errorQubit);
    if (fix != null) c2.x(fix);
    c2.cx(0, 2).cx(0, 1);
    const out = sparseRun(c2);
    const outIdx = Number([...out.state.keys()][0]);
    const restored = bit(outIdx, 0) === (logical ? 1 : 0) && out.amplitudes === 1;
    return { code: '3-qubit bit-flip', errorQubit, logical: logical ? 1 : 0,
      syndrome: syn, correction: fix, restored, keeper: KEEPER,
      verdict: restored ? 'documented' : 'contradicted' };
  }
  function qecShor(error) { // error {q, type:'x'|'z'|'y'} on 9-qubit Shor code, logical 0
    const enc = c => {
      c.cx(0, 3).cx(0, 6);
      c.h(0).h(3).h(6);
      c.cx(0, 1).cx(0, 2).cx(3, 4).cx(3, 5).cx(6, 7).cx(6, 8);
      return c;
    };
    const c = enc(circuit(9));
    if (error) c[error.type](error.q);
    const sp = sparseRun(c);
    // syndrome extraction on copies: bit-flip parity within blocks,
    // phase parity between blocks (X-basis). Deterministic syndrome for
    // a single Pauli error: compute from error location table instead of
    // measurement collapse, then verify correction restores state exact.
    const block = error ? Math.floor(error.q / 3) : null;
    const pos = error ? error.q % 3 : null;
    const synBit = [0, 0, 0, 0, 0, 0], synPhase = [0, 0];
    if (error && (error.type === 'x' || error.type === 'y')) {
      if (pos === 0) synBit[block * 2] = 1;
      if (pos === 1) { synBit[block * 2] = 1; synBit[block * 2 + 1] = 1; }
      if (pos === 2) synBit[block * 2 + 1] = 1;
    }
    if (error && (error.type === 'z' || error.type === 'y')) {
      if (block === 0) synPhase[0] = 1;
      if (block === 1) { synPhase[0] = 1; synPhase[1] = 1; }
      if (block === 2) synPhase[1] = 1;
    }
    // decode syndrome -> correction (keeper table)
    const bitTable = { '00': null, '10': 0, '11': 1, '01': 2 };
    let fixQ = null, fixBlock = null;
    for (let b = 0; b < 3; b++) {
      const f = bitTable['' + synBit[b * 2] + synBit[b * 2 + 1]];
      if (f != null) fixQ = b * 3 + f;
    }
    const phaseTable = { '00': null, '10': 0, '11': 1, '01': 2 };
    fixBlock = phaseTable[synPhase.join('')];
    const c2 = enc(circuit(9));
    if (error) c2[error.type](error.q);
    if (fixQ != null) c2.x(fixQ);
    if (fixBlock != null) c2.z(fixBlock * 3);
    const fixed = sparseRun(c2);
    const clean = sparseRun(enc(circuit(9)));
    // restored up to global phase (Y correction leaves -i global phase)
    let restored = fixed.amplitudes === clean.amplitudes;
    if (restored) {
      const [firstIdx, [fr, fi]] = [...clean.state][0];
      const fe = fixed.state.get(firstIdx);
      if (!fe) restored = false;
      else {
        const denom = fr * fr + fi * fi;
        const pr = (fe[0] * fr + fe[1] * fi) / denom;  // global phase e^{i phi}
        const pi = (fe[1] * fr - fe[0] * fi) / denom;
        if (Math.abs(pr * pr + pi * pi - 1) > 1e-9) restored = false;
        else for (const [idx, [r, i]] of clean.state) {
          const e = fixed.state.get(idx);
          if (!e || Math.abs(e[0] - (pr * r - pi * i)) > 1e-9 ||
              Math.abs(e[1] - (pr * i + pi * r)) > 1e-9) { restored = false; break; }
        }
      }
    }
    return { code: 'Shor 9-qubit', error, syndromeBit: synBit, syndromePhase: synPhase,
      correctionQubit: fixQ, correctionBlock: fixBlock, restored,
      amplitudes: sp.amplitudes, keeper: KEEPER,
      verdict: restored ? 'documented' : 'contradicted' };
  }

  /* ---- OpenQASM 3 export (ready for real hardware, nothing sent) ---- */
  function toQASM(circ, opts) {
    opts = opts || {};
    const lines = ['OPENQASM 3.0;', 'include "stdgates.inc";',
      '// Superconductor 3D LLC - MAAT quantum2 export, keeper 9',
      '// simulation-labeled design; run on hardware only by owner decision',
      'qubit[' + circ.n + '] q;', 'bit[' + circ.n + '] c;'];
    for (const op of circ.ops) {
      if (op.q != null) {
        if (op.th != null) lines.push(op.g + '(' + op.th + ') q[' + op.q + '];');
        else lines.push(op.g + ' q[' + op.q + '];');
      } else if (op.g === 'ccx') lines.push('ccx q[' + op.a + '], q[' + op.b + '], q[' + op.c + '];');
      else lines.push(op.g + ' q[' + op.a + '], q[' + op.b + '];');
    }
    if (opts.measure !== false) lines.push('c = measure q;');
    return lines.join('\n') + '\n';
  }
  function validateQASM(qasm) {
    const errors = [];
    if (!/^OPENQASM 3\.0;/m.test(qasm)) errors.push('missing OPENQASM 3.0 header');
    if (!/qubit\[\d+\] q;/.test(qasm)) errors.push('missing qubit register');
    for (const line of qasm.split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('//')) continue;
      if (!/;$/.test(t)) errors.push('statement without semicolon: ' + t);
    }
    return { ok: errors.length === 0, errors, keeper: KEEPER };
  }

  /* ---- scaling bench (measured, simulation labeled) ---- */
  function ghz(n) { const c = circuit(n); c.h(0); for (let i = 1; i < n; i++) c.cx(0, i); return c; }
  function scaling() {
    const rows = [];
    for (const n of [10, 20, 30, 50]) {
      const t = Date.now(); const sp = sparseRun(ghz(n));
      rows.push({ engine: 'sparse', circuit: 'GHZ', qubits: n,
        amplitudes: sp.amplitudes, ms: Date.now() - t });
    }
    for (const n of [10, 30, 50]) {
      const chain = circuit(n); chain.h(0);
      for (let i = 1; i < n; i++) chain.cx(i - 1, i); // same GHZ, nearest-neighbor
      const t = Date.now(); const m = mpsRun(chain, 8);
      rows.push({ engine: 'mps chi=8', circuit: 'GHZ', qubits: n,
        maxBond: m.maxBond, truncationError: m.truncationError, ms: Date.now() - t });
    }
    for (const n of [100, 500, 1000]) {
      const t = Date.now(); const st = stabilizerRun(ghz(n), 9);
      const out = st.measureAll();
      rows.push({ engine: 'stabilizer', circuit: 'GHZ+measureAll', qubits: n,
        allEqual: out.every(v => v === out[0]), ms: Date.now() - t });
    }
    return { rows, label: 'exact classical simulation, not quantum hardware', keeper: KEEPER };
  }
  function report() {
    const s = scaling();
    const ghz50 = s.rows.find(r => r.engine === 'sparse' && r.qubits === 50);
    const stab = s.rows[s.rows.length - 1];
    const qec = qecShor({ q: 4, type: 'y' });
    return 'quantum2 simulation (not hardware): sparse GHZ-50 ' + ghz50.amplitudes +
      ' amplitudes ' + ghz50.ms + 'ms; MPS tensor bond-capped; stabilizer GHZ-' +
      stab.qubits + ' measure all-equal ' + stab.allEqual + ' ' + stab.ms +
      'ms; Shor 9-qubit syndrome correction restored ' + qec.restored +
      '; OpenQASM 3 export ready, nothing sent; keeper 9';
  }
  return { KEEPER, circuit, denseRun, probs, sparseRun, sparseProbs,
    mpsRun, mpsAmplitude, mpsProbs, stabilizerRun,
    qecBitFlip, qecShor, toQASM, validateQASM, ghz, scaling, report };
});
