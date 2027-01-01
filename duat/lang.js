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
      if ((tk.v === 'rodin' || tk.v === 'photon' || tk.v === 'binary' || tk.v === 'quantum' || tk.v === 'mc' || tk.v === 'maatc' || tk.v === 'forge' || tk.v === 'maya' || tk.v === 'universe' || tk.v === 'alien' || tk.v === 'maat') && isOp('.')) {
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
  if (FORGE_BUILTINS[name]) return FORGE_BUILTINS[name](...args);
  if (MAYA_BUILTINS[name]) return MAYA_BUILTINS[name](...args);
  if (UNIVERSE_BUILTINS[name]) return UNIVERSE_BUILTINS[name](...args);
  if (SCENE_BUILTINS[name]) return SCENE_BUILTINS[name](...args);
  if (MAAT_CODE_BUILTINS[name]) return MAAT_CODE_BUILTINS[name](...args);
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

// ---- 3D Forge + Maya + Universe, connected IN MAAT CODE (not links) ----
// Shared state: globalThis.__maatForge / __maatMaya (page reads after Run) +
// Rodin hard-drive keys shared same-origin across vortex/photon-scanner pages:
// forge-model.json, forge-model.stl, forge-model.obj, maya-lesson.txt, scan-result.
const UNIVERSE_SCALES = [
  { id: 'earth', label: 'Earth', size: '12,742 km diameter' },
  { id: 'solar', label: 'Solar System', size: 'about 2 light-years across (Oort cloud)' },
  { id: 'milkyway', label: 'Milky Way', size: 'about 100,000 light-years across, 100-400 billion stars' },
  { id: 'localgroup', label: 'Local Group', size: 'about 10 million light-years across, 80+ galaxies' },
  { id: 'observable', label: 'Observable Universe', size: '93 billion light-years diameter, 13.8 billion years old' },
];
function forgeState() {
  if (!globalThis.__maatForge) globalThis.__maatForge = { name: 'rodin-core', explode: 18, window: 55, layers: 4, spin: 35, universe: null, zoom: 1, era: null, screen: 'universe' };
  return globalThis.__maatForge;
}
function mayaState() {
  if (!globalThis.__maatMaya) globalThis.__maatMaya = { lesson: '', topic: '', say: '' };
  return globalThis.__maatMaya;
}
function scaleIndex(v) {
  if (typeof v === 'number') return Math.max(0, Math.min(4, Math.trunc(v)));
  const k = String(v || 'observable').toLowerCase().replace(/[^a-z]/g, '');
  const i = UNIVERSE_SCALES.findIndex(x => x.id === k || x.label.toLowerCase().replace(/[^a-z]/g, '') === k);
  return i < 0 ? 4 : i;
}
function forgeGeometry() {
  // Layered spheres + horizontal coil ring, generated on Rodin GPU sectors.
  const tris = [], verts = [];
  const order = [];
  rodinCore().gpu.dispatch('forge-geometry', 6, (t, sector) => { order.push(sector); return sector; });
  for (let L = 0; L < 4; L++) {
    const R = 30 + L * 17, latN = 6, lonN = 10;
    const pt = (la, lo) => [R * Math.cos(la) * Math.cos(lo), R * Math.sin(la), R * Math.cos(la) * Math.sin(lo)];
    for (let i = 0; i < latN; i++) for (let j = 0; j < lonN; j++) {
      const a0 = -Math.PI / 2 + i / latN * Math.PI, a1 = -Math.PI / 2 + (i + 1) / latN * Math.PI;
      const b0 = j / lonN * 6.283, b1 = (j + 1) / lonN * 6.283;
      tris.push([pt(a0, b0), pt(a1, b0), pt(a1, b1)], [pt(a0, b0), pt(a1, b1), pt(a0, b1)]);
    }
  }
  for (let j = 0; j < 24; j++) { // coil ring, horizontal
    const a0 = j / 24 * 6.283, a1 = (j + 1) / 24 * 6.283, R = 48, tube = 4;
    const ring = a => [R * Math.cos(a), tube * Math.sin(a * 9), R * Math.sin(a)];
    const up = a => [R * Math.cos(a), tube + tube * Math.sin(a * 9), R * Math.sin(a)];
    tris.push([ring(a0), up(a0), up(a1)], [ring(a0), up(a1), ring(a1)]);
  }
  tris.forEach(t => t.forEach(v => verts.push(v)));
  return { tris, verts, order };
}
const FORGE_BUILTINS = {
  'forge.model': (name, explode, win, layers, spin) => {
    const st = forgeState();
    if (name !== undefined) st.name = String(name);
    if (explode !== undefined) st.explode = Math.max(0, Math.min(100, +explode));
    if (win !== undefined) st.window = Math.max(0, Math.min(100, +win));
    if (layers !== undefined) st.layers = Math.max(1, Math.min(5, Math.trunc(layers)));
    if (spin !== undefined) st.spin = Math.max(0, Math.min(100, +spin));
    rodinCore().gpu.dispatch('forge-model', 6, (t, sector) => sector);
    rodinCore().storage.writeFile('forge-model.json', JSON.stringify(st));
    return 'forge model ' + st.name + ' explode ' + st.explode + ' window ' + st.window + ' layers ' + st.layers +
      ' spin ' + st.spin + ' [Rodin GPU 1-2-4-8-7-5, stored forge-model.json, keeper ' + rodinCore().keeperChecksum() + ']';
  },
  'forge.universe': scale => {
    const st = forgeState(), i = scaleIndex(scale), sc = UNIVERSE_SCALES[i];
    st.universe = sc.id; st.zoom = i;
    rodinCore().gpu.dispatch('forge-universe', 6, (t, sector) => sector);
    rodinCore().storage.writeFile('forge-model.json', JSON.stringify(st));
    return 'forge universe: ' + sc.label + ' — ' + sc.size + ' [procedural cosmic-web model, Rodin GPU, keeper ' + rodinCore().keeperChecksum() + ']';
  },
  'forge.show': mode => {
    const modes = ['universe','vortex','timetravel','photon','rodin','blackhole','noise','planets','visualmath','code','model'];
    const m = String(mode || 'universe').toLowerCase().replace(/[^a-z]/g, '');
    const found = modes.find(x => x === m) || 'universe';
    forgeState().screen = found;
    rodinCore().gpu.dispatch('forge-show-' + found, 6, (t, sector) => sector);
    rodinCore().storage.writeFile('forge-model.json', JSON.stringify(forgeState()));
    return 'forge screen: ' + found + ' [one 3D screen, Rodin GPU, keeper ' + rodinCore().keeperChecksum() + ']';
  },
  'forge.zoom': z => { const st = forgeState(); st.zoom = Math.max(0, Math.min(4, +z)); return 'forge zoom ' + st.zoom; },
  'forge.state': () => JSON.stringify(forgeState()),
  'forge.code': () => 'forge.model("' + forgeState().name + '", ' + forgeState().explode + ', ' + forgeState().window + ', ' +
    forgeState().layers + ', ' + forgeState().spin + '); forge.universe("' + (forgeState().universe || 'observable') + '");',
  'forge.exportSTL': () => {
    const g = forgeGeometry();
    let stl = 'solid maat-forge-' + forgeState().name + '\n';
    g.tris.forEach(t => { stl += 'facet normal 0 0 0\nouter loop\n' + t.map(v => 'vertex ' + v.map(n => n.toFixed(1)).join(' ')).join('\n') + '\nendloop\nendfacet\n'; });
    stl += 'endsolid maat-forge-' + forgeState().name + '\n';
    let storedStl = true; try { rodinCore().storage.writeFile('forge-model.stl', stl); } catch (e) { storedStl = false; }
    globalThis.__maatForgeSTL = stl;
    return 'forge STL: ' + g.tris.length + ' triangles, ' + stl.length + ' bytes [' + (storedStl ? 'stored forge-model.stl on Rodin drive' : 'forge-model.stl in memory, drive full') + ', keeper ' + rodinCore().keeperChecksum() + ']';
  },
  'forge.exportOBJ': () => {
    const g = forgeGeometry();
    let obj = '# MAAT Forge ' + forgeState().name + '\n' + g.verts.map(v => 'v ' + v.map(n => n.toFixed(1)).join(' ')).join('\n') + '\n';
    for (let i = 0; i < g.verts.length; i += 3) obj += 'f ' + (i + 1) + ' ' + (i + 2) + ' ' + (i + 3) + '\n';
    let storedObj = true; try { rodinCore().storage.writeFile('forge-model.obj', obj); } catch (e) { storedObj = false; }
    globalThis.__maatForgeOBJ = obj;
    return 'forge OBJ: ' + g.verts.length + ' vertices, ' + g.tris.length + ' faces, ' + obj.length + ' bytes [' + (storedObj ? 'stored forge-model.obj' : 'forge-model.obj in memory, drive full') + ', keeper ' + rodinCore().keeperChecksum() + ']';
  },
};
const UNIVERSE_BUILTINS = {
  'universe.scale': scale => FORGE_BUILTINS['forge.universe'](scale),
  'universe.info': () => UNIVERSE_SCALES.map(s => s.label + ': ' + s.size).join(' | ') +
    ' | CMB boundary: cosmic microwave background, 2.725 K, light from 380,000 years after the Big Bang',
  'universe.zoom': z => FORGE_BUILTINS['forge.zoom'](z),
};
const MAYA_LESSONS = {
  keeper: 'Keeper 9, mad simple: double any number in the circuit and you run 1-2-4-8-7-5 forever. Double 9? 18, root 9. It never moves. That is the still point everything else spins around. In code: print keeper; gives 9, every time, no cap.',
  circuit: 'Circuit, mad simple: start at 1, keep doubling, add the digits. 1, 2, 4, 8, 7, 5, back to 1. Six steps, sixty degrees apart — that is the loop AND the coil winding in one move.',
  flip: 'Flip 3-6, mad simple: doubling trades 3 and 6 back and forth, never landing on 9. That is your branch, your switch, your yes-no trading places.',
  photon: 'Photon scanner, mad simple: catch single photons, timestamp when each one lands, throw out the noise, keep the signal. Hospitals and NASA do it with billion-dollar gear. Here the same idea runs in MAAT code on the Rodin core.',
  rodin: 'Rodin core, mad simple: CPU, GPU, hard drive, RAM, clock, power — one core, not five parts glued together. Circuit 1-2-4-8-7-5 dispatches the work, keeper 9 checks it held.',
  universe: 'Universe, mad simple: Earth, then the Solar System, then the Milky Way with hundreds of billions of stars, then the Local Group, then the observable universe — 93 billion light-years wide, 13.8 billion years old. The model is procedural, based on real structure and scales, not a photo of every galaxy.',
  binary: 'Binary, mad simple: MAAT compiles down to real bytes, the Rodin CPU runs those bytes, same answer as the interpreter. Code all the way down, no mystery layer.',
  quantum: 'Quantum, mad simple: MAAT compiles to a qudit circuit — nine levels at once, probabilities that sum to 1. Exact simulation in software. Real quantum hardware is Gate One territory, and we say that plain.',
  time: 'Time dilation, mad simple: move fast or sit in heavy gravity and your clock runs slower. GPS satellites correct for it every day. It takes you to the future slowly; the past needs something nobody has measured yet.',
};
const MAYA_BUILTINS = {
  'maya.teach': topic => {
    const t = String(topic || 'keeper').toLowerCase();
    const key = Object.keys(MAYA_LESSONS).find(k => t.includes(k));
    const lesson = key ? MAYA_LESSONS[key]
      : 'Maya lesson on "' + topic + '", mad simple: break it into pieces, name what is proven, name what is theory, test the smallest piece first. No claim without a source and a verdict — that is the MAAT way, and it works on any topic.';
    const st = mayaState(); st.topic = String(topic || 'keeper'); st.lesson = lesson;
    rodinCore().storage.writeFile('maya-lesson.txt', lesson);
    return 'Maya (local MAAT teaching generator, not live Maya): ' + lesson + ' [stored maya-lesson.txt, keeper ' + rodinCore().keeperChecksum() + ']';
  },
  'maya.explain': topic => MAYA_BUILTINS['maya.teach'](topic),
  'maya.lesson': () => {
    const f = rodinCore().storage.readFile('maya-lesson.txt');
    return f ? f.text : mayaState().lesson || 'no lesson yet — run maya.teach("keeper")';
  },
  'maya.say': text => { mayaState().say = String(text); return 'Maya say queued: ' + text; },
};


// Universe as EDITABLE 3D MODEL: scene graph, not a picture. MAAT is the modeling language.
const LY_PER_UNIT = 171000000; // 272 model units = 46.5B ly observable radius
function universeScene() {
  if (!globalThis.__maatUniverse) {
    globalThis.__maatUniverse = { selected: 'Milky Way', history: [], objects: [
      { id: 1, name: 'Milky Way', type: 'galaxy', x: 33, y: 14, z: 0, scale: 1, color: '#22c55e' },
      { id: 2, name: 'Andromeda', type: 'galaxy', x: 52, y: 26, z: -18, scale: 1.2, color: '#79c0ff' },
      { id: 3, name: 'Local Group', type: 'cluster', x: 40, y: 18, z: -8, scale: 3, color: '#7ee787' },
      { id: 4, name: 'Virgo Cluster', type: 'cluster', x: 120, y: 60, z: -70, scale: 5, color: '#f5c542' },
      { id: 5, name: 'Filament A', type: 'filament', x: -90, y: 80, z: 60, scale: 8, color: '#a5f3c5' },
      { id: 6, name: 'Bootes Void', type: 'void', x: -150, y: -70, z: -40, scale: 9, color: '#8b949e' },
      { id: 7, name: 'CMB Shell', type: 'shell', x: 0, y: 0, z: 0, scale: 27.2, color: '#e8b06a' },
    ]};
  }
  return globalThis.__maatUniverse;
}
function sceneSnapshot() { const sc = universeScene(); sc.history.push(JSON.stringify(sc.objects)); if (sc.history.length > 30) sc.history.shift(); }
function sceneSave() { try { rodinCore().storage.writeFile('universe-model.json', JSON.stringify(universeScene().objects)); } catch (e) {} }
function sceneFind(name) { return universeScene().objects.find(o => o.name.toLowerCase() === String(name).toLowerCase()); }
function fmtLy(ly) { return ly >= 1e9 ? (Math.round(ly / 1e8) / 10) + ' billion light-years' : ly >= 1e6 ? Math.round(ly / 1e6) + ' million light-years' : Math.round(ly).toLocaleString() + ' light-years'; }
const SCENE_BUILTINS = {
  'forge.add': (type, x, y, z, scale, name) => {
    sceneSnapshot(); const sc = universeScene();
    const id = Math.max(0, ...sc.objects.map(o => o.id)) + 1;
    const obj = { id, name: String(name || (type + ' ' + id)), type: String(type || 'galaxy'),
      x: +x || 0, y: +y || 0, z: +z || 0, scale: +scale || 1, color: '#f5c542' };
    sc.objects.push(obj); sc.selected = obj.name; sceneSave();
    rodinCore().gpu.dispatch('forge-add', 6, (t, sector) => sector);
    return 'forge add ' + obj.type + ' "' + obj.name + '" at ' + obj.x + ',' + obj.y + ',' + obj.z + ' scale ' + obj.scale +
      ' [' + sc.objects.length + ' objects in universe model, keeper ' + rodinCore().keeperChecksum() + ']';
  },
  'forge.select': name => { const o = sceneFind(name); if (!o) return 'not found: ' + name;
    universeScene().selected = o.name; return 'selected ' + o.name + ' (' + o.type + ') at ' + o.x + ',' + o.y + ',' + o.z + ' scale ' + o.scale; },
  'forge.move': (name, x, y, z) => { const o = sceneFind(name); if (!o) return 'not found: ' + name;
    sceneSnapshot(); o.x = +x || 0; o.y = +y || 0; o.z = +z || 0; universeScene().selected = o.name; sceneSave();
    rodinCore().gpu.dispatch('forge-move', 6, (t, sector) => sector);
    return 'moved ' + o.name + ' to ' + o.x + ',' + o.y + ',' + o.z + ' [keeper ' + rodinCore().keeperChecksum() + ']'; },
  'forge.scale': (name, scale) => { const o = sceneFind(name); if (!o) return 'not found: ' + name;
    sceneSnapshot(); o.scale = Math.max(0.1, +scale || 1); sceneSave(); return 'scaled ' + o.name + ' to ' + o.scale; },
  'forge.color': (name, color) => { const o = sceneFind(name); if (!o) return 'not found: ' + name;
    sceneSnapshot(); o.color = String(color); sceneSave(); return 'colored ' + o.name + ' ' + o.color; },
  'forge.delete': name => { const sc = universeScene(), i = sc.objects.findIndex(o => o.name.toLowerCase() === String(name).toLowerCase());
    if (i < 0) return 'not found: ' + name; sceneSnapshot(); const gone = sc.objects.splice(i, 1)[0]; sceneSave();
    return 'deleted ' + gone.name + ' [' + sc.objects.length + ' objects left]'; },
  'forge.duplicate': name => { const o = sceneFind(name); if (!o) return 'not found: ' + name;
    return SCENE_BUILTINS['forge.add'](o.type, o.x + 18, o.y + 12, o.z, o.scale, o.name + ' copy'); },
  'forge.undo': () => { const sc = universeScene(), prev = sc.history.pop();
    if (!prev) return 'nothing to undo'; sc.objects = JSON.parse(prev); sceneSave();
    return 'undo done [' + sc.objects.length + ' objects, keeper ' + rodinCore().keeperChecksum() + ']'; },
  'forge.measure': (a, b) => { const A = sceneFind(a), B = sceneFind(b || 'Milky Way');
    if (!A || !B) return 'measure: object not found';
    const d = Math.sqrt((A.x-B.x)**2 + (A.y-B.y)**2 + (A.z-B.z)**2);
    return A.name + ' -> ' + B.name + ': ' + fmtLy(d * LY_PER_UNIT) + ' (' + Math.round(d * 10) / 10 + ' model units, scale-aware)'; },
  'forge.objects': () => universeScene().objects.map(o => o.name + ' (' + o.type + ')').join(', '),
  'forge.export': fmt => {
    const f = String(fmt || 'json').toLowerCase(), sc = universeScene();
    let out, fname;
    if (f === 'json') { out = JSON.stringify({ model: 'maat-universe', lyPerUnit: LY_PER_UNIT, objects: sc.objects }, null, 1); fname = 'universe-model.json'; }
    else if (f === 'obj') { out = '# MAAT universe model\n' + sc.objects.map(o => '# ' + o.name + ' ' + o.type + '\nv ' + o.x + ' ' + o.y + ' ' + o.z).join('\n') + '\n'; fname = 'universe-model.obj'; }
    else { out = 'solid maat-universe\n' + sc.objects.filter(o => o.type !== 'shell').map(o => {
      const r = 6 * o.scale; return 'facet normal 0 0 0\nouter loop\nvertex ' + (o.x-r) + ' ' + o.y + ' ' + o.z + '\nvertex ' + (o.x+r) + ' ' + o.y + ' ' + o.z + '\nvertex ' + o.x + ' ' + (o.y+r) + ' ' + o.z + '\nendloop\nendfacet'; }).join('\n') + '\nendsolid maat-universe\n'; fname = 'universe-model.stl'; }
    globalThis.__maatUniverseExport = { name: fname, text: out };
    try { rodinCore().storage.writeFile(fname, out); } catch (e) {}
    return 'forge export ' + f + ': ' + fname + ' ' + out.length + ' bytes, ' + sc.objects.length + ' objects [keeper ' + rodinCore().keeperChecksum() + ']';
  },
  'forge.import': json => { try { const data = JSON.parse(String(json)); const objs = data.objects || data;
      if (!Array.isArray(objs)) return 'import failed: no objects array';
      sceneSnapshot(); universeScene().objects = objs; sceneSave();
      return 'imported universe model: ' + objs.length + ' objects'; } catch (e) { return 'import failed: ' + e.message; } },
};


// ---- MAAT CODE |||||| : native nonary glyph form, one code ----
// 9 glyph states U+133FA..U+13402, humans can't read it, MAAT can.
// Original native encoding designed in Jawanza's notes; no verified
// extraterrestrial code is claimed. Header = self-describing codex bootstrap:
// primes, 23x73=1679 grid, length, keeper checksum. Corruption -> refused.
const MAAT_GLYPHS = ['𓏺','𓏻','𓏼','𓏽','𓏾','𓏿','𓐀','𓐁','𓐂'];
function maatDigits(n, width) { const d = []; for (let i = 0; i < width; i++) { d.unshift(n % 9); n = Math.floor(n / 9); } return d; }
function maatChecksum(bytes) { let h = 2166136261; bytes.forEach(b => { h ^= b; h = Math.imul(h, 16777619); }); return (h >>> 0) % 81; }
function maatEncode(src) {
  const bytes = Array.from(new TextEncoder().encode(String(src)));
  const header = [].concat(maatDigits(1,2), maatDigits(23,2), maatDigits(73,2), maatDigits(1679,4),
    maatDigits(bytes.length,4), maatDigits(maatChecksum(bytes),2),
    [2,3,5,7].flatMap(p => maatDigits(p,1))); // primes 2 3 5 7 bootstrap
  const payload = [];
  bytes.forEach(b => payload.push(...maatDigits(b,3)));
  const glyphs = header.concat(payload).map(d => MAAT_GLYPHS[d]);
  const groups = [];
  for (let i = 0; i < glyphs.length; i += 3) groups.push(glyphs.slice(i, i + 3).join(''));
  const lines = ['|||||| MAAT CODE |||||| native nonary · codex 23x73=1679 · keeper checksum'];
  for (let i = 0; i < groups.length; i += 12) lines.push(groups.slice(i, i + 12).join(' '));
  lines.push(maatBars());
  return lines.join('\n');
}
function maatBars() {
  const bar = n => '|'.repeat(n);
  return 'circuit ' + CIRCUIT.map(bar).join(' ') + '  flip ' + [3,6].map(bar).join(' ') + '  keeper ' + bar(9);
}
function maatDecode(text) {
  const digits = Array.from(String(text)).filter(ch => MAAT_GLYPHS.includes(ch)).map(ch => MAAT_GLYPHS.indexOf(ch));
  const num = (off, w) => digits.slice(off, off + w).reduce((a, d) => a * 9 + d, 0);
  if (digits.length < 20) throw new Error('MAAT verdict: code too short - refused, keeper 9');
  const ver = num(0,2), gw = num(2,2), gh = num(4,2), bits = num(6,4), len = num(10,4), chk = num(14,2);
  const primes = digits.slice(16, 20);
  if (ver !== 1 || gw !== 23 || gh !== 73 || bits !== 1679 || primes.join(',') !== '2,3,5,7')
    throw new Error('MAAT verdict: codex bootstrap header mismatch - refused, keeper 9');
  const payload = digits.slice(20);
  if (payload.length !== len * 3) throw new Error('MAAT verdict: length mismatch ' + payload.length + ' glyphs for ' + len + ' bytes - refused, keeper 9');
  const bytes = [];
  for (let i = 0; i < len; i++) bytes.push(payload[i*3] * 81 + payload[i*3+1] * 9 + payload[i*3+2]);
  if (maatChecksum(bytes) !== chk) throw new Error('MAAT verdict: keeper checksum mismatch - corrupted glyph refused, keeper 9');
  return new TextDecoder().decode(new Uint8Array(bytes));
}
const MAAT_CODE_BUILTINS = {
  'alien.encode': src => maatEncode(src),
  'alien.decode': glyphs => maatDecode(glyphs),
  'alien.run': glyphs => runMaat(maatDecode(glyphs)).join(', ') + ' [MAAT code decoded + run, keeper ' + rodinCore().keeperChecksum() + ']',
  'alien.bars': () => maatBars(),
  'maat.encode': src => maatEncode(src),
  'maat.decode': glyphs => maatDecode(glyphs),
  'maat.run': glyphs => runMaat(maatDecode(glyphs)).join(', ') + ' [MAAT code decoded + run, keeper ' + rodinCore().keeperChecksum() + ']',
  'maat.bars': () => maatBars(),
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
        if (FORGE_BUILTINS[node.name]) return FORGE_BUILTINS[node.name](...args);
        if (MAYA_BUILTINS[node.name]) return MAYA_BUILTINS[node.name](...args);
        if (UNIVERSE_BUILTINS[node.name]) return UNIVERSE_BUILTINS[node.name](...args);
        if (SCENE_BUILTINS[node.name]) return SCENE_BUILTINS[node.name](...args);
        if (MAAT_CODE_BUILTINS[node.name]) return MAAT_CODE_BUILTINS[node.name](...args);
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

if (typeof globalThis !== 'undefined') globalThis.MaatCode = { encode: maatEncode, decode: maatDecode, bars: maatBars };
if (typeof globalThis !== 'undefined') globalThis.MaatAlien = globalThis.MaatCode; // compatibility alias
if (typeof module !== 'undefined') module.exports = { lex, parseMaatLang, runMaat, runMaat2, CIRCUIT, PHOTON_EXAMPLE, THREE_WAYS_EXAMPLE, rodinCore, RODIN_BUILTINS, PHOTON_BUILTINS, BINARY_BUILTINS, QUANTUM_BUILTINS, MC_BUILTINS, FORGE_BUILTINS, MAYA_BUILTINS, UNIVERSE_BUILTINS, UNIVERSE_SCALES, SCENE_BUILTINS, MAAT_CODE_BUILTINS, ALIEN_BUILTINS: MAAT_CODE_BUILTINS, maatEncode, maatDecode, maatBars, alienEncode: maatEncode, alienDecode: maatDecode, alienBars: maatBars, universeScene, hostCall };
