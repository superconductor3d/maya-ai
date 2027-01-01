/* RodinCore - Jawanza's Rodin PCB/GPU one-core code.
   ONE component, four functions: PCB / GPU / CPU / hard-drive storage,
   plus RAM/cache, bus, clock, power/thermal model, I/O, qudit d=9.
   Vortex circuit 1-2-4-8-7-5 = dispatch + bus routing order, sector phases
   0/60/120/180/240/300. 3-6 flip = branch path. 9 keeper = invariant/checksum.
   HONEST: simulated in software on browser/Node CPU. Physical superconducting
   Rodin core not yet demonstrated - Gate One first. Original code. UMD. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RodinCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var CIRCUIT = [1, 2, 4, 8, 7, 5];
  var PHASES = { 1: 0, 2: 60, 4: 120, 8: 180, 7: 240, 5: 300 };

  function nowMs() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
  function checksum9(bytes) { // keeper checksum: digital-root style, 0..8 mapped, 9 = empty/zero
    var s = 0; for (var i = 0; i < bytes.length; i++) s += bytes[i];
    var r = s % 9; return r === 0 ? 9 : r;
  }

  function createCore(opts) {
    opts = opts || {};
    var core = { circuit: CIRCUIT.slice(), phases: Object.assign({}, PHASES), flip: 3, keeper: 9 };

    // ---------- Qudit d=9 register file + keeper invariant ----------
    core.qudit = new Array(9).fill(1 / 3);
    core.keeperChecksum = function () {
      var n = 0; for (var i = 0; i < 9; i++) n += core.qudit[i] * core.qudit[i];
      return Math.round(9 * n);
    };
    core.rotateQudit = function (sector) {
      var phase = PHASES[sector] * Math.PI / 180;
      var a = sector % 9, b = (sector * 2) % 9;
      var va = core.qudit[a], vb = core.qudit[b];
      var c = Math.cos(phase / 6), s = Math.sin(phase / 6);
      core.qudit[a] = va * c - vb * s;
      core.qudit[b] = va * s + vb * c;
      var n = 0; for (var i = 0; i < 9; i++) n += core.qudit[i] * core.qudit[i];
      n = Math.sqrt(n) || 1;
      for (var j = 0; j < 9; j++) core.qudit[j] /= n;
      core.keeper = core.keeperChecksum();
      if (core.keeper !== 9) throw new Error('Rodin keeper invariant violated: keeper=' + core.keeper);
    };

    // ---------- Clock / timing ----------
    core.clock = {
      cycles: 0,
      tick: function (n) { this.cycles += (n || 1); return this.cycles; },
      phaseDeg: function () { return this.cycles % 360; },
      sector: function () { return CIRCUIT[Math.floor((this.cycles % 360) / 60) % 6]; }
    };

    // ---------- Power / thermal MODEL (estimate, not measurement) ----------
    core.power = {
      baseWatts: 1.8, watts: 1.8, tempC: 31, ambientC: 24, energyJ: 0,
      model: true, label: 'power/thermal model estimate - not a measurement',
      update: function (activityWatts, seconds) {
        this.watts = this.baseWatts + (activityWatts || 0);
        this.tempC = this.ambientC + this.watts * 3.1;
        this.energyJ += this.watts * (seconds || 0);
        return { watts: this.watts, tempC: this.tempC, energyJ: this.energyJ, model: true };
      }
    };

    // ---------- RAM + cache ----------
    var RAM_SIZE = opts.ramBytes || 65536, LINE = 64, LINES = 64;
    var ramData = new Uint8Array(RAM_SIZE);
    var cache = [];
    for (var ci = 0; ci < LINES; ci++) cache.push({ tag: -1, dirty: false, data: new Uint8Array(LINE) });
    core.ram = {
      size: RAM_SIZE, hits: 0, misses: 0, reads: 0, writes: 0,
      _line: function (addr) {
        var block = Math.floor(addr / LINE), idx = block % LINES, line = cache[idx];
        if (line.tag === block) { this.hits++; return line; }
        this.misses++;
        if (line.dirty && line.tag >= 0) ramData.set(line.data, line.tag * LINE); // writeback
        line.data.set(ramData.subarray(block * LINE, block * LINE + LINE));
        line.tag = block; line.dirty = false;
        return line;
      },
      readByte: function (addr) { this.reads++; core.clock.tick(1); return this._line(addr).data[addr % LINE]; },
      writeByte: function (addr, v) { this.writes++; core.clock.tick(1); var l = this._line(addr); l.data[addr % LINE] = v & 255; l.dirty = true; },
      readWord: function (addr) { return this.readByte(addr) | (this.readByte(addr + 1) << 8) | (this.readByte(addr + 2) << 16) | (this.readByte(addr + 3) << 24); },
      writeWord: function (addr, v) { for (var i = 0; i < 4; i++) this.writeByte(addr + i, (v >> (8 * i)) & 255); },
      flush: function () { cache.forEach(function (l) { if (l.dirty && l.tag >= 0) { ramData.set(l.data, l.tag * LINE); l.dirty = false; } }); },
      stats: function () { return { size: RAM_SIZE, hits: this.hits, misses: this.misses, reads: this.reads, writes: this.writes,
        hitRate: (this.hits + this.misses) ? this.hits / (this.hits + this.misses) : 0 }; }
    };

    // ---------- Hard-drive storage: blocks + directory + keeper checksum ----------
    var BLOCK = opts.blockBytes || 128, NBLOCKS = opts.blocks || 512;
    var disk = new Uint8Array(BLOCK * NBLOCKS);
    var directory = {}; // name -> {blocks:[], size, checksum}
    var storageAdapter = opts.storageAdapter || null;
    if (!storageAdapter && typeof localStorage !== 'undefined') {
      storageAdapter = {
        load: function () { try { return localStorage.getItem('rodin-core-storage-v1'); } catch (e) { return null; } },
        save: function (s) { try { localStorage.setItem('rodin-core-storage-v1', s); } catch (e) {} }
      };
    }
    if (!storageAdapter && opts.filePath && typeof require !== 'undefined') {
      try {
        var fs = require('fs');
        storageAdapter = {
          load: function () { try { return fs.readFileSync(opts.filePath, 'utf8'); } catch (e) { return null; } },
          save: function (s) { try { fs.writeFileSync(opts.filePath, s); } catch (e) {} }
        };
      } catch (e) { storageAdapter = null; }
    }
    function persist() {
      if (!storageAdapter) return;
      var bytes = [];
      Object.keys(directory).forEach(function (name) {
        directory[name].blocks.forEach(function (b) { for (var i = 0; i < BLOCK; i++) bytes.push(disk[b * BLOCK + i]); });
      });
      storageAdapter.save(JSON.stringify({ directory: directory, data: bytes }));
    }
    function restore() {
      if (!storageAdapter) return false;
      var raw = storageAdapter.load(); if (!raw) return false;
      try {
        var parsed = JSON.parse(raw); directory = parsed.directory || {};
        var pos = 0;
        Object.keys(directory).forEach(function (name) {
          directory[name].blocks.forEach(function (b) {
            for (var i = 0; i < BLOCK; i++) disk[b * BLOCK + i] = parsed.data[pos++] || 0;
          });
        });
        return true;
      } catch (e) { return false; }
    }
    restore();
    function freeBlocks() {
      var used = {};
      Object.keys(directory).forEach(function (n) { directory[n].blocks.forEach(function (b) { used[b] = 1; }); });
      var free = []; for (var i = 0; i < NBLOCKS; i++) if (!used[i]) free.push(i);
      return free;
    }
    core.storage = {
      blockBytes: BLOCK, totalBlocks: NBLOCKS, persistent: !!storageAdapter,
      writeFile: function (name, data) {
        var bytes = typeof data === 'string' ? Array.from(new TextEncoder().encode(data)) : Array.from(data);
        if (directory[name]) delete directory[name];
        var need = Math.max(1, Math.ceil(bytes.length / BLOCK));
        var free = freeBlocks();
        if (free.length < need) throw new Error('Rodin storage full');
        var blocks = free.slice(0, need);
        blocks.forEach(function (b, bi) {
          for (var i = 0; i < BLOCK; i++) disk[b * BLOCK + i] = bytes[bi * BLOCK + i] || 0;
        });
        directory[name] = { blocks: blocks, size: bytes.length, checksum: checksum9(bytes) };
        core.clock.tick(need * 10); persist();
        return { name: name, size: bytes.length, blocks: blocks.length, checksum: directory[name].checksum };
      },
      readFile: function (name) {
        var entry = directory[name]; if (!entry) return null;
        var bytes = [];
        entry.blocks.forEach(function (b) { for (var i = 0; i < BLOCK; i++) bytes.push(disk[b * BLOCK + i]); });
        bytes = bytes.slice(0, entry.size);
        core.clock.tick(entry.blocks.length * 10);
        return { name: name, bytes: new Uint8Array(bytes), text: new TextDecoder().decode(new Uint8Array(bytes)),
          checksum: checksum9(bytes), checksumOk: checksum9(bytes) === entry.checksum };
      },
      deleteFile: function (name) { var had = !!directory[name]; delete directory[name]; persist(); return had; },
      list: function () { return Object.keys(directory).map(function (n) {
        return { name: n, size: directory[n].size, blocks: directory[n].blocks.length, checksum: directory[n].checksum }; }); },
      stats: function () {
        var used = NBLOCKS - freeBlocks().length;
        return { totalBlocks: NBLOCKS, usedBlocks: used, freeBlocks: NBLOCKS - used, blockBytes: BLOCK,
          files: Object.keys(directory).length, persistent: !!storageAdapter };
      }
    };

    // ---------- Bus: message passing routed through vortex circuit ----------
    var handlers = {};
    core.bus = {
      messages: 0, lastRoute: [],
      on: function (addr, fn) { handlers[addr] = fn; },
      send: function (from, to, msg) {
        // route hops follow circuit order starting after sender sector
        var start = Math.max(0, CIRCUIT.indexOf(from));
        var route = [];
        for (var i = 1; i <= CIRCUIT.length; i++) {
          var sector = CIRCUIT[(start + i) % CIRCUIT.length];
          route.push(sector);
          if (sector === to) break;
        }
        this.lastRoute = route; this.messages++;
        core.clock.tick(route.length);
        if (handlers[to]) return handlers[to](msg, from, route);
        return { delivered: false, route: route };
      }
    };

    // ---------- I/O ports ----------
    core.io = {
      inPorts: new Array(8).fill(0), outPorts: new Array(8).fill(0),
      sensorBuffer: [], displayBuffer: [],
      sensorIn: function (timestamps) { this.sensorBuffer.push.apply(this.sensorBuffer, timestamps); return this.sensorBuffer.length; },
      displayOut: function (frame) { this.displayBuffer.push(frame); if (this.displayBuffer.length > 20) this.displayBuffer.shift(); return frame; },
      stats: function () { return { inPorts: this.inPorts.slice(), outPorts: this.outPorts.slice(),
        sensorBuffered: this.sensorBuffer.length, displayFrames: this.displayBuffer.length }; }
    };

    // ---------- GPU: parallel kernel dispatch across sectors ----------
    var gpuState = { ops: 0, tiles: 0, kernelRuns: 0, totalMs: 0, lastMs: 0, lastKernel: null,
      lastCircuitOrder: [], sectorActivity: { 1: 0, 2: 0, 4: 0, 8: 0, 7: 0, 5: 0 },
      flipCount: 0, queue: [], registry: {}, log: [] };
    core.gpu = {
      circuit: CIRCUIT.slice(), phases: Object.assign({}, PHASES),
      register: function (name, description) {
        if (!gpuState.registry[name]) gpuState.registry[name] = { name: name, description: description || '', runs: 0, tiles: 0, ms: 0 };
        return gpuState.registry[name];
      },
      dispatch: function (name, tileCount, fn) {
        this.register(name, '');
        var reg = gpuState.registry[name], t0 = nowMs(), order = [], results = new Array(tileCount);
        gpuState.queue.push(name);
        for (var tile = 0; tile < tileCount; tile++) {
          var sector = CIRCUIT[tile % CIRCUIT.length];
          order.push(sector); gpuState.sectorActivity[sector]++;
          core.flip = (core.flip === 3) ? 6 : 3; gpuState.flipCount++;
          core.rotateQudit(sector);
          results[tile] = fn(tile, sector, core.flip);
          gpuState.ops++; gpuState.tiles++; reg.tiles++;
          core.clock.tick(4);
        }
        gpuState.queue = gpuState.queue.filter(function (q) { return q !== name; });
        var ms = nowMs() - t0;
        gpuState.kernelRuns++; reg.runs++; reg.ms += ms;
        gpuState.totalMs += ms; gpuState.lastMs = ms;
        gpuState.lastKernel = name; gpuState.lastCircuitOrder = order;
        core.power.update(Math.min(14, tileCount * 0.9), ms / 1000);
        gpuState.log.push({ kernel: name, tiles: tileCount, ms: ms, keeper: core.keeper, order: order.slice(0, 12) });
        if (gpuState.log.length > 40) gpuState.log.shift();
        return results;
      },
      run: function (name, tileCount, fn) {
        return this.dispatch(name, tileCount, function (t, s, f) { return fn(t, tileCount, s, f); });
      },
      stats: function () {
        return { circuit: CIRCUIT.slice(), phases: Object.assign({}, PHASES), flip: core.flip,
          flipCount: gpuState.flipCount, keeper: core.keeper, keeperChecksum: core.keeperChecksum(),
          qudit: core.qudit.slice(), ops: gpuState.ops, tiles: gpuState.tiles,
          kernelRuns: gpuState.kernelRuns, totalMs: gpuState.totalMs, lastMs: gpuState.lastMs,
          lastKernel: gpuState.lastKernel, lastCircuitOrder: gpuState.lastCircuitOrder.slice(),
          sectorActivity: Object.assign({}, gpuState.sectorActivity), queue: gpuState.queue.slice(),
          registry: JSON.parse(JSON.stringify(gpuState.registry)), log: gpuState.log.slice() };
      },
      reset: function () {
        var reg = gpuState.registry;
        gpuState = { ops: 0, tiles: 0, kernelRuns: 0, totalMs: 0, lastMs: 0, lastKernel: null,
          lastCircuitOrder: [], sectorActivity: { 1: 0, 2: 0, 4: 0, 8: 0, 7: 0, 5: 0 },
          flipCount: 0, queue: [], registry: reg, log: [] };
        core.flip = 3; core.qudit = new Array(9).fill(1 / 3); core.keeper = 9;
      }
    };

    // ---------- CPU: fetch / decode / execute ----------
    // ISA: LOAD Rd,imm | MOV Rd,Rs | ADD/SUB/MUL/DIV/MOD/AND/OR/XOR/SHL Rd,Rs,Rt(or imm)
    // LOADM Rd,addr | STOREM addr,Rs | CMP Ra,Rb | JMP/JZ/JNZ label | FLIP label (branch if flip==3)
    // IN Rd,port | OUT port,Rs | NOP | HALT. Labels: name:
    core.cpu = {
      regs: new Array(8).fill(0), pc: 0, zero: false, halted: false, steps: 0, program: [], labels: {},
      assemble: function (source) {
        var lines = (Array.isArray(source) ? source : String(source).split('\n'))
          .map(function (l) { return l.replace(/;.*$/, '').trim(); }).filter(Boolean);
        var prog = [], labels = {};
        lines.forEach(function (line) {
          var m = line.match(/^([A-Za-z_][\w]*):\s*(.*)$/);
          if (m) { labels[m[1]] = prog.length; line = m[2].trim(); if (!line) return; }
          var parts = line.split(/\s+/), op = parts[0].toUpperCase();
          var args = (parts.slice(1).join(' ') || '').split(',').map(function (a) { return a.trim(); }).filter(Boolean);
          prog.push({ op: op, args: args, text: line });
        });
        this.program = prog; this.labels = labels;
        return prog;
      },
      reset: function () { this.regs = new Array(8).fill(0); this.pc = 0; this.zero = false; this.halted = false; this.steps = 0; },
      _reg: function (a) { return parseInt(String(a).replace(/^[Rr]/, ''), 10); },
      _val: function (a) { return /^[Rr]\d+$/.test(a) ? this.regs[this._reg(a)] : parseInt(a, 10); },
      step: function () {
        if (this.halted || this.pc >= this.program.length) { this.halted = true; return false; }
        var ins = this.program[this.pc], a = ins.args, next = this.pc + 1;
        var R = this.regs, self = this;
        function alu(fn) { R[self._reg(a[0])] = fn(self._val(a[1]), self._val(a[2])) | 0; }
        switch (ins.op) {
          case 'NOP': break;
          case 'LOAD': R[this._reg(a[0])] = parseInt(a[1], 10) | 0; break;
          case 'MOV': R[this._reg(a[0])] = this._val(a[1]) | 0; break;
          case 'ADD': alu(function (x, y) { return x + y; }); break;
          case 'SUB': alu(function (x, y) { return x - y; }); break;
          case 'MUL': alu(function (x, y) { return x * y; }); break;
          case 'DIV': alu(function (x, y) { return y ? Math.trunc(x / y) : 0; }); break;
          case 'MOD': alu(function (x, y) { return y ? x % y : 0; }); break;
          case 'AND': alu(function (x, y) { return x & y; }); break;
          case 'OR': alu(function (x, y) { return x | y; }); break;
          case 'XOR': alu(function (x, y) { return x ^ y; }); break;
          case 'SHL': alu(function (x, y) { return x << y; }); break;
          case 'LOADM': R[this._reg(a[0])] = core.ram.readWord(this._val(a[1])); break;
          case 'STOREM': core.ram.writeWord(this._val(a[0]), this._val(a[1])); break;
          case 'CMP': this.zero = (this._val(a[0]) === this._val(a[1])); break;
          case 'JMP': next = this.labels[a[0]]; break;
          case 'JZ': if (this.zero) next = this.labels[a[0]]; break;
          case 'JNZ': if (!this.zero) next = this.labels[a[0]]; break;
          case 'FLIP': // 3-6 flip branch: toggle, branch when flip lands on 3
            core.flip = (core.flip === 3) ? 6 : 3;
            if (core.flip === 3) next = this.labels[a[0]];
            break;
          case 'IN': R[this._reg(a[0])] = core.io.inPorts[parseInt(a[1], 10) % 8] | 0; break;
          case 'OUT': core.io.outPorts[parseInt(a[0], 10) % 8] = this._val(a[1]) | 0; break;
          case 'HALT': this.halted = true; break;
          default: throw new Error('Rodin CPU unknown opcode: ' + ins.op);
        }
        this.pc = next; this.steps++; core.clock.tick(1);
        core.power.update(2.2, 0.000001);
        return !this.halted;
      },
      run: function (source, maxSteps) {
        if (source) { this.reset(); this.assemble(source); }
        var limit = maxSteps || 100000;
        while (!this.halted && this.steps < limit) this.step();
        if (this.steps >= limit && !this.halted) throw new Error('Rodin CPU step limit exceeded');
        return { regs: this.regs.slice(), pc: this.pc, steps: this.steps, halted: this.halted,
          outPorts: core.io.outPorts.slice(), cycles: core.clock.cycles };
      },
      // MAAT hook: run a MAAT-language program if a MAAT interpreter is supplied
      runMaat: function (source, maatRunner) {
        if (typeof maatRunner !== 'function') throw new Error('MAAT runner not supplied to Rodin CPU');
        core.clock.tick(10);
        var out = maatRunner(source);
        core.io.displayOut(out);
        return out;
      },
      stats: function () { return { regs: this.regs.slice(), pc: this.pc, zero: this.zero,
        halted: this.halted, steps: this.steps, programLength: this.program.length }; }
    };

    // ---------- Boot self-test ----------
    core.boot = function () {
      var report = [];
      function check(name, fn) {
        try { var detail = fn(); report.push({ subsystem: name, online: true, detail: detail }); }
        catch (e) { report.push({ subsystem: name, online: false, detail: String(e && e.message || e) }); }
      }
      check('cpu', function () {
        var r = core.cpu.run('LOAD R0, 6\nLOAD R1, 7\nMUL R2, R0, R1\nOUT 0, R2\nHALT');
        if (r.regs[2] !== 42) throw new Error('ALU wrong: ' + r.regs[2]);
        return 'ALU 6*7=42, pc/registers ok';
      });
      check('gpu', function () {
        var order = [];
        core.gpu.dispatch('boot-selftest', 6, function (t, sector) { order.push(sector); return sector; });
        if (JSON.stringify(order) !== '[1,2,4,8,7,5]') throw new Error('circuit order wrong');
        return 'sectors dispatch 1-2-4-8-7-5';
      });
      check('storage', function () {
        core.storage.writeFile('boot.txt', 'rodin core online');
        var back = core.storage.readFile('boot.txt');
        if (!back || back.text !== 'rodin core online' || !back.checksumOk) throw new Error('readback/checksum failed');
        return 'block write/read + keeper checksum ok' + (core.storage.persistent ? ', persistent' : ', in-memory');
      });
      check('ram-cache', function () {
        core.ram.writeWord(1024, 0x12345678);
        if (core.ram.readWord(1024) !== 0x12345678) throw new Error('RAM readback failed');
        return 'RAM + cache read/write ok';
      });
      check('bus', function () {
        var got = null;
        core.bus.on(8, function (msg) { got = msg; return { delivered: true }; });
        core.bus.send(1, 8, 'ping');
        if (got !== 'ping') throw new Error('bus delivery failed');
        return 'message routed through circuit ' + core.bus.lastRoute.join('-');
      });
      check('clock', function () { core.clock.tick(60); return 'cycles=' + core.clock.cycles + ' sector=' + core.clock.sector(); });
      check('power-model', function () { var p = core.power.update(3, 0.001); return p.watts.toFixed(1) + 'W model, ' + p.tempC.toFixed(0) + 'C model'; });
      check('io', function () { core.io.sensorIn([1.2, 3.4]); core.io.displayOut('boot frame'); return 'sensor in + display out ok'; });
      check('qudit-keeper', function () {
        if (core.keeperChecksum() !== 9) throw new Error('keeper != 9');
        return 'qudit d=9 normalized, keeper=9';
      });
      core.bootReport = report;
      core.online = report.every(function (r) { return r.online; });
      return report;
    };

    core.stats = function () {
      return {
        flip: core.flip, keeper: core.keeper, online: !!core.online,
        cpu: core.cpu.stats(), gpu: core.gpu.stats(), storage: core.storage.stats(),
        ram: core.ram.stats(), clock: { cycles: core.clock.cycles, phaseDeg: core.clock.phaseDeg(), sector: core.clock.sector() },
        power: { watts: core.power.watts, tempC: core.power.tempC, energyJ: core.power.energyJ, model: true },
        io: core.io.stats(), bus: { messages: core.bus.messages, lastRoute: core.bus.lastRoute.slice() },
        qudit: core.qudit.slice()
      };
    };
    return core;
  }

  var singleton = null;
  return {
    CIRCUIT: CIRCUIT, PHASES: PHASES, checksum9: checksum9, createCore: createCore,
    // shared default core (browser page / Node process)
    core: function (opts) { if (!singleton) singleton = createCore(opts); return singleton; }
  };
});
