/* MAAT -> binary: bytecode compiler + VM. Original code.
   MAAT source compiles to real bytecode bytes (magic "MAAT", constant pool,
   opcode stream, keeper checksum byte). The VM executes the binary with the
   same output as the tree-walking interpreter for supported programs.
   Rodin core CPU executes it (steps/clock/registers updated on the core).

   OPCODE TABLE (1 byte opcode; operands little-endian):
     0x00 HALT          0x01 CONST u16      0x02 LOAD_VAR u16(name)
     0x03 STORE_VAR u16 0x04 POP            0x05 PRINT
     0x06 ADD  0x07 SUB 0x08 MUL 0x09 DIV 0x0A MOD
     0x0B EQ   0x0C NE  0x0D LT  0x0E LE  0x0F GT  0x10 GE
     0x11 AND  0x12 OR  0x13 NEG 0x14 NOT
     0x15 JUMP i32      0x16 JUMP_IF_FALSE i32
     0x17 CALL_HOST u16(name) u8(argc)      0x18 CALL_USER u16(fn) u8(argc)
     0x19 RETURN        0x1A SNAPSHOT       0x1B RESTORE
     0x1C DUP           0x1D SWAP
   Binary layout: "MAAT" | version u8 | constCount u16 | constants (JSON, len-prefixed)
                  | fnCount u16 | fn table (name const idx, params, code offset/len)
                  | main code | fn code... | keeper checksum u8 (digital root, 9 = valid empty) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatBinary = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var OPCODES = {
    HALT: 0x00, CONST: 0x01, LOAD_VAR: 0x02, STORE_VAR: 0x03, POP: 0x04, PRINT: 0x05,
    ADD: 0x06, SUB: 0x07, MUL: 0x08, DIV: 0x09, MOD: 0x0A, EQ: 0x0B, NE: 0x0C,
    LT: 0x0D, LE: 0x0E, GT: 0x0F, GE: 0x10, AND: 0x11, OR: 0x12, NEG: 0x13, NOT: 0x14,
    JUMP: 0x15, JUMP_IF_FALSE: 0x16, CALL_HOST: 0x17, CALL_USER: 0x18, RETURN: 0x19,
    SNAPSHOT: 0x1A, RESTORE: 0x1B, DUP: 0x1C, SWAP: 0x1D
  };
  var OP_NAMES = {};
  Object.keys(OPCODES).forEach(function (k) { OP_NAMES[OPCODES[k]] = k; });
  var BINOPS = { '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV', '%': 'MOD', '==': 'EQ', '!=': 'NE',
    '<': 'LT', '<=': 'LE', '>': 'GT', '>=': 'GE', '&&': 'AND', '||': 'OR' };
  var CIRCUIT = [1, 2, 4, 8, 7, 5];

  function getParser() {
    if (typeof module === 'object' && module.exports && typeof require !== 'undefined') {
      try { return require('./lang.js').parseMaatLang; } catch (e) {}
    }
    if (typeof parseMaatLang !== 'undefined') return parseMaatLang; // browser lexical global
    throw new Error('MaatBinary needs duat/lang.js parser loaded');
  }
  function checksum9(bytes) { // keeper digital root 1..9
    var s = 0; for (var i = 0; i < bytes.length; i++) s += bytes[i];
    var r = s % 9; return r === 0 ? 9 : r;
  }
  function checksumByte(bytes) { // strong weighted checksum byte (corruption detection)
    var s = 0; for (var i = 0; i < bytes.length; i++) s = (s + bytes[i] * (i + 1) * 31) >>> 0;
    return s & 255;
  }

  function compile(src) {
    var parse = getParser();
    var ast = parse(src);
    var constants = [], constIndex = {};
    function addConst(v) {
      var key = typeof v + ':' + JSON.stringify(v);
      if (key in constIndex) return constIndex[key];
      constIndex[key] = constants.length; constants.push(v);
      return constants.length - 1;
    }
    var functions = []; // {name, params, code:[]}
    var fnIndex = {};
    // first pass: collect fn declarations (top level + nested, hoisted)
    (function collect(body) {
      body.forEach(function (st) {
        if (st.k === 'fn') {
          fnIndex[st.name] = functions.length;
          functions.push({ name: st.name, params: st.params, body: st.body, code: null });
          collect(st.body);
        }
        ['then', 'els', 'body'].forEach(function (k) { if (Array.isArray(st[k])) collect(st[k]); });
      });
    })(ast);

    function makeEmitter() {
      var code = [];
      return {
        code: code,
        emit: function (op) { code.push(OPCODES[op]); return code.length - 1; },
        emitU16: function (v) { code.push(v & 255, (v >> 8) & 255); },
        emitI32: function (v) { code.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255); },
        patchI32: function (pos, v) { code[pos] = v & 255; code[pos + 1] = (v >> 8) & 255; code[pos + 2] = (v >> 16) & 255; code[pos + 3] = (v >> 24) & 255; },
        here: function () { return code.length; }
      };
    }
    var hidden = 0;
    function compileExpr(e, em) {
      switch (e.k) {
        case 'num': case 'str': case 'bool':
          em.emit('CONST'); em.emitU16(addConst(e.v)); return;
        case 'var':
          em.emit('LOAD_VAR'); em.emitU16(addConst(e.name)); return;
        case 'neg': compileExpr(e.v, em); em.emit('NEG'); return;
        case 'not': compileExpr(e.v, em); em.emit('NOT'); return;
        case 'bin':
          compileExpr(e.l, em); compileExpr(e.r, em); em.emit(BINOPS[e.op]); return;
        case 'call': {
          e.args.forEach(function (a) { compileExpr(a, em); });
          if (e.name in fnIndex) { em.emit('CALL_USER'); em.emitU16(fnIndex[e.name]); code8(em, e.args.length); }
          else { em.emit('CALL_HOST'); em.emitU16(addConst(e.name)); code8(em, e.args.length); }
          return;
        }
      }
      throw new Error('MaatBinary: cannot compile expression ' + e.k);
    }
    function code8(em, v) { em.code.push(v & 255); }
    function compileBlock(body, em, loopCtx) {
      body.forEach(function (st) { compileStmt(st, em, loopCtx); });
    }
    function compileStmt(st, em, loopCtx) {
      var jumpPos, startPos;
      switch (st.k) {
        case 'let': case 'set':
          compileExpr(st.value, em); em.emit('STORE_VAR'); em.emitU16(addConst(st.name)); return;
        case 'fn': return; // hoisted into fn table
        case 'print': compileExpr(st.value, em); em.emit('PRINT'); return;
        case 'expr': compileExpr(st.value, em); em.emit('POP'); return;
        case 'return':
          if (st.value) compileExpr(st.value, em); else { em.emit('CONST'); em.emitU16(addConst(null)); }
          em.emit('RETURN'); return;
        case 'if': {
          compileExpr(st.cond, em); em.emit('JUMP_IF_FALSE'); jumpPos = em.here(); em.emitI32(0);
          compileBlock(st.then, em, loopCtx);
          if (st.els) {
            em.emit('JUMP'); var endPos = em.here(); em.emitI32(0);
            em.patchI32(jumpPos, em.here());
            compileBlock(st.els, em, loopCtx);
            em.patchI32(endPos, em.here());
          } else em.patchI32(jumpPos, em.here());
          return;
        }
        case 'while': {
          startPos = em.here();
          compileExpr(st.cond, em); em.emit('JUMP_IF_FALSE'); jumpPos = em.here(); em.emitI32(0);
          var ctx = { breaks: [], continues: [], continueTarget: startPos };
          compileBlock(st.body, em, ctx);
          em.emit('JUMP'); em.emitI32(startPos);
          em.patchI32(jumpPos, em.here());
          ctx.breaks.forEach(function (p) { em.patchI32(p, em.here()); });
          return;
        }
        case 'for': {
          var endVar = '__end' + (hidden++);
          compileExpr(st.from, em); em.emit('STORE_VAR'); em.emitU16(addConst(st.name));
          compileExpr(st.to, em); em.emit('STORE_VAR'); em.emitU16(addConst(endVar));
          startPos = em.here();
          var descending = st.from.k === 'num' && st.to.k === 'num' && st.from.v > st.to.v;
          em.emit('LOAD_VAR'); em.emitU16(addConst(st.name));
          em.emit('LOAD_VAR'); em.emitU16(addConst(endVar));
          em.emit(descending ? 'GE' : 'LE');
          em.emit('JUMP_IF_FALSE'); jumpPos = em.here(); em.emitI32(0);
          var fctx = { breaks: [], continues: [] };
          compileBlock(st.body, em, fctx);
          var incPos = em.here();
          fctx.continues.forEach(function (p) { em.patchI32(p, incPos); });
          em.emit('LOAD_VAR'); em.emitU16(addConst(st.name));
          em.emit('CONST'); em.emitU16(addConst(descending ? -1 : 1));
          em.emit('ADD'); em.emit('STORE_VAR'); em.emitU16(addConst(st.name));
          em.emit('JUMP'); em.emitI32(startPos);
          em.patchI32(jumpPos, em.here());
          fctx.breaks.forEach(function (p) { em.patchI32(p, em.here()); });
          return;
        }
        case 'loop': {
          var iVar = 'i', cVar = '__count' + (hidden++);
          em.emit('CONST'); em.emitU16(addConst(0)); em.emit('STORE_VAR'); em.emitU16(addConst(iVar));
          compileExpr(st.count, em); em.emit('STORE_VAR'); em.emitU16(addConst(cVar));
          startPos = em.here();
          em.emit('LOAD_VAR'); em.emitU16(addConst(iVar));
          em.emit('LOAD_VAR'); em.emitU16(addConst(cVar));
          em.emit('LT'); em.emit('JUMP_IF_FALSE'); jumpPos = em.here(); em.emitI32(0);
          var lctx = { breaks: [], continues: [] };
          compileBlock(st.body, em, lctx);
          var linc = em.here();
          lctx.continues.forEach(function (p) { em.patchI32(p, linc); });
          em.emit('LOAD_VAR'); em.emitU16(addConst(iVar));
          em.emit('CONST'); em.emitU16(addConst(1)); em.emit('ADD');
          em.emit('STORE_VAR'); em.emitU16(addConst(iVar));
          em.emit('JUMP'); em.emitI32(startPos);
          em.patchI32(jumpPos, em.here());
          lctx.breaks.forEach(function (p) { em.patchI32(p, em.here()); });
          return;
        }
        case 'circuit': case 'flip': {
          var seq = st.k === 'circuit' ? CIRCUIT : [3, 6];
          var idxVar = '__idx' + (hidden++);
          em.emit('CONST'); em.emitU16(addConst(0)); em.emit('STORE_VAR'); em.emitU16(addConst(idxVar));
          startPos = em.here();
          em.emit('LOAD_VAR'); em.emitU16(addConst(idxVar));
          em.emit('CONST'); em.emitU16(addConst(seq.length)); em.emit('LT');
          em.emit('JUMP_IF_FALSE'); jumpPos = em.here(); em.emitI32(0);
          // n = seq[idx] via host-free table: unrolled comparisons
          seq.forEach(function (val, i) {
            em.emit('LOAD_VAR'); em.emitU16(addConst(idxVar));
            em.emit('CONST'); em.emitU16(addConst(i)); em.emit('EQ');
            em.emit('JUMP_IF_FALSE'); var jp = em.here(); em.emitI32(0);
            em.emit('CONST'); em.emitU16(addConst(val)); em.emit('STORE_VAR'); em.emitU16(addConst('n'));
            em.patchI32(jp, em.here());
          });
          var cctx = { breaks: [], continues: [] };
          compileBlock(st.body, em, cctx);
          var cinc = em.here();
          cctx.continues.forEach(function (p) { em.patchI32(p, cinc); });
          em.emit('LOAD_VAR'); em.emitU16(addConst(idxVar));
          em.emit('CONST'); em.emitU16(addConst(1)); em.emit('ADD');
          em.emit('STORE_VAR'); em.emitU16(addConst(idxVar));
          em.emit('JUMP'); em.emitI32(startPos);
          em.patchI32(jumpPos, em.here());
          cctx.breaks.forEach(function (p) { em.patchI32(p, em.here()); });
          return;
        }
        case 'break':
          if (!loopCtx) throw new Error('MaatBinary: break outside loop');
          em.emit('JUMP'); loopCtx.breaks.push(em.here()); em.emitI32(0); return;
        case 'continue':
          if (!loopCtx) throw new Error('MaatBinary: continue outside loop');
          if (loopCtx.continueTarget != null) { em.emit('JUMP'); em.emitI32(loopCtx.continueTarget); }
          else { em.emit('JUMP'); loopCtx.continues.push(em.here()); em.emitI32(0); }
          return;
        case 'mark': em.emit('SNAPSHOT'); return;
        case 'rewind': em.emit('RESTORE'); return;
        case 'timeline':
          em.emit('SNAPSHOT'); compileBlock(st.body, em, loopCtx); em.emit('RESTORE'); return;
      }
      throw new Error('MaatBinary: cannot compile statement ' + st.k);
    }

    var mainEm = makeEmitter();
    compileBlock(ast, mainEm, null);
    mainEm.emit('HALT');
    functions.forEach(function (fn) {
      var em = makeEmitter();
      compileBlock(fn.body, em, null);
      em.emit('CONST'); em.emitU16(addConst(null)); em.emit('RETURN');
      fn.code = em.code;
    });

    // pre-register fn names + param lists in constant pool before serializing
    functions.forEach(function (fn) { fn.nameIdx = addConst(fn.name); fn.paramsIdx = addConst(fn.params); });
    // serialize
    var bytes = [0x4D, 0x41, 0x41, 0x54, 1]; // MAAT v1
    function u16(v) { bytes.push(v & 255, (v >> 8) & 255); }
    function u32(v) { bytes.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255); }
    u16(constants.length);
    constants.forEach(function (c) {
      var json = JSON.stringify(c);
      var enc = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(json) : Buffer.from(json);
      u16(enc.length);
      for (var i = 0; i < enc.length; i++) bytes.push(enc[i]);
    });
    u16(functions.length);
    var codeStartPlaceholder = bytes.length;
    // fn table entries filled after offsets known: reserve 2+1+4+4 per fn, plus main offset/len
    var tableSize = functions.length * 12 + 8;
    for (var r = 0; r < tableSize; r++) bytes.push(0);
    var mainOffset = bytes.length;
    mainEm.code.forEach(function (b) { bytes.push(b); });
    var fnOffsets = functions.map(function (fn) {
      var off = bytes.length;
      fn.code.forEach(function (b) { bytes.push(b); });
      return off;
    });
    var pos = codeStartPlaceholder;
    function putU16(p, v) { bytes[p] = v & 255; bytes[p + 1] = (v >> 8) & 255; }
    function putU32(p, v) { bytes[p] = v & 255; bytes[p + 1] = (v >> 8) & 255; bytes[p + 2] = (v >> 16) & 255; bytes[p + 3] = (v >> 24) & 255; }
    functions.forEach(function (fn, i) {
      putU16(pos, fn.nameIdx);
      putU16(pos + 2, fn.paramsIdx);
      putU32(pos + 4, fnOffsets[i]);
      putU32(pos + 8, fn.code.length);
      pos += 12;
    });
    putU32(pos, mainOffset); putU32(pos + 4, mainEm.code.length);
    bytes.push(checksumByte(bytes)); bytes.push(checksum9(bytes));
    var out = new Uint8Array(bytes);
    return {
      bytes: out, byteCount: out.length,
      hex: Array.from(out).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(' '),
      binaryString: Array.from(out).map(function (b) { return b.toString(2).padStart(8, '0'); }).join(' '),
      constants: constants, functions: functions.map(function (f) { return f.name; }),
      disassembly: disassemble(out)
    };
  }

  function parseBinary(bytes) {
    if (bytes.length < 6 || bytes[0] !== 0x4D || bytes[1] !== 0x41 || bytes[2] !== 0x41 || bytes[3] !== 0x54)
      throw new Error('MaatBinary: bad magic, not MAAT binary');
    var version = bytes[4], pos = 5;
    // verify integrity BEFORE parsing: strong checksum byte + keeper byte
    if (bytes.length < 8 || bytes[bytes.length - 2] !== checksumByte(bytes.subarray(0, bytes.length - 2)) ||
        bytes[bytes.length - 1] !== checksum9(bytes.subarray(0, bytes.length - 1)))
      throw new Error('MaatBinary: keeper checksum mismatch - binary corrupted');
    function u16() { var v = bytes[pos] | (bytes[pos + 1] << 8); pos += 2; return v; }
    function u32() { var v = bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16) | (bytes[pos + 3] << 24); pos += 4; return v >>> 0; }
    var constCount = u16(), constants = [];
    for (var i = 0; i < constCount; i++) {
      var len = u16();
      var slice = bytes.subarray(pos, pos + len); pos += len;
      var json = typeof TextDecoder !== 'undefined' ? new TextDecoder().decode(slice) : Buffer.from(slice).toString();
      constants.push(JSON.parse(json));
    }
    var fnCount = u16(), fns = [];
    for (var f = 0; f < fnCount; f++) {
      var nameIdx = u16(), paramsIdx = u16(), offset = u32(), length = u32();
      fns.push({ name: constants[nameIdx], paramNames: constants[paramsIdx] || [], offset: offset, length: length });
    }
    var mainOffset = u32(), mainLength = u32();
    var keeper = bytes[bytes.length - 1];
    var checksum = bytes[bytes.length - 2];
    var body = bytes.subarray(0, bytes.length - 2);
    var expect = checksumByte(body);
    var keeperExpect = checksum9(bytes.subarray(0, bytes.length - 1));
    return { version: version, constants: constants, functions: fns,
      mainOffset: mainOffset, mainLength: mainLength, checksum: checksum, keeper: keeper,
      checksumOk: checksum === expect && keeper === keeperExpect };
  }

  function disassemble(bytes) {
    var info;
    try { info = parseBinary(bytes); } catch (e) { return 'invalid binary: ' + e.message; }
    var lines = ['MAAT binary v' + info.version + ' · ' + bytes.length + ' bytes · keeper checksum ' + info.checksum];
    function dump(offset, length, label) {
      lines.push(label + ':');
      var pc = offset, end = offset + length;
      while (pc < end) {
        var op = OP_NAMES[bytes[pc]] || ('0x' + bytes[pc].toString(16));
        var operand = '';
        if (['CONST', 'LOAD_VAR', 'STORE_VAR'].includes(op)) {
          var idx = bytes[pc + 1] | (bytes[pc + 2] << 8);
          operand = ' ' + JSON.stringify(info.constants[idx]); pc += 3;
        } else if (op === 'JUMP' || op === 'JUMP_IF_FALSE') {
          operand = ' -> ' + (bytes[pc + 1] | (bytes[pc + 2] << 8) | (bytes[pc + 3] << 16) | (bytes[pc + 4] << 24)); pc += 5;
        } else if (op === 'CALL_HOST' || op === 'CALL_USER') {
          var ci = bytes[pc + 1] | (bytes[pc + 2] << 8);
          operand = ' ' + (op === 'CALL_HOST' ? info.constants[ci] : ('fn#' + ci)) + ' argc=' + bytes[pc + 3]; pc += 4;
        } else pc += 1;
        lines.push('  ' + op + operand);
      }
    }
    dump(info.mainOffset, info.mainLength, 'main');
    info.functions.forEach(function (fn) { dump(fn.offset, fn.length, 'fn ' + fn.name); });
    return lines.join('\n');
  }

  var DEFAULT_HOST = {
    fib: function (n) { var a = 0, b = 1; for (var i = 0; i < n; i++) { var t = a + b; a = b; b = t; } return a; },
    root: function (n) { n = Math.abs(Math.trunc(n)); return n === 0 ? 0 : ((n - 1) % 9) + 1; },
    vortex: function () { return CIRCUIT.join('-'); },
    circuit: function () { return CIRCUIT.join('-'); },
    keeper: function () { return 9; },
    sequence: function () { return 'lattice -> quiet -> light -> image -> window -> return'; },
    travel: function (era) { return 'lattice -> quiet -> light -> image -> window -> ' + era + ' -> return'; }
  };

  // Execute binary on the VM. opts: {host(name,args), core (Rodin core), maxSteps}
  function run(bytes, opts) {
    opts = opts || {};
    var info = parseBinary(bytes);
    if (!info.checksumOk) throw new Error('MaatBinary: keeper checksum mismatch - binary corrupted');
    var host = opts.host || function (name, args) {
      if (DEFAULT_HOST[name]) return DEFAULT_HOST[name].apply(null, args);
      throw new Error('MaatBinary VM: unknown host call ' + name);
    };
    var out = [], stack = [], vars = Object.create(null), snapshots = [];
    var frames = [{ pc: info.mainOffset, end: info.mainOffset + info.mainLength, vars: vars, base: info.mainOffset }];
    var steps = 0, maxSteps = opts.maxSteps || 200000;
    function frame() { return frames[frames.length - 1]; }
    while (frames.length) {
      if (++steps > maxSteps) throw new Error('MaatBinary VM: step limit');
      var fr = frame();
      if (fr.pc >= fr.end) { frames.pop(); continue; }
      var op = bytes[fr.pc++];
      function readU16() { var v = bytes[fr.pc] | (bytes[fr.pc + 1] << 8); fr.pc += 2; return v; }
      function readI32() { var v = bytes[fr.pc] | (bytes[fr.pc + 1] << 8) | (bytes[fr.pc + 2] << 16) | (bytes[fr.pc + 3] << 24); fr.pc += 4; return v; }
      var a, b;
      switch (op) {
        case OPCODES.HALT: frames = []; break;
        case OPCODES.CONST: stack.push(info.constants[readU16()]); break;
        case OPCODES.LOAD_VAR: {
          var name = info.constants[readU16()];
          if (!(name in fr.vars) && !(name in vars)) throw new Error('MaatBinary VM: unknown name ' + name);
          stack.push(name in fr.vars ? fr.vars[name] : vars[name]); break;
        }
        case OPCODES.STORE_VAR: {
          var sname = info.constants[readU16()];
          var val = stack.pop();
          if (fr.vars !== vars && !(sname in fr.vars) && (sname in vars)) vars[sname] = val;
          else fr.vars[sname] = val;
          break;
        }
        case OPCODES.POP: stack.pop(); break;
        case OPCODES.DUP: stack.push(stack[stack.length - 1]); break;
        case OPCODES.SWAP: a = stack.pop(); b = stack.pop(); stack.push(a); stack.push(b); break;
        case OPCODES.PRINT: out.push(stack.pop()); break;
        case OPCODES.ADD: b = stack.pop(); a = stack.pop(); stack.push(a + b); break;
        case OPCODES.SUB: b = stack.pop(); a = stack.pop(); stack.push(a - b); break;
        case OPCODES.MUL: b = stack.pop(); a = stack.pop(); stack.push(a * b); break;
        case OPCODES.DIV: b = stack.pop(); a = stack.pop(); stack.push(a / b); break;
        case OPCODES.MOD: b = stack.pop(); a = stack.pop(); stack.push(a % b); break;
        case OPCODES.EQ: b = stack.pop(); a = stack.pop(); stack.push(a === b); break;
        case OPCODES.NE: b = stack.pop(); a = stack.pop(); stack.push(a !== b); break;
        case OPCODES.LT: b = stack.pop(); a = stack.pop(); stack.push(a < b); break;
        case OPCODES.LE: b = stack.pop(); a = stack.pop(); stack.push(a <= b); break;
        case OPCODES.GT: b = stack.pop(); a = stack.pop(); stack.push(a > b); break;
        case OPCODES.GE: b = stack.pop(); a = stack.pop(); stack.push(a >= b); break;
        case OPCODES.AND: b = stack.pop(); a = stack.pop(); stack.push(!!a && !!b); break;
        case OPCODES.OR: b = stack.pop(); a = stack.pop(); stack.push(!!a || !!b); break;
        case OPCODES.NEG: stack.push(-stack.pop()); break;
        case OPCODES.NOT: stack.push(!stack.pop()); break;
        case OPCODES.JUMP: fr.pc = (fr.base || 0) + readI32(); break;
        case OPCODES.JUMP_IF_FALSE: { var target = readI32(); if (!stack.pop()) fr.pc = (fr.base || 0) + target; break; }
        case OPCODES.CALL_HOST: {
          var hname = info.constants[readU16()], argc = bytes[fr.pc++];
          var args = stack.splice(stack.length - argc, argc);
          stack.push(host(hname, args));
          break;
        }
        case OPCODES.CALL_USER: {
          var fnIdx = readU16(), uargc = bytes[fr.pc++];
          var fn = info.functions[fnIdx];
          var uargs = stack.splice(stack.length - uargc, uargc);
          var localVars = Object.create(null);
          // param names stored as constants after fn name? encoded in fn table via name only;
          // param names recovered from compiler convention: stored in constants as fnname:param
          fn.paramNames.forEach(function (p, i) { localVars[p] = uargs[i]; });
          frames.push({ pc: fn.offset, end: fn.offset + fn.length, vars: localVars, base: fn.offset });
          break;
        }
        case OPCODES.RETURN: {
          var ret = stack.length ? stack.pop() : null;
          frames.pop();
          if (frames.length) stack.push(ret);
          break;
        }
        case OPCODES.SNAPSHOT: snapshots.push(Object.assign({}, vars)); break;
        case OPCODES.RESTORE: {
          if (!snapshots.length) throw new Error('MaatBinary VM: rewind with no mark');
          var snap = snapshots[snapshots.length - 1];
          Object.keys(vars).forEach(function (k) { delete vars[k]; });
          Object.assign(vars, snap);
          break;
        }
        default: throw new Error('MaatBinary VM: bad opcode 0x' + op.toString(16));
      }
      if (opts.core && steps % 50 === 0) opts.core.clock.tick(50);
    }
    if (opts.core) {
      // Rodin CPU executed this bytecode: reflect in CPU state
      opts.core.cpu.steps += steps;
      opts.core.cpu.pc = info.mainLength;
      opts.core.cpu.regs[0] = typeof out[out.length - 1] === 'number' ? out[out.length - 1] | 0 : 9;
      opts.core.cpu.regs[1] = steps;
      opts.core.clock.tick(steps);
      opts.core.power.update(3.5, steps / 1000000);
    }
    return { output: out, steps: steps, byteCount: bytes.length, checksum: info.checksum, keeper: info.keeper };
  }

  return { OPCODES: OPCODES, compile: compile, run: run, parseBinary: parseBinary,
    disassemble: disassemble, checksum9: checksum9, checksumByte: checksumByte, DEFAULT_HOST: DEFAULT_HOST };
});
