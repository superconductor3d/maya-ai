// MAAT language — real lexer, parser and interpreter. No eval.
// Vortex is the control flow: circuit 1-2-4-8-7-5 loops the doubling path,
// flip branches 3<->6, keeper 9 is the still invariant.
//
//   let x = 5;
//   fn add(a, b) { return a + b; }
//   fn double(x) = x * 2;
//   if (x > 3) { print add(x, 1); } else { print 0; }
//   while (x < 8) { x = x + 1; }
//   for i in 1..5 { print i; }        // 1 2 3 4 5 (inclusive)
//   loop 3 { print 9; }               // i = 0,1,2 inside
//   circuit { print n; }              // n = 1,2,4,8,7,5
//   flip { print n; }                 // n = 3,6
//   print keeper;                     // 9
// Time travel in code (from the time-travel method: lattice, quiet, light,
// image, window, return):
//   mark; x = 99; rewind; print x;    // return: state restored to the mark
//   timeline { x = 7; print x; }      // alternate timeline: prints stay,
//   print x;                          // changes do not leak back
//   window { print n; }               // dimensional window = timeline block
//   print sequence();                 // lattice -> quiet -> light -> image -> window -> return
//   print fib(10); print root(142857); print vortex();
// Legacy still runs:  let x = 2; print x * 3; fib 10; vortex;
//
// Rodin PCB/GPU one core IN the MAAT code (CPU+GPU+hard drive+RAM/cache+bus+
// clock+power model+I/O+qudit d=9+keeper 9, simulated in software; physical
// superconducting core not yet demonstrated, Gate One first):
//   print rodin.boot();          // boot self-test, every subsystem online
//   print rodin.cpu("LOAD R0, 6\nLOAD R1, 7\nMUL R2, R0, R1\nHALT");
//   print rodin.gpu("kernel", 6); // dispatch tiles 1-2-4-8-7-5
//   print rodin.store("scan", "keeper 9"); print rodin.load("scan");
//   print rodin.ram(1024, 42); print rodin.ram(1024);
//   print rodin.clock(); print rodin.power(); print rodin.sectors();
//   print rodin.keeper(); print rodin.ops(); print rodin.files();
// Photon scanner IN the MAAT code (all processed by the Rodin core):
//   print photon.scan(4000);     // SPAD timestamps -> gated fraction
//   print photon.timestamps(4000); print photon.gate(38.5, 41.5);
//   print photon.count(20000);   // photon-counting energy bins
//   print photon.denoise(); print photon.sharpen();
//   print photon.sources(); print photon.photometry();
//   print photon.gamma(); print photon.ct(); print photon.reconstruct();
//   print photon.qmap(); print photon.volume(); print photon.measure();
//   print photon.deepspace("BLACK STAR", 14); print photon.nn();
//   print photon.report();       // workspace report, stored on Rodin drive
// Binary + quantum execution paths, in the MAAT code:
//   print binary.compile("let x = 6; print x * 7;"); // bytes/hex/checksum
//   print binary.run("circuit { print n; } print keeper;");
//   print quantum.compile("circuit { print n; } flip { print n; }");
//   print quantum.run("mark; circuit { print n; } print keeper;");
//   print quantum.measure(); print quantum.qasm();
// Binary = real bytecode VM. Quantum = exact classical qudit simulation;
// physical quantum hardware conditional on Gate One.

function lex(src) {
  const toks = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#' || (c === '/' && src[i + 1] === '/')) {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (/[0-9]/.test(c)) {
      let s = '';
      while (i < src.length && /[0-9.]/.test(src[i])) {
        if (src[i] === '.' && src[i + 1] === '.') break; // range 1..5
        s += src[i++];
      }
      toks.push({ t: 'num', v: parseFloat(s) });
      continue;
    }
    if (c === '"') {
      let s = ''; i++;
      while (i < src.length && src[i] !== '"') s += src[i++];
      i++;
      toks.push({ t: 'str', v: s });
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let s = '';
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) s += src[i++];
      toks.push({ t: 'id', v: s });
      continue;
    }
    const two = src.substr(i, 2);
    if (['==', '!=', '<=', '>=', '&&', '||', '..'].includes(two)) {
      toks.push({ t: 'op', v: two }); i += 2; continue;
    }
    if ('(){};,=<>+-*/%!.'.includes(c)) { toks.push({ t: 'op', v: c }); i++; continue; }
    throw new Error('MAAT lex: bad character ' + c);
  }
  toks.push({ t: 'eof', v: '' });
  return toks;
}

