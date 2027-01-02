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
    const glyphIdx = ['\u{133FA}','\u{133FB}','\u{133FC}','\u{133FD}','\u{133FE}','\u{133FF}','\u{13400}','\u{13401}','\u{13402}'].indexOf(String.fromCodePoint(src.codePointAt(i)));
    if (glyphIdx >= 0) { i += 2; toks.push({ t: 'id', v: 'maatglyph' + glyphIdx }); continue; }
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
    if (/^maatglyph[0-8]$/.test(peek().v)) { const gi = Number(next().v.slice(9)); semi();
      return { k: 'print', value: { k: 'call', name: 'maat.glyph', args: [{ k: 'num', v: gi }] } }; }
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
      if ((tk.v === 'rodin' || tk.v === 'photon' || tk.v === 'binary' || tk.v === 'quantum' || tk.v === 'mc' || tk.v === 'maatc' || tk.v === 'forge' || tk.v === 'maya' || tk.v === 'universe' || tk.v === 'alien' || tk.v === 'maat' || tk.v === 'gate' || tk.v === 'maatbin' || tk.v === 'stdlib') && isOp('.')) {
        next(); // .
        let method = next().v;
        while (isOp('.')) { next(); method += '.' + next().v; }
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
  if (typeof EXTRA_BUILTINS !== 'undefined' && EXTRA_BUILTINS[name]) return EXTRA_BUILTINS[name](...args);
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

// ---- MAAT SIMPLIFY + PACK: MAAT code simplifying itself, maximum density ----
// Jawanza: simpler than all other codes, way more complicated underneath —
// more data stored in the code itself. Measured honestly below (maat.density):
// a MAAT glyph symbol carries 9 states (log2(9) = 3.17 bits of capacity per
// symbol vs 1 bit for binary, 6 for a base64 character), the pack dictionary
// is built from the code itself (self-referencing LZ matches, overlapping =
// recursive/fractal pattern references), and every packed form carries its
// codex header + verdict + keeper checksum inside the code. Raw gzip bytes
// can still be smaller as bytes — the benchmark says so plainly.

function maatGenExpr(e) {
  switch (e.k) {
    case 'num': return e.v === 9 ? 'keeper' : String(e.v);
    case 'str': return '"' + String(e.v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
    case 'bool': return e.v ? 'true' : 'false';
    case 'var': return e.name;
    case 'neg': return '-' + maatGenExpr(e.v);
    case 'not': return '!' + maatGenExpr(e.v);
    case 'bin': return '(' + maatGenExpr(e.l) + e.op + maatGenExpr(e.r) + ')';
    case 'call': return e.name + '(' + e.args.map(maatGenExpr).join(',') + ')';
  }
  throw new Error('MAAT simplify: bad expression ' + e.k);
}
function maatGenStmt(s) {
  switch (s.k) {
    case 'let': return 'let ' + s.name + '=' + maatGenExpr(s.value) + ';';
    case 'set': return s.name + '=' + maatGenExpr(s.value) + ';';
    case 'fn': return 'fn ' + s.name + '(' + s.params.join(',') + '){' + s.body.map(maatGenStmt).join('') + '}';
    case 'print': return 'print ' + maatGenExpr(s.value) + ';';
    case 'expr': return maatGenExpr(s.value) + ';';
    case 'return': return 'return' + (s.value ? ' ' + maatGenExpr(s.value) : '') + ';';
    case 'break': return 'break;';
    case 'continue': return 'continue;';
    case 'if': return 'if(' + maatGenExpr(s.cond) + '){' + s.then.map(maatGenStmt).join('') + '}' +
      (s.els ? 'else{' + s.els.map(maatGenStmt).join('') + '}' : '');
    case 'while': return 'while(' + maatGenExpr(s.cond) + '){' + s.body.map(maatGenStmt).join('') + '}';
    case 'for': return 'for ' + s.name + ' in ' + maatGenExpr(s.from) + '..' + maatGenExpr(s.to) +
      '{' + s.body.map(maatGenStmt).join('') + '}';
    case 'loop': return 'loop ' + maatGenExpr(s.count) + '{' + s.body.map(maatGenStmt).join('') + '}';
    case 'circuit': return 'circuit{' + s.body.map(maatGenStmt).join('') + '}';
    case 'flip': return 'flip{' + s.body.map(maatGenStmt).join('') + '}';
    case 'mark': return 'mark;';
    case 'rewind': return 'rewind;';
    case 'timeline': return 'timeline{' + s.body.map(maatGenStmt).join('') + '}';
  }
  throw new Error('MAAT simplify: bad statement ' + s.k);
}
const maatIsConst = e => e && (e.k === 'num' || e.k === 'str' || e.k === 'bool');
const maatIsPure = e => !!e && (maatIsConst(e) || e.k === 'var' ||
  ((e.k === 'neg' || e.k === 'not') && maatIsPure(e.v)) ||
  (e.k === 'bin' && maatIsPure(e.l) && maatIsPure(e.r)));
function maatFold(e, stats) {
  if (!e) return e;
  if (e.k === 'neg' || e.k === 'not') {
    const v = maatFold(e.v, stats);
    if (maatIsConst(v)) { stats.folded++; return e.k === 'neg' ? { k: 'num', v: -v.v } : { k: 'bool', v: !v.v }; }
    return { k: e.k, v };
  }
  if (e.k === 'call') {
    // rodin.keeper() is the keeper invariant: shorthand.
    if (e.name === 'rodin.keeper' && e.args.length === 0) { stats.shorthand++; return { k: 'num', v: 9 }; }
    return { k: 'call', name: e.name, args: e.args.map(a => maatFold(a, stats)) };
  }
  if (e.k !== 'bin') return e;
  const l = maatFold(e.l, stats), r = maatFold(e.r, stats);
  if (maatIsConst(l) && maatIsConst(r)) {
    try {
      const v = { '+': l.v + r.v, '-': l.v - r.v, '*': l.v * r.v, '/': l.v / r.v, '%': l.v % r.v,
        '==': l.v === r.v, '!=': l.v !== r.v, '<': l.v < r.v, '<=': l.v <= r.v,
        '>': l.v > r.v, '>=': l.v >= r.v, '&&': !!l.v && !!r.v, '||': !!l.v || !!r.v }[e.op];
      if (v !== undefined && !(typeof v === 'number' && !isFinite(v))) {
        stats.folded++;
        return typeof v === 'boolean' ? { k: 'bool', v } : typeof v === 'string' ? { k: 'str', v } : { k: 'num', v };
      }
    } catch (err) { /* keep unfolded */ }
  }
  // Identities, only where the dropped side cannot have side effects.
  const isNum = (x, n) => x.k === 'num' && x.v === n;
  if (e.op === '+' && isNum(r, 0)) { stats.folded++; return l; }
  if (e.op === '+' && isNum(l, 0)) { stats.folded++; return r; }
  if (e.op === '-' && isNum(r, 0)) { stats.folded++; return l; }
  if (e.op === '*' && isNum(r, 1)) { stats.folded++; return l; }
  if (e.op === '*' && isNum(l, 1)) { stats.folded++; return r; }
  if (e.op === '*' && isNum(r, 0) && maatIsPure(l)) { stats.folded++; return { k: 'num', v: 0 }; }
  if (e.op === '*' && isNum(l, 0) && maatIsPure(r)) { stats.folded++; return { k: 'num', v: 0 }; }
  if (e.op === '/' && isNum(r, 1)) { stats.folded++; return l; }
  return { k: 'bin', op: e.op, l, r };
}
function maatCountRefs(stmts, refs) {
  const walkE = e => { if (!e) return;
    if (e.k === 'var') refs[e.name] = (refs[e.name] || 0) + 1;
    if (e.k === 'bin') { walkE(e.l); walkE(e.r); }
    if (e.k === 'neg' || e.k === 'not') walkE(e.v);
    if (e.k === 'call') e.args.forEach(walkE); };
  const walkS = s => {
    if (s.value) walkE(s.value);
    if (s.cond) walkE(s.cond);
    if (s.from) { walkE(s.from); walkE(s.to); }
    if (s.count) walkE(s.count);
    ['body', 'then', 'els'].forEach(k => { if (Array.isArray(s[k])) s[k].forEach(walkS); });
  };
  stmts.forEach(walkS);
  return refs;
}
function maatSimplifyBlock(stmts, stats, refs) {
  const out = [];
  for (let s of stmts) {
    // Fold expressions everywhere first.
    if (s.value) s = Object.assign({}, s, { value: maatFold(s.value, stats) });
    if (s.cond) s = Object.assign({}, s, { cond: maatFold(s.cond, stats) });
    if (s.from) s = Object.assign({}, s, { from: maatFold(s.from, stats), to: maatFold(s.to, stats) });
    if (s.count) s = Object.assign({}, s, { count: maatFold(s.count, stats) });
    ['body', 'then', 'els'].forEach(k => {
      if (Array.isArray(s[k])) s = Object.assign({}, s, { [k]: maatSimplifyBlock(s[k], stats, refs) });
    });
    // Dead branches.
    if (s.k === 'if' && maatIsConst(s.cond)) {
      stats.dead++;
      out.push(...(s.cond.v ? s.then : (s.els || [])));
      continue;
    }
    if (s.k === 'while' && maatIsConst(s.cond) && !s.cond.v) { stats.dead++; continue; }
    if (s.k === 'loop' && s.count.k === 'num' && s.count.v <= 0) { stats.dead++; continue; }
    // Pure expression statement: no effect.
    if (s.k === 'expr' && maatIsPure(s.value)) { stats.dead++; continue; }
    // Unused let with pure value (name referenced nowhere in the program).
    if (s.k === 'let' && maatIsPure(s.value) && !refs[s.name]) { stats.dead++; continue; }
    out.push(s);
    // Unreachable after return/break/continue in this block.
    if (s.k === 'return' || s.k === 'break' || s.k === 'continue') {
      const rest = stmts.length - stmts.indexOf(s) - 1;
      if (rest > 0) stats.dead += rest;
      break;
    }
  }
  // Circuit/flip shorthand: print 1;print 2;print 4;print 8;print 7;print 5;
  // is exactly circuit{print n;} — the vortex writes itself shorter.
  const isPrintNum = (s, n) => s && s.k === 'print' && s.value.k === 'num' && s.value.v === n;
  for (let i = 0; i + 6 <= out.length; i++) {
    if (CIRCUIT.every((n, j) => isPrintNum(out[i + j], n))) {
      out.splice(i, 6, { k: 'circuit', body: [{ k: 'print', value: { k: 'var', name: 'n' } }] });
      stats.shorthand++;
    }
  }
  for (let i = 0; i + 2 <= out.length; i++) {
    if (isPrintNum(out[i], 3) && isPrintNum(out[i + 1], 6)) {
      out.splice(i, 2, { k: 'flip', body: [{ k: 'print', value: { k: 'var', name: 'n' } }] });
      stats.shorthand++;
    }
  }
  // Dictionary of repeated patterns: consecutive identical statements become
  // one loop — the pattern is stored once, referenced by count.
  for (let i = 0; i < out.length; i++) {
    const key = maatGenStmt(out[i]);
    let j = i + 1;
    while (j < out.length && maatGenStmt(out[j]) === key) j++;
    const run = j - i;
    if (run >= 3 && out[i].k !== 'let' && out[i].k !== 'fn') {
      out.splice(i, run, { k: 'loop', count: { k: 'num', v: run }, body: [out[i]] });
      stats.patterns++;
    }
  }
  return out;
}
function maatSimplifyWithStats(src) {
  const stats = { folded: 0, dead: 0, shorthand: 0, patterns: 0 };
  const ast = parse(String(src));
  const refs = maatCountRefs(ast, {});
  const simple = maatSimplifyBlock(ast, stats, refs);
  const code = simple.map(maatGenStmt).join('\n');
  return { code, stats, before: String(src).length, after: code.length };
}
function maatSimplify(src) { return maatSimplifyWithStats(src).code; }

// Self-dictionary LZ: matches reference the code's own earlier patterns;
// overlapping matches (offset < length) are recursive pattern references.
function maatLZCompress(bytes) {
  const out = [];
  const table = new Map();
  const key3 = i => (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
  const varint = n => { do { let b = n & 127; n >>= 7; out.push(n ? b | 128 : b); } while (n); };
  let litStart = 0, i = 0, matches = 0, longest = 0, recursive = 0;
  const flushLit = end => {
    if (end <= litStart) return;
    out.push(0); varint(end - litStart);
    for (let k = litStart; k < end; k++) out.push(bytes[k]);
  };
  while (i < bytes.length) {
    let bestLen = 0, bestOff = 0;
    if (i + 3 <= bytes.length) {
      const cands = table.get(key3(i)) || [];
      for (let c = cands.length - 1; c >= 0 && c >= cands.length - 32; c--) {
        const pos = cands[c], off = i - pos;
        if (off === 0 || off > 65535) continue;
        let len = 0;
        while (i + len < bytes.length && bytes[pos + (len % off)] === bytes[i + len] && len < 4096) len++;
        if (len > bestLen) { bestLen = len; bestOff = off; }
      }
    }
    if (bestLen >= 4) {
      flushLit(i);
      out.push(1); varint(bestOff); varint(bestLen);
      matches++; longest = Math.max(longest, bestLen);
      if (bestOff < bestLen) recursive++;
      for (let k = i; k < Math.min(i + bestLen, bytes.length - 2); k++) {
        const kk = key3(k);
        if (!table.has(kk)) table.set(kk, []);
        table.get(kk).push(k);
      }
      i += bestLen; litStart = i;
    } else {
      if (i + 3 <= bytes.length) {
        const kk = key3(i);
        if (!table.has(kk)) table.set(kk, []);
        table.get(kk).push(i);
      }
      i++;
    }
  }
  flushLit(bytes.length);
  return { bytes: out, matches, longest, recursive };
}
function maatLZDecompress(bytes, origLen) {
  const out = [];
  let i = 0;
  const varint = () => { let n = 0, shift = 0;
    while (i < bytes.length) { const b = bytes[i++]; n |= (b & 127) << shift; shift += 7; if (!(b & 128)) return n; }
    throw new Error('MAAT verdict: packed stream truncated - refused, keeper 9'); };
  while (i < bytes.length) {
    const tag = bytes[i++];
    if (tag === 0) {
      const len = varint();
      for (let k = 0; k < len; k++) { if (i >= bytes.length) throw new Error('MAAT verdict: packed literal truncated - refused, keeper 9'); out.push(bytes[i++]); }
    } else if (tag === 1) {
      const off = varint(), len = varint();
      if (off === 0 || off > out.length) throw new Error('MAAT verdict: packed reference out of range - refused, keeper 9');
      for (let k = 0; k < len; k++) out.push(out[out.length - off]);
    } else throw new Error('MAAT verdict: packed tag invalid - refused, keeper 9');
    if (out.length > origLen) throw new Error('MAAT verdict: packed length overflow - refused, keeper 9');
  }
  if (out.length !== origLen) throw new Error('MAAT verdict: packed length mismatch - refused, keeper 9');
  return out;
}
// Optimal nonary packing: bytes as base-256 numbers written in base 9,
// chunked — about 2.52 glyphs per byte instead of 3, every glyph 9 states.
const MAAT_PACK_CHUNK = 48;
const maatChunkDigits = nbytes => Math.ceil(nbytes * 8 / Math.log2(9));
function maatBytesToDigits(bytes) {
  const digits = [];
  for (let off = 0; off < bytes.length; off += MAAT_PACK_CHUNK) {
    const chunk = bytes.slice(off, off + MAAT_PACK_CHUNK);
    let v = 0n;
    chunk.forEach(b => { v = v * 256n + BigInt(b); });
    const width = maatChunkDigits(chunk.length);
    const d = new Array(width).fill(0);
    for (let k = width - 1; k >= 0; k--) { d[k] = Number(v % 9n); v /= 9n; }
    digits.push(...d);
  }
  return digits;
}
function maatDigitsToBytes(digits, byteLen) {
  const bytes = [];
  let pos = 0;
  while (bytes.length < byteLen) {
    const chunkLen = Math.min(MAAT_PACK_CHUNK, byteLen - bytes.length);
    const width = maatChunkDigits(chunkLen);
    if (pos + width > digits.length) throw new Error('MAAT verdict: packed glyphs truncated - refused, keeper 9');
    let v = 0n;
    for (let k = 0; k < width; k++) v = v * 9n + BigInt(digits[pos++]);
    const chunk = new Array(chunkLen).fill(0);
    for (let k = chunkLen - 1; k >= 0; k--) { chunk[k] = Number(v % 256n); v /= 256n; }
    if (v !== 0n) throw new Error('MAAT verdict: packed value overflow - refused, keeper 9');
    bytes.push(...chunk);
  }
  if (pos !== digits.length) throw new Error('MAAT verdict: packed glyph count mismatch - refused, keeper 9');
  return bytes;
}
function maatChecksumWide(bytes) {
  let h = 2166136261;
  bytes.forEach(b => { h ^= b; h = Math.imul(h, 16777619); });
  return (h >>> 0) % 6561; // 4 nonary digits
}
function maatPackWithStats(data) {
  const bytes = Array.from(new TextEncoder().encode(String(data)));
  const lz = maatLZCompress(bytes);
  const useLZ = lz.bytes.length < bytes.length;
  const payload = useLZ ? lz.bytes : bytes;
  // Header, all inside the code: version 2, codex 23x73=1679, mode,
  // original length, payload length, wide checksum, verdict keeper 9, primes.
  const header = [].concat(maatDigits(2, 2), maatDigits(23, 2), maatDigits(73, 2), maatDigits(1679, 4),
    [useLZ ? 1 : 0], maatDigits(bytes.length, 6), maatDigits(payload.length, 6),
    maatDigits(maatChecksumWide(bytes), 4), maatDigits(9, 2), [2, 3, 5, 7]); // verdict: keeper 9
  const digits = header.concat(maatBytesToDigits(payload));
  const glyphs = digits.map(d => MAAT_GLYPHS[d]);
  const groups = [];
  for (let i = 0; i < glyphs.length; i += 3) groups.push(glyphs.slice(i, i + 3).join(''));
  const lines = ['|||||| MAAT CODE |||||| packed · self-dictionary · verdict + keeper checksum inside'];
  for (let i = 0; i < groups.length; i += 12) lines.push(groups.slice(i, i + 12).join(' '));
  lines.push(maatBars());
  return { code: lines.join('\n'), glyphs: glyphs.length, origBytes: bytes.length,
    payloadBytes: payload.length, mode: useLZ ? 'self-dictionary' : 'raw-nonary',
    matches: lz.matches, longest: lz.longest, recursive: lz.recursive };
}
function maatPack(data) { return maatPackWithStats(data).code; }
function maatUnpack(text) {
  const digits = Array.from(String(text)).filter(ch => MAAT_GLYPHS.includes(ch)).map(ch => MAAT_GLYPHS.indexOf(ch));
  const num = (off, w) => digits.slice(off, off + w).reduce((a, d) => a * 9 + d, 0);
  if (digits.length < 33) throw new Error('MAAT verdict: packed code too short - refused, keeper 9');
  const ver = num(0, 2), gw = num(2, 2), gh = num(4, 2), bits = num(6, 4), mode = digits[10];
  const origLen = num(11, 6), payloadLen = num(17, 6), chk = num(23, 4), verdict = num(27, 2);
  const primes = digits.slice(29, 33);
  if (ver !== 2 || gw !== 23 || gh !== 73 || bits !== 1679 || verdict !== 9 || primes.join(',') !== '2,3,5,7')
    throw new Error('MAAT verdict: packed codex header mismatch - refused, keeper 9');
  const payload = maatDigitsToBytes(digits.slice(33), payloadLen);
  const bytes = mode === 1 ? maatLZDecompress(payload, origLen) : payload;
  if (bytes.length !== origLen) throw new Error('MAAT verdict: packed length mismatch - refused, keeper 9');
  if (maatChecksumWide(bytes) !== chk)
    throw new Error('MAAT verdict: keeper checksum mismatch - corrupted glyph refused, keeper 9');
  return new TextDecoder().decode(new Uint8Array(bytes));
}
// One-line pipelines: the simplest surface, the whole system underneath.
const MAAT_PIPELINES = {
  photon: () => [PHOTON_BUILTINS['photon.scan'](4000), PHOTON_BUILTINS['photon.denoise'](), PHOTON_BUILTINS['photon.ct']()],
  universe: () => [FORGE_BUILTINS['forge.universe']('observable'), FORGE_BUILTINS['forge.show']('universe')],
  rodin: () => [RODIN_BUILTINS['rodin.boot'](), RODIN_BUILTINS['rodin.gpu']('maat-kernel', 6)],
  binary: () => [BINARY_BUILTINS['binary.run']('circuit { print n; } print keeper;')],
  quantum: () => [QUANTUM_BUILTINS['quantum.run']('mark; circuit { print n; } print keeper;')],
  keeper: () => CIRCUIT.concat([3, 6, 9]),
  teach: () => [MAYA_BUILTINS['maya.teach']('keeper 9')],
};
function maatPipe(spec) {
  const out = [];
  String(spec).split(/[+,]/).map(s => s.trim()).filter(Boolean).forEach(name => {
    if (!MAAT_PIPELINES[name]) throw new Error('MAAT pipe: unknown pipeline ' + name +
      ' (photon, universe, rodin, binary, quantum, keeper, teach)');
    out.push(...MAAT_PIPELINES[name]());
  });
  return out.join(' | ');
}
// Single-glyph commands: one glyph, one whole pipeline.
// 𓏺 photon · 𓏻 universe · 𓏼 binary · 𓏽 quantum · 𓏾 keeper · 𓏿 rodin · 𓐀 teach · 𓐁 photon+universe · 𓐂 everything
const MAAT_GLYPH_COMMANDS = ['photon', 'universe', 'binary', 'quantum', 'keeper', 'rodin', 'teach', 'photon+universe', 'photon+universe+rodin+binary+quantum+keeper'];
function maatGlyphCommand(index) { const out=[]; MAAT_GLYPH_COMMANDS[index].split('+').forEach(n=>out.push(...MAAT_PIPELINES[n]())); return out; }

function maatDensity(data) {
  const src = String(data);
  const bytes = Array.from(new TextEncoder().encode(src));
  const pack = maatPackWithStats(src);
  const glyphsOnly = maatEncode(src);
  const glyphCount = Array.from(glyphsOnly).filter(ch => MAAT_GLYPHS.includes(ch)).length;
  let bytecode = null;
  try { bytecode = binaryLib().compile(src).byteCount; } catch (e) { /* not a program */ }
  let gzip = null;
  try {
    if (typeof require !== 'undefined') gzip = require('zlib').gzipSync(Buffer.from(src)).length;
  } catch (e) { /* browser: panel fills via CompressionStream */ }
  const b64 = typeof Buffer !== 'undefined' ? Buffer.from(src).toString('base64')
    : btoa(unescape(encodeURIComponent(src)));
  const json = JSON.stringify({ program: src });
  const rows = [
    { form: 'Raw text', symbols: Array.from(src).length, bytes: bytes.length, capacity: 8 },
    { form: 'JSON', symbols: Array.from(json).length, bytes: new TextEncoder().encode(json).length, capacity: 8 },
    { form: 'Base64', symbols: b64.length, bytes: b64.length, capacity: 6 },
    { form: 'MAAT glyph code (encode)', symbols: glyphCount, bytes: new TextEncoder().encode(glyphsOnly).length, capacity: Math.log2(9) },
    { form: 'MAAT packed (self-dictionary)', symbols: pack.glyphs, bytes: new TextEncoder().encode(pack.code).length, capacity: Math.log2(9) },
  ];
  if (bytecode !== null) rows.push({ form: 'MAAT binary bytecode', symbols: bytecode, bytes: bytecode, capacity: 8 });
  if (gzip !== null) rows.push({ form: 'gzip', symbols: gzip, bytes: gzip, capacity: 8 });
  rows.forEach(r => {
    r.effectiveBitsPerSymbol = Math.round(bytes.length * 8 / Math.max(1, r.symbols) * 100) / 100;
    r.ratioVsRawBytes = Math.round(r.bytes / Math.max(1, bytes.length) * 1000) / 1000;
  });
  return { origBytes: bytes.length, pack, rows, gzip, bytecode };
}
function maatDensityText(data) {
  const d = maatDensity(data);
  const lines = ['MAAT density — ' + d.origBytes + ' bytes original, pack mode ' + d.pack.mode +
    ', ' + d.pack.matches + ' self-references (longest ' + d.pack.longest + ', recursive ' + d.pack.recursive + ')'];
  d.rows.forEach(r => lines.push(r.form + ': ' + r.symbols + ' symbols, ' + r.bytes + ' bytes, capacity ' +
    (Math.round(r.capacity * 100) / 100) + ' bits/symbol, effective ' + r.effectiveBitsPerSymbol +
    ' original-bits/symbol, ratio ' + r.ratioVsRawBytes + 'x raw bytes'));
  lines.push('Verdict: MAAT glyph = 9 states/symbol (binary 2, base64 64 states but 6 bits/char); ' +
    'packed form carries codex + verdict + keeper checksum inside the code. ' +
    'UTF-8 glyph bytes and raw gzip bytes can be smaller as bytes — measured, not claimed.');
  return lines.join('\n');
}



// ---- MAAT LOOP: keep simplifying with MAAT code until fixed point ----
// Each generation compiles more complex behavior into simpler form:
//   gen 1  simplify (fold / dead / shorthand / pattern loop)
//   gen 2  dictionary extraction (repeated literals stored once, referenced)
//   gen 3  pipeline compilation (known call sequences -> maat.pipeEach / glyph)
//   gen 4  packed native glyph form (self-dictionary, verdict inside)
//   then   try again: no further simplification = fixed point, stated honestly.
// Every generation's output is verified identical to the original; a
// generation that breaks equivalence is refused by keeper verdict and the
// loop stops there. It does not fake infinite progress.
function maatDictionaryExtract(src) {
  const ast = parse(String(src));
  const counts = {};
  const walkE = e => { if (!e) return;
    if (e.k === 'str' && e.v.length >= 6) counts[e.v] = (counts[e.v] || 0) + 1;
    if (e.k === 'bin') { walkE(e.l); walkE(e.r); }
    if (e.k === 'neg' || e.k === 'not') walkE(e.v);
    if (e.k === 'call') e.args.forEach(walkE); };
  const walkS = s => { if (s.value) walkE(s.value); if (s.cond) walkE(s.cond);
    if (s.from) { walkE(s.from); walkE(s.to); } if (s.count) walkE(s.count);
    ['body', 'then', 'els'].forEach(k => { if (Array.isArray(s[k])) s[k].forEach(walkS); }); };
  ast.forEach(walkS);
  const repeated = Object.keys(counts).filter(v => counts[v] >= 3)
    .sort((a, b) => counts[b] * b.length - counts[a] * a.length);
  if (!repeated.length) return src;
  let code = String(src);
  const decls = [];
  repeated.forEach((v, i) => {
    const name = 's' + (i + 1);
    const literal = '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
    const replaced = code.split(literal).join(name);
    if (replaced !== code) { decls.push('let ' + name + '=' + literal + ';'); code = replaced; }
  });
  const out = decls.join('\n') + '\n' + code;
  return out.length < String(src).length ? out : src;
}
const MAAT_PIPELINE_PATTERNS = [
  { spec: 'photon', stmts: ['print photon.scan(4000);', 'print photon.denoise();', 'print photon.ct();'] },
  { spec: 'universe', stmts: ['print forge.universe("observable");', 'print forge.show("universe");'] },
  { spec: 'rodin', stmts: ['print rodin.boot();', 'print rodin.gpu("maat-kernel",6);'] },
  { spec: 'keeper', stmts: ['circuit{print n;}', 'flip{print n;}', 'print keeper;'] },
];
function maatPipelineCompile(src) {
  let code = String(src);
  MAAT_PIPELINE_PATTERNS.forEach(p => {
    const seq = p.stmts.join('');
    const joined = code.split('\n').map(l => l.trim()).join('');
    if (joined.includes(seq)) {
      // Rebuild from normalized text so spacing cannot hide the pattern.
      code = joined.split(seq).join('\nprint maat.pipeEach("' + p.spec + '");\n').replace(/^\n+|\n+$/g, '').replace(/;(?=[a-z])/g, ';\n');
    }
  });
  return code;
}
let _maatLoopNextBudget = 9; // doubling 9->18->24 cap, explicit override
function maatLoop(src, maxGenerations) {
  const explicitBudget = maxGenerations != null && isFinite(maxGenerations);
  const max = explicitBudget ? Math.max(1, Math.min(24, Math.trunc(maxGenerations))) : _maatLoopNextBudget;
  if (!explicitBudget) _maatLoopNextBudget = Math.min(24, _maatLoopNextBudget * 2);
  const original = String(src);
  const baseline = runMaat(original);
  const generations = [];
  const record = (form, code, equivalent) => {
    const bytes = new TextEncoder().encode(code).length;
    const symbols = Array.from(code).filter(ch => MAAT_GLYPHS.includes(ch)).length || Array.from(code).length;
    generations.push({ gen: generations.length, form, code, symbols, bytes,
      density: Math.round(original.length * 8 / Math.max(1, symbols) * 100) / 100,
      equivalent });
  };
  record('original', original, true);
  let current = original, fixedPoint = false, refused = null;
  const stages = [
    { form: 'simplified', fn: c => maatSimplify(c) },
    { form: 'dictionary', fn: c => maatDictionaryExtract(maatSimplify(c)) },
    { form: 'pipeline-compiled', fn: c => maatPipelineCompile(maatSimplify(c)) },
    { form: 'packed glyph form', fn: c => maatPack(c), packed: true },
  ];
  for (const stage of stages) {
    if (generations.length > max) break;
    let candidate;
    try { candidate = stage.fn(current); } catch (e) { refused = stage.form + ': ' + e.message; break; }
    if (candidate === current) continue; // no simplification at this stage
    let equivalent = false;
    try {
      const decoded = stage.packed ? maatUnpack(candidate) : candidate;
      equivalent = JSON.stringify(runMaat(decoded)) === JSON.stringify(baseline);
    } catch (e) { equivalent = false; }
    if (!equivalent) {
      refused = 'MAAT verdict: generation "' + stage.form + '" broke output equivalence - refused, keeper 9';
      break;
    }
    record(stage.form, candidate, true);
    if (!stage.packed) current = candidate;
  }
  // Fixed-point check: simplifying the final human form again changes nothing,
  // and re-packing it produces the same glyph count. Honest stop.
  if (!refused) {
    const again = maatSimplify(current);
    const repack = maatPackWithStats(current).glyphs;
    const lastPacked = generations.filter(g => g.form === 'packed glyph form').pop();
    fixedPoint = again === current && (!lastPacked || repack === lastPacked.symbols);
  }
  return { generations, fixedPoint, refused, baseline, budget: max,
    doubling: { sequence: '9->18->24 cap', cap: 24, nextBudget: _maatLoopNextBudget, keeper: 9 },
    finalCode: generations[generations.length - 1].code,
    verdict: refused || (fixedPoint
      ? 'fixed point reached: further simplification changes nothing, keeper 9'
      : 'generation limit reached before fixed point, keeper 9') };
}
function maatLoopText(src, maxGenerations) {
  const r = maatLoop(src, maxGenerations);
  const lines = ['MAAT loop — simplify with MAAT code until fixed point'];
  r.generations.forEach(g => lines.push('gen ' + g.gen + ' ' + g.form + ': ' + g.symbols +
    ' symbols, ' + g.bytes + ' bytes, density ' + g.density +
    ' original-bits/symbol, output identical: ' + (g.equivalent ? 'yes' : 'NO')));
  lines.push('Verdict: ' + r.verdict);
  return lines.join('\n');
}


const MAAT_CODE_BUILTINS = {
  'alien.encode': src => maatEncode(src),
  'alien.decode': glyphs => maatDecode(glyphs),
  'alien.run': glyphs => runMaat(maatDecode(glyphs)).join(', ') + ' [MAAT code decoded + run, keeper ' + rodinCore().keeperChecksum() + ']',
  'alien.bars': () => maatBars(),
  'maat.encode': src => maatEncode(src),
  'maat.decode': glyphs => { const d = Array.from(String(glyphs)).filter(ch => MAAT_GLYPHS.includes(ch)); return d.length > 1 && MAAT_GLYPHS.indexOf(d[0]) * 9 + MAAT_GLYPHS.indexOf(d[1]) === 2 ? maatUnpack(glyphs) : maatDecode(glyphs); },
  'maat.run': glyphs => runMaat(maatDecode(glyphs)).join(', ') + ' [MAAT code decoded + run, keeper ' + rodinCore().keeperChecksum() + ']',
  'maat.bars': () => maatBars(),
  'maat.simplify': src => maatSimplify(src),
  'maat.pack': data => maatPack(data),
  'maat.unpack': glyphs => maatUnpack(glyphs),
  'maat.density': data => maatDensityText(data),
  'maat.benchmark': data => maatDensityText(data),
  'maat.pipe': spec => maatPipe(spec),
  'maat.pipeEach': spec => { const out=[]; String(spec).split(/[+,]/).map(x=>x.trim()).filter(Boolean).forEach(n=>{ if(!MAAT_PIPELINES[n]) throw new Error('MAAT pipe: unknown pipeline '+n); out.push(...MAAT_PIPELINES[n]()); }); return out; },
  'maat.loop': (src, gens) => maatLoopText(src, gens),
  'maat.glyph': index => maatGlyphCommand(Math.trunc(index)),
  'maat': src => runMaat(maatSimplify(src)).join(', ') + ' [MAAT simplified + run, keeper ' + rodinCore().keeperChecksum() + ']',
};

// ---- Integrated modules: Gate One, chain, learn, self-host, live, FFI, glyphbin, sparse, stdlib ----
const _extraCache = {};
function extraLib(file, globalName) {
  if (_extraCache[file]) return _extraCache[file];
  let lib = null;
  if (typeof module !== 'undefined' && typeof require !== 'undefined') { try { lib = require('./' + file); } catch (e) {} }
  if (!lib && typeof globalThis !== 'undefined' && globalThis[globalName]) lib = globalThis[globalName];
  if (!lib) throw new Error('MAAT: duat/' + file + ' not loaded');
  _extraCache[file] = lib; return lib;
}
let _liveAdapter = null;
let _selfLoopNextBudget = 2; // doubling 2->4->8->16 cap
function liveAdapter() {
  if (!_liveAdapter) { const L = extraLib('maat-live.js', 'MaatLive'); _liveAdapter = L.create({ rodinCore: rodinCore() }); if (typeof globalThis !== 'undefined') globalThis.__maatLiveAdapter = _liveAdapter; }
  return _liveAdapter;
}
let _lastTrace = null;
const EXTRA_BUILTINS = {
  'gate.clock': n => { const G = extraLib('gate-one.js', 'GateOne'); const r = G.sampleClockBurst(Math.trunc(n) || 240); return 'clock burst: ' + JSON.stringify(r) + ' keeper 9'; },
  'gate.coil': (t, r, w, c) => { const G = extraLib('gate-one.js', 'GateOne'); const x = G.coilResonance({ turns: t, radiusMm: r, wireDiameterMm: w, capacitancePf: c }); return 'coil L=' + x.inductanceUh.toFixed(3) + 'uH f0=' + (x.resonantHz / 1e6).toFixed(3) + 'MHz Q~' + Math.round(x.qEstimate) + ' verdict testable next, keeper 9'; },
  'gate.criteria': () => extraLib('gate-one.js', 'GateOne').report(extraLib('gate-one.js', 'GateOne').metricsFrom({})),
  'gate.claims': () => JSON.stringify(extraLib('gate-one.js', 'GateOne').CLAIMS),
  'gate.keeper': () => 9,
  'maat.chain.add': (type, label, rec) => { const C = extraLib('maat-chain.js', 'MaatChain'); const b = C.add(String(rec), String(type), String(label)); return 'chain block ' + b.index + ' hash ' + String(b.hash).slice(0, 16) + ' keeper 9'; },
  'maat.chain.code': (src, label) => { const C = extraLib('maat-chain.js', 'MaatChain'); const b = C.anchorCode(String(src), String(label || 'code')); return 'code anchored block ' + b.index + ' keeper 9'; },
  'maat.chain.measurement': (rec, label) => { const C = extraLib('maat-chain.js', 'MaatChain'); const b = C.anchorMeasurement(String(rec), String(label || 'measurement')); return 'measurement anchored block ' + b.index + ' keeper 9'; },
  'maat.chain.paper': (hash, label) => { const C = extraLib('maat-chain.js', 'MaatChain'); const b = C.anchorPaper(String(hash), String(label || 'paper')); return 'paper anchored block ' + b.index + ' keeper 9'; },
  'maat.chain.universe': (json, label) => { const C = extraLib('maat-chain.js', 'MaatChain'); const b = C.anchorUniverse(String(json), String(label || 'universe')); return 'universe anchored block ' + b.index + ' verdict unproven, keeper 9'; },
  'maat.chain.trace': prog => { const C = extraLib('maat-chain.js', 'MaatChain'); _lastTrace = C.traceExecution(String(prog), runMaat, { anchor: true }); return 'execution chain ' + _lastTrace.blocks.length + ' blocks, state root ' + String(_lastTrace.stateRoot).slice(0, 16) + ' glyph ' + (_lastTrace.glyph && _lastTrace.glyph.header || '') + ' keeper 9'; },
  'maat.chain.replay': () => { const C = extraLib('maat-chain.js', 'MaatChain'); if (!_lastTrace) return 'no trace yet: run maat.chain.trace(program) first, keeper 9'; const r = C.replay(_lastTrace); return 'replay ' + (r.ok ? 'exact' : 'refused') + ' outputs ' + (r.outputs || []).join(',') + ' keeper 9'; },
  'maat.chain.stateRoot': () => extraLib('maat-chain.js', 'MaatChain').stateRoot(),
  'maat.chain.verify': () => { const C = extraLib('maat-chain.js', 'MaatChain'); const v = C.verify(); return 'chain verify ' + JSON.stringify(v) + ' keeper 9'; },
  'maat.chain.head': () => JSON.stringify(extraLib('maat-chain.js', 'MaatChain').head()),
  'maat.chain.blocks': () => extraLib('maat-chain.js', 'MaatChain').length() + ' ledger blocks, keeper 9',
  'maat.chain.export': () => extraLib('maat-chain.js', 'MaatChain').export(),
  'maat.chain.import': json => { const C = extraLib('maat-chain.js', 'MaatChain'); C.import(String(json)); return 'chain imported ' + C.length() + ' blocks, keeper 9'; },
  'maat.chain.anchor': () => { const C = extraLib('maat-chain.js', 'MaatChain'); const a = C.anchorPayload(); return 'Solana anchor prepared-not-sent: ' + a.memo + ' keeper 9'; },
  'maat.chain.glyph': () => { const C = extraLib('maat-chain.js', 'MaatChain'); return _lastTrace && _lastTrace.glyph ? _lastTrace.glyph.text : C.traceGlyphs(_lastTrace || { blocks: [] }); },
  'maat.chain.generation': (n, bytes, glyphs) => { const C = extraLib('maat-chain.js', 'MaatChain'); const b = C.anchorGeneration({ generation: Math.trunc(n), bytes: Math.trunc(bytes), glyphs: Math.trunc(glyphs) }); return 'generation anchored block ' + (b && b.index) + ' keeper 9'; },
  'maat.chain.keeper': () => 9,
  'maat.relay.send': msg => { const R = extraLib('maat-relay.js', 'MaatRelay'); const s = R.send(String(msg)); return s.ok ? 'relay delivered via ' + s.route.join(' -> ') + ' in ' + s.totalMs + ' ms modeled (' + s.algo + '), receipt prepared-not-sent, keeper 9' : s.refused; },
  'maat.relay.route': () => { const R = extraLib('maat-relay.js', 'MaatRelay'); const r = R.route({ bytes: 1024 }); return 'circuit route ' + r.path.join(' -> ') + ' sectors ' + r.sectors.join('-') + ' ' + r.totalMs.toFixed(1) + ' ms modeled, keeper 9'; },
  'maat.relay.flip': () => { const R = extraLib('maat-relay.js', 'MaatRelay'); const r = R.route({ bytes: 1024, flip: true }); return 'flip route ' + r.path.join(' -> ') + ' sectors ' + r.sectors.join('-') + ' ' + r.totalMs.toFixed(1) + ' ms modeled, keeper 9'; },
  'maat.relay.compare': () => { const R = extraLib('maat-relay.js', 'MaatRelay'); const c = R.compareLatency({ bytes: 1024 }); return 'latency simulation (' + c.trials + ' trials doubling cap 1600): MAAT median ' + c.maatMedianMs + ' ms p95 ' + c.maatP95Ms + ' vs Tor-style median ' + c.torMedianMs + ' ms p95 ' + c.torP95Ms + ', light floor ' + c.lightFloorMs + ' ms, zero lag impossible, keeper 9'; },
  'maat.relay.relays': () => extraLib('maat-relay.js', 'MaatRelay').relays().map(r => r.name + ' s' + r.sector + ' honesty ' + r.honesty).join('; ') + ' keeper 9',
  'maat.bdc.balance': who => 'BDC balance (simulated ledger) ' + JSON.stringify(extraLib('maat-relay.js', 'MaatRelay').bdcBalance(who ? String(who) : undefined)) + ' keeper 9',
  'maat.bdc.receipt': () => JSON.stringify(extraLib('maat-relay.js', 'MaatRelay').bdcReceipt()),
  'maat.consciousness.test': () => extraLib('maat-consciousness.js', 'MaatConsciousness').report(),
  'maat.consciousness.loop': n => { const C = extraLib('maat-consciousness.js', 'MaatConsciousness'); const l = C.loop(n == null ? undefined : Math.trunc(n)); return l.summary + '\n' + C.report(); },
  'maat.consciousness.progress': () => { const C = extraLib('maat-consciousness.js', 'MaatConsciousness'); const r = C.test(); return 'consciousness progress ' + r.progressPct + '% toward pre-registered thresholds, overall ' + r.overall + ', keeper 9'; },
  'maat.workspace.broadcast': msg => { const W = extraLib('maat-workspace.js', 'MaatWorkspace'); W.syncFromModules(); if (msg !== undefined && msg !== null && String(msg) !== '') W.publish('consciousness', 'broadcast', String(msg), 0.95); const b = W.broadcast(); return b.ok ? 'workspace broadcast winner ' + b.winner.from + ' topic ' + b.winner.topic + ' salience ' + b.winner.salience + ' delivered to ' + b.delivered + ' modules, tick ' + b.tick + ', keeper 9' : 'workspace broadcast refused: ' + b.reason + ', keeper 9'; },
  'maat.workspace.state': () => { const W = extraLib('maat-workspace.js', 'MaatWorkspace'); W.syncFromModules(); return W.report(); },
  'maat.workspace.coupling': () => { const W = extraLib('maat-workspace.js', 'MaatWorkspace'); const c = W.coupling({ seed: 424242, steps: 600 }); return 'workspace coupling: MI workspace ' + c.workspaceMI + ' vs isolated ' + c.isolatedMI + ', delta ' + c.delta + ' (' + c.modules + ' modules, ' + c.pairs + ' pairs, ' + c.steps + ' steps), verdict ' + c.verdict + ' vs frozen integration threshold 0.5 - measured common-drive coupling, not Phi, not consciousness, keeper 9'; },
  'maat.eliza': text => { const F = extraLib('maat-first-ai.js', 'MaatFirstAI'); const r = F.eliza.say(String(text == null ? '' : text)); return r.reply + ' [ELIZA-style recreation, keyword ' + (r.keyword || 'none') + ', verdict ' + r.verdict + ', keeper 9]'; },
  'maat.eliza.say': text => EXTRA_BUILTINS['maat.eliza'](text),
  'maat.eliza.reset': () => extraLib('maat-first-ai.js', 'MaatFirstAI').eliza.reset(),
  'maat.eliza.source': () => extraLib('maat-first-ai.js', 'MaatFirstAI').eliza.source(),
  'maat.logic': goal => { const F = extraLib('maat-first-ai.js', 'MaatFirstAI'); const r = F.logic.prove(String(goal)); return r.ok ? 'proved ' + r.goal + ' in ' + r.steps.length + ' steps: ' + r.steps.map(s => s.n + '. ' + s.formula + ' (' + s.how + ')').join(' ') + ' verdict proven, keeper 9' : 'refused ' + r.goal + ': ' + r.reason + ' verdict ' + r.verdict + ', keeper 9'; },
  'maat.logic.source': () => extraLib('maat-first-ai.js', 'MaatFirstAI').logic.source(),
  'maat.baby': a => { const F = extraLib('maat-first-ai.js', 'MaatFirstAI'); const r = F.baby.run(a == null ? 262144 : Math.trunc(a)); return r.ok ? 'Manchester Baby highest proper factor of ' + r.a + ' = ' + r.highestProperFactor + ' in ' + r.steps + ' instructions, remainder ' + r.remainder + ', verdict documented recreation, keeper 9' : 'Baby refused: ' + r.reason + ' verdict ' + r.verdict + ', keeper 9'; },
  'maat.baby.listing': () => extraLib('maat-first-ai.js', 'MaatFirstAI').baby.listing() + '\nverdict documented, keeper 9',
  'maat.firstai': () => extraLib('maat-first-ai.js', 'MaatFirstAI').report(),
  'maat.anomaly': () => extraLib('maat-anomaly.js', 'MaatAnomaly').report(),
  'maat.anomaly.claim': id => { const A = extraLib('maat-anomaly.js', 'MaatAnomaly'); const s = A.scoreClaim(String(id)); return s.ok ? s.id + ' verdict ' + s.verdict + ' score ' + s.score + (s.patternOnly ? ' pattern-only capped unproven' : '') + ' source: ' + s.source + ' keeper 9' : s.reason; },
  'maat.anomaly.interval': (a, b) => { const A = extraLib('maat-anomaly.js', 'MaatAnomaly'); const r = A.babyInterval(Math.trunc(a), Math.trunc(b)); return r.ok ? 'Baby interval ' + r.from + '->' + r.to + ' = ' + r.years + ' years in ' + r.steps + ' Baby instructions (' + r.program + ') verdict documented, keeper 9' : r.reason; },
  'maat.anomaly.photon': () => { const A = extraLib('maat-anomaly.js', 'MaatAnomaly'); const p = A.photonTimeline({}); return 'photon timeline simulation: ' + p.gated + '/' + p.photons + ' events in gate ' + p.gate.loNs + '-' + p.gate.hiNs + 'ns, ' + p.label + ', keeper 9'; },
  'maat.forum': () => { const F = extraLib('maat-forum-loop.js', 'MaatForumLoop'); if (!globalThis.__maatForumState) globalThis.__maatForumState = F.createState(); return F.report(globalThis.__maatForumState); },
  'maat.forum.ingest': (forum, text) => { const F = extraLib('maat-forum-loop.js', 'MaatForumLoop'); if (!globalThis.__maatForumState) globalThis.__maatForumState = F.createState(); const r = F.ingest(globalThis.__maatForumState, { forum: String(forum), text: String(text) }); return r.ok ? 'forum ' + r.forum + ' into MAAT: claims ' + r.claimsIngested + ' [' + r.claims.map(c => c.verdict).join(',') + '] questions ' + r.questionsIngested + ' hard queued ' + r.hardQuestionsQueued + ' years ' + r.years.join(',') + ' duplicates ignored ' + r.duplicateClaimsIgnored + ', keeper 9' : r.reason; },
  'maat.forum.post': forum => { const F = extraLib('maat-forum-loop.js', 'MaatForumLoop'); const p = F.postTemplate(forum ? String(forum) : null); return p.title + '\n' + p.body + '\noutbound maat-code-only, keeper 9'; },
  'maat.doubler': () => extraLib('maat-doubler.js', 'MaatDoubler').report(),
  'maat.double': (pattern, rounds) => { const D = extraLib('maat-doubler.js', 'MaatDoubler'); const r = D.encodeDoubling(String(pattern), Math.trunc(rounds) || 0); return r.ok ? 'doubling ref pattern stored once, rounds ' + r.rounds + ', virtual ' + r.virtualLength + ' symbols in ' + r.storageSymbols + ' stored, expansion capped, keeper 9' : r.reason + ', keeper 9'; },
  'maat.restartLoop': (seed, batches) => { const D = extraLib('maat-doubler.js', 'MaatDoubler'); const l = D.restartLoop(String(seed), Math.trunc(batches) || 3, 1); return 'restart doubling loop batches ' + l.batches + ' rounds ' + l.totalRounds + ' virtual ' + l.virtualLength + ' stored ' + l.storageSymbols + ' symbols, infinite process finite form, keeper 9'; },
  'maat.superoptimize': prog => { const D = extraLib('maat-doubler.js', 'MaatDoubler'); const s = D.superoptimize(String(prog)); return s.ok ? 'superoptimized ' + s.symbolsBefore + '->' + s.symbolsAfter + ' saved ' + s.symbolsSaved + ' symbols, refused ' + s.variantsRefused + ' breaking, output identical, keeper 9: ' + s.best : s.reason + ', keeper 9'; },
  'maat.active': () => { const D = extraLib('maat-doubler.js', 'MaatDoubler'); const b = D.runBatch({}); return 'active learning top question ' + b.activeLearning.queueTop + ', queue ' + b.activeLearning.queueSize + ', most uncertain first, keeper 9'; },
  'maat.critique': rounds => { const D = extraLib('maat-doubler.js', 'MaatDoubler'); const c = D.selfCritique(Math.trunc(rounds) || 3); return c.ok ? 'self-critique rounds ' + c.rounds + ' referee ' + c.refereeTotal + ' ELIZA asks Logic proves/refutes Baby executes, keeper 9' : c.reason + ', keeper 9'; },
  'maat.selfEncode': rounds => extraLib('maat-self-encode.js', 'MaatSelfEncode').report(rounds == null ? 10 : Math.trunc(rounds)),
  'maat.selfDouble': rounds => extraLib('maat-self-encode.js', 'MaatSelfEncode').report(rounds == null ? 10 : Math.trunc(rounds)),
  'maat.seedGrammar': () => extraLib('maat-seed-grammar.js', 'MaatSeedGrammar').report(),
  'maat.seed': () => { const S = extraLib('maat-seed-grammar.js', 'MaatSeedGrammar'); const q = S.quine(); return 'quine seed ' + q.seedSymbols + ' symbols regenerates itself ' + q.regeneratesSelf + ' verdict ' + q.verdict + ', keeper 9: ' + q.seed; },
  'maat.hybrid': () => extraLib('maat-hybrid.js', 'MaatHybrid').report(),
  'maat.hybridDouble': rounds => extraLib('maat-hybrid.js', 'MaatHybrid').report(rounds == null ? 10 : Math.trunc(rounds)),
  'maat.hybrid2': () => extraLib('maat-hybrid2.js', 'MaatHybrid2').report(),
  'maat.contextMix': rounds => extraLib('maat-hybrid2.js', 'MaatHybrid2').report(rounds == null ? 10 : Math.trunc(rounds)),
  'maat.quantum2': () => extraLib('maat-quantum2.js', 'MaatQuantum2').report(),
  'maat.oneSystem': () => extraLib('maat-one-system.js', 'MaatOneSystem').report(),
  'maat.search': () => { const S = extraLib('maat-search-loop.js', 'MaatSearchLoop'); if (!globalThis.__maatSearchState) globalThis.__maatSearchState = S.createState(); return S.report(globalThis.__maatSearchState); },
  'maat.search.topics': () => extraLib('maat-search-loop.js', 'MaatSearchLoop').TOPICS.map(t => t.id).join(', ') + ', keeper 9',
  'maat.compileSelf': prog => extraLib('maat-self.js', 'MaatSelf').makeMaatSelfBuiltins({ runMaat, binary: binaryLib(), host: hostCall })['maat.compileSelf'](prog),
  'maat.runSelf': prog => extraLib('maat-self.js', 'MaatSelf').makeMaatSelfBuiltins({ runMaat, binary: binaryLib(), host: hostCall })['maat.runSelf'](prog),
  'maat.selfHosted': () => extraLib('maat-self.js', 'MaatSelf').makeMaatSelfBuiltins({ runMaat, binary: binaryLib(), host: hostCall })['maat.selfHosted'](),
  'maat.compilerSource': () => extraLib('maat-self.js', 'MaatSelf').MAAT_SOURCE_COMPILER,
  'maya.ask': q => liveAdapter().builtins()['maya.ask'](q),
  'maya.live': () => liveAdapter().builtins()['maya.live'](),
  'forge.save': () => liveAdapter().builtins()['forge.save'](),
  'forge.load': () => liveAdapter().builtins()['forge.load'](),
  'forge.export': () => liveAdapter().builtins()['forge.export'](),
  'forge.import': json => liveAdapter().builtins()['forge.import'](json),
  'maatbin.size': data => { const B = extraLib('maat-glyphbin.js', 'MaatGlyphBin'); const e = B.sourceToMaatbin(String(data)); return e.glyphCount + ' glyphs -> ' + e.byteLength + 'B .maatbin, keeper 9'; },
  'maatbin.benchmark': data => JSON.stringify(extraLib('maat-glyphbin.js', 'MaatGlyphBin').benchmarkText([{ name: 'source', source: String(data) }])),
  'quantum.sparse': src => { const Q = extraLib('maat-quantum-sparse.js', 'MaatQuantumSparse'); const r = Q.runMaatSparse(String(src)); return r.gateCount + ' gates, ' + r.amplitudes + ' amplitudes, prob sum ' + Math.round(r.probSum * 1000) / 1000 + ', keeper 9'; },
  'quantum.scaling': n => extraLib('maat-quantum-sparse.js', 'MaatQuantumSparse').capWarning(Math.trunc(n) || 30, 2, 2).warning,
  'stdlib.call': (fn, a, b) => { const S = extraLib('maat-stdlib.js', 'MaatStdlib'); return S.callStdlib(String(fn), [a, b].filter(x => x !== undefined)); },
  'stdlib.list': () => 'MAAT stdlib: 75 functions written in MAAT (math/string/array/file-safe), keeper 9',
  'maat.selfLoop': (src, gens) => {
    let cur = String(src); const rows = [];
    const explicitGens = gens != null && isFinite(gens);
    const budget = explicitGens ? Math.max(1, Math.min(16, Math.trunc(gens))) : _selfLoopNextBudget;
    if (!explicitGens) _selfLoopNextBudget = Math.min(16, _selfLoopNextBudget * 2);
    rows.push('self-loop budget ' + budget + ' generations (doubling 2->4->8->16 cap, next ' + _selfLoopNextBudget + ')');
    for (let g = 0; g < budget; g++) {
      const before = runMaat(cur).join('|');
      const next = maatSimplify(cur);
      const after = runMaat(next).join('|');
      rows.push('gen ' + g + ': ' + cur.length + ' symbols, equivalent ' + (before === after ? 'yes' : 'NO'));
      try { EXTRA_BUILTINS['maat.chain.generation'](g, cur.length, maatPack(cur).length); } catch (e) {}
      try { const L = extraLib('maat-learn.js', 'MaatLearn'); if (L.BUILTINS && L.BUILTINS['maat.learn']) L.BUILTINS['maat.learn'](cur); } catch (e) {}
      if (next === cur || before !== after) { rows.push('fixed point reached, keeper 9'); break; }
      cur = next;
    }
    return rows.join('\n') + '\nsimplest: ' + cur;
  },
};
// merge learn + ffi builtin tables
try { const L = extraLib('maat-learn.js', 'MaatLearn'); if (L.BUILTINS) Object.assign(EXTRA_BUILTINS, L.BUILTINS); } catch (e) {}
try { const F = extraLib('maat-ffi.js', 'MaatFFI'); if (F.FFI_BUILTINS) Object.assign(EXTRA_BUILTINS, F.FFI_BUILTINS); } catch (e) {}


const THREE_WAYS_EXAMPLE = '# Same MAAT program, three execution paths\nlet x=6;circuit{print n;}flip{print n;}print x*7;print keeper;';
const PHOTON_EXAMPLE = '# Photon Scanner + Rodin one core, all in MAAT code (simplest form)\n' +
  'print rodin.boot();print photon.scan(4000);print photon.timestamps(4000);print photon.gate(38.5,41.5);' +
  'print photon.count(20000);print photon.denoise();print photon.sources();print photon.gamma();print photon.ct();' +
  'print photon.qmap();print photon.volume();print photon.deepspace("BLACK STAR",14);' +
  'print rodin.store("scan-result","photon scan complete, keeper 9");print rodin.load("scan-result");' +
  'print rodin.gpu("maat-kernel",6);print keeper;print photon.report();';

function runMaat(src, opts) {
  const out = [];
  let steps = 0;
  // Default cap unchanged; opts.maxSteps lets trusted generated programs
  // (the MAAT self-hosted compiler, input-size bounded) raise it explicitly.
  const MAX_STEPS = (opts && opts.maxSteps > 0) ? Math.floor(opts.maxSteps) : 100000;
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
        if (typeof EXTRA_BUILTINS !== 'undefined' && EXTRA_BUILTINS[node.name]) return EXTRA_BUILTINS[node.name](...args);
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
      case 'print': { const v = evalExpr(node.value, env); if (Array.isArray(v)) out.push(...v); else out.push(v); return; }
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

if (typeof globalThis !== 'undefined') globalThis.MaatCode = { encode: maatEncode, decode: maatDecode, bars: maatBars, simplify: maatSimplify, simplifyWithStats: maatSimplifyWithStats, pack: maatPack, packWithStats: maatPackWithStats, unpack: maatUnpack, density: maatDensity, densityText: maatDensityText, pipe: maatPipe, glyphCommand: maatGlyphCommand, loop: maatLoop, loopText: maatLoopText };
if (typeof globalThis !== 'undefined') globalThis.MaatAlien = globalThis.MaatCode; // compatibility alias
if (typeof module !== 'undefined') module.exports = { lex, parseMaatLang, runMaat, runMaat2, CIRCUIT, PHOTON_EXAMPLE, THREE_WAYS_EXAMPLE, rodinCore, RODIN_BUILTINS, PHOTON_BUILTINS, BINARY_BUILTINS, QUANTUM_BUILTINS, MC_BUILTINS, FORGE_BUILTINS, MAYA_BUILTINS, UNIVERSE_BUILTINS, UNIVERSE_SCALES, SCENE_BUILTINS, MAAT_CODE_BUILTINS, ALIEN_BUILTINS: MAAT_CODE_BUILTINS, maatEncode, maatDecode, maatBars, maatSimplify, maatSimplifyWithStats, maatPack, maatPackWithStats, maatUnpack, maatDensity, maatDensityText, maatPipe, maatGlyphCommand, maatLoop, maatLoopText, maatDictionaryExtract, maatPipelineCompile, MAAT_PIPELINES, MAAT_GLYPH_COMMANDS, alienEncode: maatEncode, alienDecode: maatDecode, alienBars: maatBars, universeScene, hostCall };