function parse(src) {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];
  const isOp = v => peek().t === 'op' && peek().v === v;
  const isId = v => peek().t === 'id' && peek().v === v;
  function expectOp(v) {
    if (!isOp(v)) throw new Error('MAAT syntax: expected ' + v + ' got ' + peek().v);
    next();
  }
  function semi() { if (isOp(';')) next(); }

  function block() {
    expectOp('{');
    const body = [];
    while (!isOp('}')) {
      if (peek().t === 'eof') throw new Error('MAAT syntax: missing }');
      body.push(statement());
    }
    expectOp('}');
    return body;
  }

  function statement() {
    if (isId('let')) {
      next();
      const name = next().v;
      expectOp('=');
      const value = expr();
      semi();
      return { k: 'let', name, value };
    }
    if (isId('fn')) {
      next();
      const name = next().v;
      expectOp('(');
      const params = [];
      if (!isOp(')')) {
        params.push(next().v);
        while (isOp(',')) { next(); params.push(next().v); }
      }
      expectOp(')');
      let body;
      if (isOp('=')) { // fn double(x) = x * 2;
        next();
        body = [{ k: 'return', value: expr() }];
        semi();
      } else {
        body = block();
      }
      return { k: 'fn', name, params, body };
    }
    if (isId('return')) {
      next();
      const value = isOp(';') || isOp('}') ? null : expr();
      semi();
      return { k: 'return', value };
    }
    if (isId('print')) {
      next();
      const value = expr();
      semi();
      return { k: 'print', value };
    }
    if (isId('if')) {
      next();
      let cond;
      if (isOp('(')) { next(); cond = expr(); expectOp(')'); }
      else cond = expr();
      let then, els = null;
      if (isOp('{')) then = block();
      else then = [statement()]; // legacy: if x > 1 print 99;
      if (isId('else')) {
        next();
        els = isOp('{') ? block() : [statement()];
      }
      return { k: 'if', cond, then, els };
    }
    if (isId('while')) {
      next();
      let cond;
      if (isOp('(')) { next(); cond = expr(); expectOp(')'); }
      else cond = expr();
      return { k: 'while', cond, body: block() };
    }
    if (isId('for')) {
      next();
      const name = next().v;
      if (!isId('in')) throw new Error('MAAT syntax: for needs "in"');
      next();
      const from = expr();
      expectOp('..');
      const to = expr();
      return { k: 'for', name, from, to, body: block() };
    }
    if (isId('loop')) {
      next();
      const count = expr();
      if (isOp('{')) return { k: 'loop', count, body: block() };
      return { k: 'loop', count, body: [statement()] }; // legacy: loop 3 print i;
    }
    if (isId('circuit')) { next(); return { k: 'circuit', body: block() }; }
    if (isId('mark')) { next(); semi(); return { k: 'mark' }; }
    if (isId('rewind')) { next(); semi(); return { k: 'rewind' }; }
    if (isId('timeline')) { next(); return { k: 'timeline', body: block() }; }
    if (isId('window')) { next(); return { k: 'timeline', body: block() }; }
    if (isId('flip')) { next(); return { k: 'flip', body: block() }; }
    if (isId('break')) { next(); semi(); return { k: 'break' }; }
    if (isId('continue')) { next(); semi(); return { k: 'continue' }; }
    if (isId('fib')) { // legacy statement: fib 10;
      next();
      const value = expr();
      semi();
      return { k: 'print', value: { k: 'call', name: 'fib', args: [value] } };
    }
    if (isId('vortex') && toks[p + 1].v === ';') { // legacy statement: vortex;
      next(); semi();
      return { k: 'print', value: { k: 'call', name: 'vortex', args: [] } };
    }
    // assignment or expression statement
    if (peek().t === 'id' && toks[p + 1].t === 'op' && toks[p + 1].v === '=') {
      const name = next().v;
      next();
      const value = expr();
      semi();
      return { k: 'set', name, value };
    }
    const value = expr();
    semi();
    return { k: 'expr', value };
  }

  function expr() { return orExpr(); }
  function orExpr() {
    let l = andExpr();
    while (isOp('||')) { next(); l = { k: 'bin', op: '||', l, r: andExpr() }; }
    return l;
  }
  function andExpr() {
    let l = cmpExpr();
    while (isOp('&&')) { next(); l = { k: 'bin', op: '&&', l, r: cmpExpr() }; }
    return l;
  }
  function cmpExpr() {
    let l = addExpr();
    while (peek().t === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(peek().v)) {
      const op = next().v;
      l = { k: 'bin', op, l, r: addExpr() };
    }
    return l;
  }
  function addExpr() {
    let l = mulExpr();
    while (isOp('+') || isOp('-')) {
      const op = next().v;
      l = { k: 'bin', op, l, r: mulExpr() };
    }
    return l;
  }
  function mulExpr() {
    let l = unary();
    while (isOp('*') || isOp('/') || isOp('%')) {
      const op = next().v;
      l = { k: 'bin', op, l, r: unary() };
    }
    return l;
  }
  function unary() {
    if (isOp('-')) { next(); return { k: 'neg', v: unary() }; }
    if (isOp('!')) { next(); return { k: 'not', v: unary() }; }
    return primary();
  }
  function primary() {
    const tk = next();
    if (tk.t === 'num') return { k: 'num', v: tk.v };
    if (tk.t === 'str') return { k: 'str', v: tk.v };
    if (tk.t === 'op' && tk.v === '(') {
      const e = expr();
      expectOp(')');
      return e;
    }
    if (tk.t === 'id') {
      if (tk.v === 'true') return { k: 'bool', v: true };
      if ((tk.v === 'rodin' || tk.v === 'photon' || tk.v === 'binary' || tk.v === 'quantum' || tk.v === 'mc' || tk.v === 'maatc') && isOp('.')) {
        next(); // .
        const method = next().v;
        expectOp('(');
        const args = [];
        if (!isOp(')')) {
          args.push(expr());
          while (isOp(',')) { next(); args.push(expr()); }
        }
        expectOp(')');
        return { k: 'call', name: tk.v + '.' + method, args };
      }
      if (tk.v === 'false') return { k: 'bool', v: false };
      if (tk.v === 'keeper' && !isOp('(')) return { k: 'num', v: 9 };
      if (isOp('(')) {
        next();
        const args = [];
        if (!isOp(')')) {
          args.push(expr());
          while (isOp(',')) { next(); args.push(expr()); }
        }
        expectOp(')');
        return { k: 'call', name: tk.v, args };
      }
      return { k: 'var', name: tk.v };
    }
    throw new Error('MAAT syntax: unexpected ' + tk.v);
  }

  const body = [];
  while (peek().t !== 'eof') body.push(statement());
  return body;
}

const CIRCUIT = [1, 2, 4, 8, 7, 5];
function digitalRoot(n) { n = Math.abs(Math.trunc(n)); return n === 0 ? 0 : ((n - 1) % 9) + 1; }

const BUILTINS = {
  fib(n) { let a = 0, b = 1; for (let i = 0; i < n; i++) { const t = a + b; a = b; b = t; } return a; },
  root: digitalRoot,
  vortex() { return CIRCUIT.join('-'); },
  circuit() { return CIRCUIT.join('-'); },
  flip9(n) { return digitalRoot(n * 2); }, // 3 -> 6 -> 3, never 9 from the flip
  keeper() { return 9; },
  sequence() { return 'lattice -> quiet -> light -> image -> window -> return'; },
  gate() { return 'Gate One: printed YBCO superconductivity at 77 K with controls, publish pass or fail'; },
  subsystems() { return 'lattice chip, cryostat, acoustic ring, black-noise electronics, photon optics, resonance control, BCI, interlocks, observer station'; },
  travel(era) { return 'lattice -> quiet -> light -> image -> window -> ' + era + ' -> return'; },
};

// ---- Rodin one core + Photon Scanner, inside the MAAT code ----
let _rodinCore = null, _photon = null, _lastSpad = null;
function rodinCore() {
  if (_rodinCore) return _rodinCore;
  let lib = null;
  if (typeof module !== 'undefined' && typeof require !== 'undefined') {
    try { lib = require('./rodin-core.js'); } catch (e) {}
  }
  if (!lib && typeof self !== 'undefined' && self.RodinCore) lib = self.RodinCore;
  if (!lib && typeof globalThis !== 'undefined' && globalThis.RodinCore) lib = globalThis.RodinCore;
  if (!lib) throw new Error('MAAT rodin: duat/rodin-core.js not loaded');
  _rodinCore = lib.core();
  if (!_rodinCore.online) _rodinCore.boot();
  return _rodinCore;
}
function photonLib() {
  if (_photon) return _photon;
  let lib = null;
  if (typeof module !== 'undefined' && typeof require !== 'undefined') {
    try { lib = require('./photon-core.js'); } catch (e) {}
  }
  if (!lib && typeof self !== 'undefined' && self.PhotonCore) lib = self.PhotonCore;
  if (!lib && typeof globalThis !== 'undefined' && globalThis.PhotonCore) lib = globalThis.PhotonCore;
  if (!lib) throw new Error('MAAT photon: duat/photon-core.js not loaded');
  _photon = lib;
  return _photon;
}
const r2 = n => Math.round(n * 100) / 100;
const RODIN_BUILTINS = {
  'rodin.boot': () => rodinCore().boot().map(r => r.subsystem + (r.online ? ' online' : ' OFFLINE')).join(', '),
  'rodin.online': () => rodinCore().online ? 1 : 0,
  'rodin.cpu': prog => {
    const r = rodinCore().cpu.run(String(prog).replace(/\\n/g, '\n'));
    return 'R0=' + r.regs[0] + ' R1=' + r.regs[1] + ' R2=' + r.regs[2] + ' R3=' + r.regs[3] + ' steps=' + r.steps;
  },
  'rodin.gpu': (name, tiles) => {
    const order = [];
    rodinCore().gpu.dispatch(String(name || 'maat-kernel'), tiles || 6, (t, sector) => { order.push(sector); return sector; });
    return order.join('-');
  },
  'rodin.store': (key, value) => {
    const r = rodinCore().storage.writeFile(String(key), String(value));
    return 'stored ' + r.name + ' ' + r.size + 'B checksum ' + r.checksum;
  },
  'rodin.load': key => {
    const f = rodinCore().storage.readFile(String(key));
    return f ? f.text : 'not found';
  },
  'rodin.files': () => rodinCore().storage.list().map(f => f.name).join(', ') || 'empty',
  'rodin.ram': (addr, value) => {
    if (value === undefined) return rodinCore().ram.readWord(addr | 0);
    rodinCore().ram.writeWord(addr | 0, value | 0);
    return rodinCore().ram.readWord(addr | 0);
  },
  'rodin.cache': () => Math.round(rodinCore().ram.stats().hitRate * 100) + '% cache hits',
  'rodin.clock': () => rodinCore().clock.cycles,
  'rodin.power': () => r2(rodinCore().power.watts) + 'W model',
  'rodin.temp': () => Math.round(rodinCore().power.tempC) + 'C model',
  'rodin.sectors': () => CIRCUIT.join('-'),
  'rodin.keeper': () => rodinCore().keeperChecksum(),
  'rodin.flip': () => rodinCore().flip,
  'rodin.ops': () => rodinCore().gpu.stats().ops,
  'rodin.qudit': () => rodinCore().qudit.map(v => r2(v * v)).join(' '),
  'rodin.bus': (from, to, msg) => {
    let got = null;
    rodinCore().bus.on(to | 0, m => { got = m; return { delivered: true }; });
    rodinCore().bus.send(from | 0, to | 0, String(msg));
    return 'bus ' + rodinCore().bus.lastRoute.join('-') + ' delivered ' + got;
  },
  'rodin.storage': () => { const s = rodinCore().storage.stats(); return s.usedBlocks + '/' + s.totalBlocks + ' blocks, ' + s.files + ' files'; },
};
const PHOTON_BUILTINS = {
  'photon.scan': n => {
    const P = photonLib();
    _lastSpad = P.spadSimulate({ photons: n || 4000, seed: 42 });
    rodinCore().io.sensorIn(_lastSpad.times.slice(0, 100));
    const g = P.spadGate(_lastSpad.times, 38.5, 41.5);
    return 'SPAD ' + _lastSpad.times.length + ' photons, gated ' + Math.round(g.fraction * 100) + '% in 38.5-41.5ns, dark ' + _lastSpad.darkCount;
  },
  'photon.timestamps': n => {
    const P = photonLib();
    _lastSpad = P.spadSimulate({ photons: n || 4000, seed: 42 });
    const st = P.spadStats(_lastSpad.times);
    return 'timestamps n=' + st.count + ' median ' + r2(st.median) + 'ns mean ' + r2(st.mean) + 'ns';
  },
  'photon.gate': (lo, hi) => {
    const P = photonLib();
    if (!_lastSpad) _lastSpad = P.spadSimulate({ photons: 4000, seed: 42 });
    const g = P.spadGate(_lastSpad.times, lo, hi);
    return 'gate ' + lo + '-' + hi + 'ns: ' + g.inside + ' in, ' + g.outside + ' out (' + Math.round(g.fraction * 100) + '%)';
  },
  'photon.count': n => {
    const pc = photonLib().photonCounting({ photons: n || 20000, seed: 7 });
    return 'energy bins 20-40/40-60/60-80/80-110keV: ' + pc.bins.join('/');
  },
  'photon.denoise': () => {
    const P = photonLib(), clean = P.phantomImage(96, 96);
    const pipe = P.denoisePipeline(clean, 96, 96, { sigma: 0.09, seed: 99 });
    return 'denoise PSNR ' + r2(pipe.psnrNoisy) + ' -> ' + r2(pipe.psnrDenoised) + ' dB';
  },
  'photon.sharpen': () => {
    const P = photonLib(), clean = P.phantomImage(96, 96);
    const pipe = P.denoisePipeline(clean, 96, 96, { sigma: 0.09, seed: 99 });
    return 'denoise+sharpen PSNR ' + r2(pipe.psnrSharpened) + ' dB (noisy ' + r2(pipe.psnrNoisy) + ')';
  },
  'photon.sources': () => {
    const P = photonLib(), sf = P.starField(128, 128, 5, 14);
    const det = P.detectSources(sf.image, 128, 128, 6);
    return det.sources.length + ' sources detected, brightest flux ' + Math.round(Math.max(...det.sources.map(s => s.flux)));
  },
  'photon.photometry': () => {
    const P = photonLib(), sf = P.starField(128, 128, 5, 14);
    const det = P.detectSources(sf.image, 128, 128, 6);
    const s = det.sources[0];
    return 'photometry top source x=' + s.x + ' y=' + s.y + ' flux=' + r2(s.flux) + ' snr=' + r2(s.snr);
  },
  'photon.gamma': () => {
    const P = photonLib(), ga = P.gammaAnalysis(P.gammaEvents({ events: 9000, seed: 11 }), 60, 36);
    return 'gamma peaks keV: ' + ga.peaks.map(p => p.energyKeV).join(', ');
  },
  'photon.ct': () => {
    const ct = photonLib().microCT(64, 60);
    return 'micro-CT sinogram ' + ct.angles + ' angles, reconstruction correlation ' + r2(ct.correlation);
  },
  'photon.reconstruct': () => PHOTON_BUILTINS['photon.ct'](),
  'photon.qmap': () => {
    const pts = photonLib().qMap({ points: 900, seed: 3 });
    const qs = pts.map(p => p.qMag);
    return 'q-space ' + pts.length + ' points, |q| ' + r2(Math.min(...qs)) + ' to ' + r2(Math.max(...qs));
  },
  'photon.photonmap': () => {
    const pm = photonLib().photonMap({ photons: 30000, seed: 21 });
    return 'photon mapping ' + pm.photons + ' photons, max density ' + Math.round(pm.maxDensity);
  },
  'photon.volume': () => {
    const P = photonLib(), vol = P.syntheticVolume(40);
    const seg = P.segmentThreshold(P.volumeSlice(vol, 'xy', 20), 0.6);
    return 'volume 40^3, bright segment ' + seg.pixels + ' px (' + r2(seg.fraction * 100) + '%)';
  },
  'photon.measure': () => 'distance (0,0)-(30,40) = ' + photonLib().measureDistance({ x: 0, y: 0 }, { x: 30, y: 40 }, 0.5) + 'mm',
  'photon.deepspace': (text, photons) => {
    const link = photonLib().ppmLink({ text: String(text || 'BLACK STAR'), photonsPerPulse: photons || 14, seed: 23 });
    return 'deep-space PPM rx "' + link.receivedText + '" BER ' + link.ber;
  },
  'photon.nn': () => {
    const nn = photonLib().trainTinyNN({ seed: 41, epochs: 260, photonsPerSample: 24 });
    return 'single-photon NN accuracy ' + Math.round(nn.accuracy * 100) + '% (' + nn.correct + '/' + nn.total + ')';
  },
  'photon.report': () => {
    const core = rodinCore(), gpu = core.gpu.stats();
    const text = 'Photon Scanner report: rodin ops ' + gpu.ops + ', kernels ' + gpu.kernelRuns +
      ', keeper ' + core.keeperChecksum() + ', sectors ' + CIRCUIT.join('-') + ', clock ' + core.clock.cycles + ' cycles';
    core.storage.writeFile('photon-report.txt', text);
    return text + ' [stored photon-report.txt]';
  },
};
let _binary = null, _quantum = null, _lastQuantum = null;
function binaryLib() {
  if (_binary) return _binary;
  let lib = null;
  if (typeof module !== 'undefined' && typeof require !== 'undefined') {
    try { lib = require('./maat-binary.js'); } catch (e) {}
  }
  if (!lib && typeof self !== 'undefined' && self.MaatBinary) lib = self.MaatBinary;
  if (!lib && typeof globalThis !== 'undefined' && globalThis.MaatBinary) lib = globalThis.MaatBinary;
  if (!lib) throw new Error('MAAT binary: duat/maat-binary.js not loaded');
  _binary = lib; return _binary;
}
function quantumLib() {
  if (_quantum) return _quantum;
  let lib = null;
  if (typeof module !== 'undefined' && typeof require !== 'undefined') {
    try { lib = require('./maat-quantum.js'); } catch (e) {}
  }
  if (!lib && typeof self !== 'undefined' && self.MaatQuantum) lib = self.MaatQuantum;
  if (!lib && typeof globalThis !== 'undefined' && globalThis.MaatQuantum) lib = globalThis.MaatQuantum;
  if (!lib) throw new Error('MAAT quantum: duat/maat-quantum.js not loaded');
  _quantum = lib; return _quantum;
}
function hostCall(name, args) {
  if (MC_BUILTINS[name]) return MC_BUILTINS[name](...args);
  if (RODIN_BUILTINS[name]) return RODIN_BUILTINS[name](...args);
  if (PHOTON_BUILTINS[name]) return PHOTON_BUILTINS[name](...args);
  if (BUILTINS[name]) return BUILTINS[name](...args);
  throw new Error('MAAT binary VM: unknown host call ' + name);
}
// MAAT-C memory: alloc/free on Rodin RAM with keeper-9 bounds+checksum safety.
// C would crash/corrupt on out-of-bounds; MAAT-C refuses with a verdict.
const _mcHeap = { next: 2048, blocks: new Map() }; // word-addressed heap in Rodin RAM
function mcBlockFor(addr) {
  for (const [base, block] of _mcHeap.blocks) {
    if (addr >= base && addr < base + block.size) return { base, block };
  }
  return null;
}
function mcChecksum(block) {
  const core = rodinCore();
  let sum = 0;
  for (let i = 0; i < block.size; i++) sum += Math.abs(core.ram.readWord((block.base + i) * 4)) % 997;
  const r = sum % 9;
  return r === 0 ? 9 : r;
}
function mcGuard(addr, op) {
  const found = mcBlockFor(addr);
  if (!found) throw new Error('MAAT-C verdict: ' + op + ' out of bounds at address ' + addr + ' - refused, memory safe, keeper 9');
  if (found.block.freed) throw new Error('MAAT-C verdict: ' + op + ' use-after-free at address ' + addr + ' - refused, memory safe, keeper 9');
  if (mcChecksum(found.block) !== found.block.checksum)
    throw new Error('MAAT-C verdict: keeper checksum mismatch at address ' + addr + ' - corruption refused');
  return found;
}
const MC_BUILTINS = {
  'mc.alloc': n => {
    const size = Math.max(1, Math.trunc(n));
    const base = _mcHeap.next;
    _mcHeap.next += size + 1; // guard word between blocks
    const block = { base, size, freed: false, values: new Array(size).fill(0), checksum: 9 };
    _mcHeap.blocks.set(base, block);
    const core = rodinCore();
    for (let i = 0; i < size; i++) core.ram.writeWord((base + i) * 4, 0);
    block.checksum = mcChecksum(block);
    return base;
  },
  'mc.free': addr => {
    const block = _mcHeap.blocks.get(addr);
    if (!block) throw new Error('MAAT-C verdict: free of unallocated address ' + addr + ' - refused, keeper 9');
    if (block.freed) throw new Error('MAAT-C verdict: double free at address ' + addr + ' - refused, keeper 9');
    block.freed = true;
    return 'freed ' + block.size + ' words at ' + addr;
  },
  'mc.peek': addr => {
    const { base, block } = mcGuard(Math.trunc(addr), 'read');
    return block.values[Math.trunc(addr) - base];
  },
  'mc.poke': (addr, value) => {
    const a = Math.trunc(addr);
    const { base, block } = mcGuard(a, 'write');
    block.values[a - base] = value;
    rodinCore().ram.writeWord(a * 4, Math.trunc(value));
    block.checksum = mcChecksum(block);
    return value;
  },
  'mc.checksum': addr => mcGuard(Math.trunc(addr), 'checksum').block.checksum,
  'mc.store': (key, value) => {
    const r = rodinCore().storage.writeFile(String(key), String(value));
    return 'stored ' + r.name + ' checksum ' + r.checksum;
  },
  'mc.load': key => {
    const f = rodinCore().storage.readFile(String(key));
    return f ? f.text : 'not found';
  },
  'mc.printf': (fmt, ...args) => {
    let i = 0;
    return String(fmt).replace(/%[dsf]/g, () => String(args[i++] ?? ''));
  },
  'mc.print': x => x,
  'maatc.run': src => {
    let lib = null;
    if (typeof module !== 'undefined' && typeof require !== 'undefined') {
      try { lib = require('./maat-c.js'); } catch (e) {}
    }
    if (!lib && typeof self !== 'undefined' && self.MaatC) lib = self.MaatC;
    if (!lib && typeof globalThis !== 'undefined' && globalThis.MaatC) lib = globalThis.MaatC;
    if (!lib) throw new Error('MAAT-C: duat/maat-c.js not loaded');
    return runMaat(lib.transpile(String(src)).maat).join(', ');
  },
};
const BINARY_BUILTINS = {
  'binary.compile': src => {
    const c = binaryLib().compile(String(src));
    rodinCore().storage.writeFile('program.maat.bin', Array.from(c.bytes));
    return c.byteCount + ' bytes, keeper ' + c.bytes[c.bytes.length - 1] + ', checksum ' + c.bytes[c.bytes.length - 2] + ', hex ' + c.hex.slice(0, 59) + '... [stored program.maat.bin]';
  },
  'binary.hex': src => binaryLib().compile(String(src)).hex,
  'binary.bits': src => binaryLib().compile(String(src)).binaryString,
  'binary.run': src => {
    const B = binaryLib(), c = B.compile(String(src));
    const r = B.run(c.bytes, { host: hostCall, core: rodinCore() });
    return r.output.join(', ') + ' [binary VM on Rodin CPU, ' + r.steps + ' steps, keeper ' + rodinCore().keeperChecksum() + ']';
  },
};
const QUANTUM_BUILTINS = {
  'quantum.compile': src => {
    const c = quantumLib().compile(String(src || 'circuit { print n; } flip { print n; } print keeper;'));
    return c.gateCount + ' gates: ' + c.gates.map(g => g.gate).join(' -> ');
  },
  'quantum.run': src => {
    _lastQuantum = quantumLib().run(String(src || 'mark; circuit { print n; } print keeper;'));
    return 'qudit probs ' + _lastQuantum.probabilities.map(p => Math.round(p * 1000) / 1000).join(' ') +
      ' sum ' + Math.round(_lastQuantum.probSum * 1000) / 1000 + ' keeper ' + rodinCore().keeperChecksum();
  },
  'quantum.measure': () => {
    if (!_lastQuantum) QUANTUM_BUILTINS['quantum.run']();
    return 'measured level ' + _lastQuantum.measurement.level + ' p=' + Math.round(_lastQuantum.measurement.probability * 1000) / 1000;
  },
  'quantum.qasm': src => quantumLib().compile(String(src || 'circuit { print n; } flip { print n; } print keeper;')).qasm,
};
const THREE_WAYS_EXAMPLE = [
  '# Same MAAT program, three execution paths',
  'let x = 6;',
  'circuit { print n; }',
  'flip { print n; }',
  'print x * 7;',
  'print keeper;',
].join('\n');
const PHOTON_EXAMPLE = [
  '# Photon Scanner + Rodin one core, all in MAAT code',
  'print rodin.boot();',
  'print photon.scan(4000);',
  'print photon.timestamps(4000);',
  'print photon.gate(38.5, 41.5);',
  'print photon.count(20000);',
  'print photon.denoise();',
  'print photon.sources();',
  'print photon.gamma();',
  'print photon.ct();',
  'print photon.qmap();',
  'print photon.volume();',
  'print photon.deepspace("BLACK STAR", 14);',
  'print rodin.store("scan-result", "photon scan complete, keeper 9");',
  'print rodin.load("scan-result");',
  'print rodin.gpu("maat-kernel", 6);',
  'print rodin.keeper();',
  'print photon.report();',
].join('\n');

function runMaat(src) {
  const out = [];
  let steps = 0;
  const MAX_STEPS = 100000;
  const RETURN = Symbol('return'), BREAK = Symbol('break'), CONTINUE = Symbol('continue');

  function makeEnv(parent) { return { vars: Object.create(null), fns: Object.create(null), parent }; }
  function lookupVar(env, name) {
    for (let e = env; e; e = e.parent) if (name in e.vars) return e.vars[name];
    throw new Error('MAAT: unknown name ' + name);
  }
  function setVar(env, name, value) {
    for (let e = env; e; e = e.parent) if (name in e.vars) { e.vars[name] = value; return; }
    env.vars[name] = value;
  }
  function lookupFn(env, name) {
    for (let e = env; e; e = e.parent) if (name in e.fns) return e.fns[name];
    return null;
  }

  const marks = [];
  function snapshot(env) {
    const chain = [];
    for (let e = env; e; e = e.parent) chain.push({ env: e, vars: Object.assign({}, e.vars) });
    return chain;
  }
  function restore(chain) {
    for (const item of chain) item.env.vars = Object.assign({}, item.vars);
  }

  function evalExpr(node, env) {
    if (++steps > MAX_STEPS) throw new Error('MAAT: step limit — loop ran too long');
    switch (node.k) {
      case 'num': case 'str': case 'bool': return node.v;
      case 'var': return lookupVar(env, node.name);
      case 'neg': return -evalExpr(node.v, env);
      case 'not': return !evalExpr(node.v, env);
      case 'bin': {
        if (node.op === '&&') return !!evalExpr(node.l, env) && !!evalExpr(node.r, env);
        if (node.op === '||') return !!evalExpr(node.l, env) || !!evalExpr(node.r, env);
        const l = evalExpr(node.l, env), r = evalExpr(node.r, env);
        switch (node.op) {
          case '+': return l + r;
          case '-': return l - r;
          case '*': return l * r;
          case '/': return l / r;
          case '%': return l % r;
          case '==': return l === r;
          case '!=': return l !== r;
          case '<': return l < r;
          case '<=': return l <= r;
          case '>': return l > r;
          case '>=': return l >= r;
        }
        throw new Error('MAAT: bad operator ' + node.op);
      }
      case 'call': {
        const args = node.args.map(a => evalExpr(a, env));
        const fn = lookupFn(env, node.name);
        if (fn) {
          if (args.length !== fn.params.length)
            throw new Error('MAAT: ' + node.name + ' takes ' + fn.params.length + ' argument(s), got ' + args.length);
          const local = makeEnv(fn.env);
          fn.params.forEach((param, i) => { local.vars[param] = args[i]; });
          try {
            execBlock(fn.body, local);
          } catch (e) {
            if (e && e.signal === RETURN) return e.value;
            throw e;
          }
          return null;
        }
        if (MC_BUILTINS[node.name]) return MC_BUILTINS[node.name](...args);
        if (BINARY_BUILTINS[node.name]) return BINARY_BUILTINS[node.name](...args);
        if (QUANTUM_BUILTINS[node.name]) return QUANTUM_BUILTINS[node.name](...args);
        if (RODIN_BUILTINS[node.name]) return RODIN_BUILTINS[node.name](...args);
        if (PHOTON_BUILTINS[node.name]) return PHOTON_BUILTINS[node.name](...args);
        if (BUILTINS[node.name]) return BUILTINS[node.name](...args);
        throw new Error('MAAT: unknown function ' + node.name);
      }
    }
    throw new Error('MAAT: bad expression ' + node.k);
  }

  function execBlock(body, env) {
    for (const stmt of body) exec(stmt, env);
  }

  function exec(node, env) {
    if (++steps > MAX_STEPS) throw new Error('MAAT: step limit — loop ran too long');
    switch (node.k) {
      case 'let': env.vars[node.name] = evalExpr(node.value, env); return;
      case 'set': setVar(env, node.name, evalExpr(node.value, env)); return;
      case 'fn': env.fns[node.name] = { params: node.params, body: node.body, env }; return;
      case 'print': out.push(evalExpr(node.value, env)); return;
      case 'expr': evalExpr(node.value, env); return;
      case 'return': throw { signal: RETURN, value: node.value ? evalExpr(node.value, env) : null };
      case 'break': throw { signal: BREAK };
      case 'continue': throw { signal: CONTINUE };
      case 'if':
        if (evalExpr(node.cond, env)) execBlock(node.then, makeEnv(env));
        else if (node.els) execBlock(node.els, makeEnv(env));
        return;
      case 'while':
        while (evalExpr(node.cond, env)) {
          try { execBlock(node.body, makeEnv(env)); }
          catch (e) {
            if (e && e.signal === BREAK) break;
            if (e && e.signal === CONTINUE) continue;
            throw e;
          }
        }
        return;
      case 'for': {
        const from = evalExpr(node.from, env), to = evalExpr(node.to, env);
        const step = from <= to ? 1 : -1;
        for (let i = from; step > 0 ? i <= to : i >= to; i += step) {
          const local = makeEnv(env);
          local.vars[node.name] = i;
          try { execBlock(node.body, local); }
          catch (e) {
            if (e && e.signal === BREAK) break;
            if (e && e.signal === CONTINUE) continue;
            throw e;
          }
        }
        return;
      }
      case 'loop': {
        const count = evalExpr(node.count, env);
        for (let i = 0; i < count; i++) {
          const local = makeEnv(env);
          local.vars.i = i;
          try { execBlock(node.body, local); }
          catch (e) {
            if (e && e.signal === BREAK) break;
            if (e && e.signal === CONTINUE) continue;
            throw e;
          }
        }
        return;
      }
      case 'circuit':
        for (const n of CIRCUIT) {
          const local = makeEnv(env);
          local.vars.n = n;
          try { execBlock(node.body, local); }
          catch (e) {
            if (e && e.signal === BREAK) break;
            if (e && e.signal === CONTINUE) continue;
            throw e;
          }
        }
        return;
      case 'mark': marks.push(snapshot(env)); return;
      case 'rewind': {
        if (!marks.length) throw new Error('MAAT: rewind with no mark — nothing to return to');
        restore(marks[marks.length - 1]);
        return;
      }
      case 'timeline': {
        const before = snapshot(env);
        try { execBlock(node.body, makeEnv(env)); }
        finally { restore(before); }
        return;
      }
      case 'flip':
        for (const n of [3, 6]) {
          const local = makeEnv(env);
          local.vars.n = n;
          try { execBlock(node.body, local); }
          catch (e) {
            if (e && e.signal === BREAK) break;
            if (e && e.signal === CONTINUE) continue;
            throw e;
          }
        }
        return;
    }
    throw new Error('MAAT: bad statement ' + node.k);
  }

  try {
    execBlock(parse(src), makeEnv(null));
  } catch (e) {
    if (e && e.signal === RETURN) throw new Error('MAAT: return outside a function');
    if (e && (e.signal === BREAK || e.signal === CONTINUE)) throw new Error('MAAT: break/continue outside a loop');
    throw e;
  }
  return out;
}

// Backwards-compatible names.
const runMaat2 = runMaat;
const parseMaatLang = parse;

if (typeof module !== 'undefined') module.exports = { lex, parseMaatLang, runMaat, runMaat2, CIRCUIT, PHOTON_EXAMPLE, THREE_WAYS_EXAMPLE, rodinCore, RODIN_BUILTINS, PHOTON_BUILTINS, BINARY_BUILTINS, QUANTUM_BUILTINS, MC_BUILTINS, hostCall };
