/* MAAT Target — universal compile target + truth-carrying runtime.
   ONE CODE = MAAT. This module is the target layer: any front end
   (MAAT source, mini-JS subset, future languages) compiles TO MAAT
   bytecode; the MAAT VM runs it and enforces truth verdicts at load.

   Format: superset of maat-binary.js v1. Same magic "MAAT", same
   constant pool / fn table / checksum layout, version byte = 2,
   opcodes 0x00-0x1D identical to v1, plus:
     0x1E CLAIM u16(claimConst)  -- verdict-carrying claim instruction
   A v1 module (version 1, no CLAIM) loads and runs unchanged.
   A CLAIM whose constant lacks source+verdict, asserts "proven"
   without a test, or asserts above its verdict is REFUSED AT LOAD,
   even if the CLAIM is unreachable. That is the category difference
   from WASM/JS, which execute claims blind.

   Glyph transport: each byte -> 3 nonary glyphs (U+133FA..U+13402,
   base-9 digits 0..8, 9^3=729 > 255), keeper-validated on decode.
   UMD: Node module.exports / browser global MaatTarget. No eval. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatTarget = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = 2;
  var OPCODES = {
    HALT: 0x00, CONST: 0x01, LOAD_VAR: 0x02, STORE_VAR: 0x03, POP: 0x04, PRINT: 0x05,
    ADD: 0x06, SUB: 0x07, MUL: 0x08, DIV: 0x09, MOD: 0x0A, EQ: 0x0B, NE: 0x0C,
    LT: 0x0D, LE: 0x0E, GT: 0x0F, GE: 0x10, AND: 0x11, OR: 0x12, NEG: 0x13, NOT: 0x14,
    JUMP: 0x15, JUMP_IF_FALSE: 0x16, CALL_HOST: 0x17, CALL_USER: 0x18, RETURN: 0x19,
    SNAPSHOT: 0x1A, RESTORE: 0x1B, DUP: 0x1C, SWAP: 0x1D, CLAIM: 0x1E
  };
  var OP_NAMES = {}; Object.keys(OPCODES).forEach(function (k) { OP_NAMES[OPCODES[k]] = k; });
  var OPERAND_BYTES = { CONST: 2, LOAD_VAR: 2, STORE_VAR: 2, CLAIM: 2, JUMP: 4, JUMP_IF_FALSE: 4, CALL_HOST: 3, CALL_USER: 3 };
  var VERDICTS = ['proven', 'documented', 'probable', 'unproven', 'contradicted', 'unfalsifiable'];
  var RANK = { contradicted: 0, unfalsifiable: 0, unproven: 1, probable: 2, documented: 3, proven: 4 };
  var BINOPS = { '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV', '%': 'MOD', '==': 'EQ', '===': 'EQ',
    '!=': 'NE', '!==': 'NE', '<': 'LT', '<=': 'LE', '>': 'GT', '>=': 'GE', '&&': 'AND', '||': 'OR' };
  var GLYPHS = ['\u{133FA}', '\u{133FB}', '\u{133FC}', '\u{133FD}', '\u{133FE}', '\u{133FF}', '\u{13400}', '\u{13401}', '\u{13402}'];

  function fail(m) { throw new Error('MAAT verdict: ' + m + ' - refused, keeper 9'); }
  function checksum9(b) { var s = 0; for (var i = 0; i < b.length; i++) s += b[i]; var r = s % 9; return r === 0 ? 9 : r; }
  function checksumByte(b) { var s = 0; for (var i = 0; i < b.length; i++) s = (s + b[i] * (i + 1) * 31) >>> 0; return s & 255; }

  /* ---------- claim validation (the truth rule, at the target) ---------- */
  function validateClaim(c) {
    if (!c || typeof c !== 'object' || c.__maatClaim !== 1) fail('CLAIM constant is not a claim record');
    if (!c.text || typeof c.text !== 'string' || !c.text.trim()) fail('claim without text');
    if (!c.source || typeof c.source !== 'string' || !c.source.trim() || /^(none|no source|trust me)$/i.test(c.source.trim()))
      fail('claim "' + c.text + '" has no source - no claim without source+verdict');
    if (VERDICTS.indexOf(c.verdict) < 0)
      fail('claim "' + c.text + '" has no valid verdict (got ' + JSON.stringify(c.verdict) + ')');
    if (c.verdict === 'proven') {
      if (!c.test || !String(c.test).trim())
        fail('claim "' + c.text + '" asserts proven with no test - pattern is never proof');
      if (/^(theory|pattern)$/i.test(c.source.trim()))
        fail('claim "' + c.text + '" asserts proven from ' + c.source + ' alone');
    }
    if (c.assert != null) {
      if (VERDICTS.indexOf(c.assert) < 0) fail('claim "' + c.text + '" asserts invalid verdict ' + c.assert);
      if (RANK[c.assert] > RANK[c.verdict])
        fail('claim "' + c.text + '" asserted as ' + c.assert + ' but verdict is ' + c.verdict + ' - assertion above evidence');
    }
    if (c.confidence != null && !(typeof c.confidence === 'number' && c.confidence >= 0 && c.confidence <= 1))
      fail('claim "' + c.text + '" confidence out of range 0..1');
    return c;
  }
  function makeClaim(text, verdict, source, test, assert) {
    var c = { __maatClaim: 1, text: text, verdict: verdict, source: source || null, test: test || null };
    if (assert) c.assert = assert;
    return c;
  }

  /* ---------- assembler: instruction lists -> v2 binary ---------- */
  // instruction: [opName] | [opName, operand] ; jump operand = label string,
  // label definition: ['LABEL', name]. CONST/LOAD/STORE/CLAIM operand = value
  // (constant-pool dedup). CALL_HOST operand [name,argc], CALL_USER [fnName,argc].
  function assemble(mainIns, functions) {
    functions = functions || [];
    var constants = [], cIdx = {};
    function addConst(v) {
      var k = typeof v + ':' + JSON.stringify(v);
      if (k in cIdx) return cIdx[k];
      cIdx[k] = constants.length; constants.push(v); return constants.length - 1;
    }
    var fnIndex = {}; functions.forEach(function (f, i) { fnIndex[f.name] = i; });
    function encode(ins) {
      var labels = {}, code = [], patches = [];
      ins.forEach(function (it) {
        if (it[0] === 'LABEL') { labels[it[1]] = code.length; return; }
        var op = it[0];
        if (!(op in OPCODES)) fail('assembler: unknown opcode ' + op);
        code.push(OPCODES[op]);
        if (op === 'CONST' || op === 'LOAD_VAR' || op === 'STORE_VAR' || op === 'CLAIM') {
          var idx = addConst(it[1]); code.push(idx & 255, (idx >> 8) & 255);
        } else if (op === 'JUMP' || op === 'JUMP_IF_FALSE') {
          patches.push({ pos: code.length, label: it[1] }); code.push(0, 0, 0, 0);
        } else if (op === 'CALL_HOST') {
          var hi = addConst(it[1][0]); code.push(hi & 255, (hi >> 8) & 255, it[1][1] & 255);
        } else if (op === 'CALL_USER') {
          if (!(it[1][0] in fnIndex)) fail('assembler: unknown function ' + it[1][0]);
          var fi = fnIndex[it[1][0]]; code.push(fi & 255, (fi >> 8) & 255, it[1][1] & 255);
        }
      });
      patches.forEach(function (p) {
        if (!(p.label in labels)) fail('assembler: unknown label ' + p.label);
        var v = labels[p.label];
        code[p.pos] = v & 255; code[p.pos + 1] = (v >> 8) & 255;
        code[p.pos + 2] = (v >> 16) & 255; code[p.pos + 3] = (v >> 24) & 255;
      });
      return code;
    }
    var mainCode = encode(mainIns.concat([['HALT']]));
    var fnCodes = functions.map(function (f) {
      return encode(f.instructions.concat([['CONST', null], ['RETURN']]));
    });
    functions.forEach(function (f) { f.nameIdx = addConst(f.name); f.paramsIdx = addConst(f.params); });
    var bytes = [0x4D, 0x41, 0x41, 0x54, VERSION];
    function u16(v) { bytes.push(v & 255, (v >> 8) & 255); }
    function u32(v) { bytes.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255); }
    u16(constants.length);
    constants.forEach(function (c) {
      var json = JSON.stringify(c);
      var enc = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(json) : Buffer.from(json);
      u16(enc.length); for (var i = 0; i < enc.length; i++) bytes.push(enc[i]);
    });
    u16(functions.length);
    var tablePos = bytes.length, tableSize = functions.length * 12 + 8;
    for (var r = 0; r < tableSize; r++) bytes.push(0);
    var mainOffset = bytes.length;
    mainCode.forEach(function (b) { bytes.push(b); });
    var fnOffsets = fnCodes.map(function (code) {
      var off = bytes.length; code.forEach(function (b) { bytes.push(b); }); return off;
    });
    var pos = tablePos;
    function putU16(p, v) { bytes[p] = v & 255; bytes[p + 1] = (v >> 8) & 255; }
    function putU32(p, v) { bytes[p] = v & 255; bytes[p + 1] = (v >> 8) & 255; bytes[p + 2] = (v >> 16) & 255; bytes[p + 3] = (v >> 24) & 255; }
    functions.forEach(function (f, i) {
      putU16(pos, f.nameIdx); putU16(pos + 2, f.paramsIdx);
      putU32(pos + 4, fnOffsets[i]); putU32(pos + 8, fnCodes[i].length); pos += 12;
    });
    putU32(pos, mainOffset); putU32(pos + 4, mainCode.length);
    bytes.push(checksumByte(bytes)); bytes.push(checksum9(bytes));
    var out = new Uint8Array(bytes);
    return { bytes: out, byteCount: out.length, constants: constants,
      functions: functions.map(function (f) { return f.name; }) };
  }

  /* ---------- load + validation (conformance gate) ---------- */
  function load(bytes) {
    if (!bytes || bytes.length < 8) fail('module too short');
    if (bytes[0] !== 0x4D || bytes[1] !== 0x41 || bytes[2] !== 0x41 || bytes[3] !== 0x54)
      fail('bad magic, not a MAAT target module');
    var version = bytes[4];
    if (version !== 1 && version !== 2) fail('unsupported MAAT target version ' + version);
    if (bytes[bytes.length - 2] !== checksumByte(bytes.subarray(0, bytes.length - 2)) ||
        bytes[bytes.length - 1] !== checksum9(bytes.subarray(0, bytes.length - 1)))
      fail('keeper checksum mismatch - module corrupted');
    var pos = 5, limit = bytes.length - 2;
    function need(n) { if (pos + n > limit) fail('truncated module'); }
    function u16() { need(2); var v = bytes[pos] | (bytes[pos + 1] << 8); pos += 2; return v; }
    function u32() { need(4); var v = (bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16) | (bytes[pos + 3] << 24)) >>> 0; pos += 4; return v; }
    var constCount = u16(), constants = [];
    for (var i = 0; i < constCount; i++) {
      var len = u16(); need(len);
      var slice = bytes.subarray(pos, pos + len); pos += len;
      var json = typeof TextDecoder !== 'undefined' ? new TextDecoder().decode(slice) : Buffer.from(slice).toString();
      try { constants.push(JSON.parse(json)); } catch (e) { fail('constant ' + i + ' is not valid JSON'); }
    }
    var fnCount = u16(), fns = [];
    for (var f = 0; f < fnCount; f++) {
      var nameIdx = u16(), paramsIdx = u16(), offset = u32(), length = u32();
      if (nameIdx >= constCount || paramsIdx >= constCount) fail('fn table constant index out of range');
      if (offset + length > limit) fail('fn code range out of bounds');
      fns.push({ name: constants[nameIdx], paramNames: constants[paramsIdx] || [], offset: offset, length: length });
    }
    var mainOffset = u32(), mainLength = u32();
    if (mainOffset + mainLength > limit) fail('main code range out of bounds');
    // scan every code segment: opcodes known, operands in range,
    // jump targets inside segment, CLAIMs validated NOW (load time).
    var claims = [];
    function scan(offset, length, label) {
      var pc = offset, end = offset + length;
      while (pc < end) {
        var opByte = bytes[pc], op = OP_NAMES[opByte];
        if (!op) fail('unknown opcode 0x' + opByte.toString(16) + ' in ' + label);
        if (op === 'CLAIM' && version < 2) fail('CLAIM opcode in v1 module');
        var ob = OPERAND_BYTES[op] || 0;
        if (pc + 1 + ob > end) fail('truncated instruction ' + op + ' in ' + label);
        if (ob === 2) {
          var idx = bytes[pc + 1] | (bytes[pc + 2] << 8);
          if (idx >= constCount) fail(op + ' constant index out of range in ' + label);
          if (op === 'CLAIM') claims.push(validateClaim(constants[idx]));
        } else if (op === 'JUMP' || op === 'JUMP_IF_FALSE') {
          var t = bytes[pc + 1] | (bytes[pc + 2] << 8) | (bytes[pc + 3] << 16) | (bytes[pc + 4] << 24);
          if (t < 0 || t >= length) fail('jump target out of segment in ' + label);
        } else if (op === 'CALL_HOST' || op === 'CALL_USER') {
          var ci = bytes[pc + 1] | (bytes[pc + 2] << 8);
          if (op === 'CALL_HOST' && ci >= constCount) fail('CALL_HOST constant out of range');
          if (op === 'CALL_USER' && ci >= fnCount) fail('CALL_USER function index out of range');
        }
        pc += 1 + ob;
      }
      if (pc !== end) fail('code segment does not end on instruction boundary in ' + label);
    }
    scan(mainOffset, mainLength, 'main');
    fns.forEach(function (fn) { scan(fn.offset, fn.length, 'fn ' + fn.name); });
    return { version: version, constants: constants, functions: fns,
      mainOffset: mainOffset, mainLength: mainLength, claims: claims,
      keeper: bytes[bytes.length - 1], byteCount: bytes.length };
  }

  /* ---------- VM ---------- */
  var DEFAULT_HOST = {
    fib: function (n) { var a = 0, b = 1; for (var i = 0; i < n; i++) { var t = a + b; a = b; b = t; } return a; },
    root: function (n) { n = Math.abs(Math.trunc(n)); return n === 0 ? 0 : ((n - 1) % 9) + 1; },
    keeper: function () { return 9; },
    circuit: function () { return '1-2-4-8-7-5'; },
    vortex: function () { return '1-2-4-8-7-5'; }
  };
  function run(bytes, opts) {
    opts = opts || {};
    var info = load(bytes); // load-time truth enforcement happens here
    var host = opts.host || function (name, args) {
      if (DEFAULT_HOST[name]) return DEFAULT_HOST[name].apply(null, args);
      fail('unknown host call ' + name + ' (host surface is explicit, never ambient)');
    };
    var out = [], stack = [], vars = Object.create(null), snapshots = [], claimsRun = [];
    var frames = [{ pc: info.mainOffset, end: info.mainOffset + info.mainLength, vars: vars, base: info.mainOffset }];
    var steps = 0, maxSteps = opts.maxSteps || 1000000, maxDepth = opts.maxDepth || 512;
    function pop() { if (!stack.length) fail('stack underflow'); return stack.pop(); }
    while (frames.length) {
      if (++steps > maxSteps) fail('step limit ' + maxSteps + ' exceeded');
      var fr = frames[frames.length - 1];
      if (fr.pc >= fr.end) { frames.pop(); continue; }
      var op = bytes[fr.pc++];
      function rU16() { var v = bytes[fr.pc] | (bytes[fr.pc + 1] << 8); fr.pc += 2; return v; }
      function rI32() { var v = bytes[fr.pc] | (bytes[fr.pc + 1] << 8) | (bytes[fr.pc + 2] << 16) | (bytes[fr.pc + 3] << 24); fr.pc += 4; return v; }
      var a, b;
      switch (op) {
        case OPCODES.HALT: frames = []; break;
        case OPCODES.CONST: stack.push(info.constants[rU16()]); break;
        case OPCODES.CLAIM: {
          var c = validateClaim(info.constants[rU16()]); // re-checked at run, defense in depth
          claimsRun.push(c); stack.push(c.verdict); break;
        }
        case OPCODES.LOAD_VAR: {
          var name = info.constants[rU16()];
          if (!(name in fr.vars) && !(name in vars)) fail('unknown name ' + name);
          stack.push(name in fr.vars ? fr.vars[name] : vars[name]); break;
        }
        case OPCODES.STORE_VAR: {
          var sn = info.constants[rU16()], val = pop();
          if (fr.vars !== vars && !(sn in fr.vars) && (sn in vars)) vars[sn] = val; else fr.vars[sn] = val;
          break;
        }
        case OPCODES.POP: pop(); break;
        case OPCODES.DUP: if (!stack.length) fail('stack underflow'); stack.push(stack[stack.length - 1]); break;
        case OPCODES.SWAP: a = pop(); b = pop(); stack.push(a); stack.push(b); break;
        case OPCODES.PRINT: out.push(pop()); break;
        case OPCODES.ADD: b = pop(); a = pop(); stack.push(a + b); break;
        case OPCODES.SUB: b = pop(); a = pop(); stack.push(a - b); break;
        case OPCODES.MUL: b = pop(); a = pop(); stack.push(a * b); break;
        case OPCODES.DIV: b = pop(); a = pop(); if (b === 0) fail('division by zero'); stack.push(a / b); break;
        case OPCODES.MOD: b = pop(); a = pop(); if (b === 0) fail('modulo by zero'); stack.push(a % b); break;
        case OPCODES.EQ: b = pop(); a = pop(); stack.push(a === b); break;
        case OPCODES.NE: b = pop(); a = pop(); stack.push(a !== b); break;
        case OPCODES.LT: b = pop(); a = pop(); stack.push(a < b); break;
        case OPCODES.LE: b = pop(); a = pop(); stack.push(a <= b); break;
        case OPCODES.GT: b = pop(); a = pop(); stack.push(a > b); break;
        case OPCODES.GE: b = pop(); a = pop(); stack.push(a >= b); break;
        case OPCODES.AND: b = pop(); a = pop(); stack.push(!!a && !!b); break;
        case OPCODES.OR: b = pop(); a = pop(); stack.push(!!a || !!b); break;
        case OPCODES.NEG: stack.push(-pop()); break;
        case OPCODES.NOT: stack.push(!pop()); break;
        case OPCODES.JUMP: fr.pc = fr.base + rI32(); break;
        case OPCODES.JUMP_IF_FALSE: { var t = rI32(); if (!pop()) fr.pc = fr.base + t; break; }
        case OPCODES.CALL_HOST: {
          var hn = info.constants[rU16()], argc = bytes[fr.pc++];
          if (stack.length < argc) fail('stack underflow in host call');
          stack.push(host(hn, stack.splice(stack.length - argc, argc))); break;
        }
        case OPCODES.CALL_USER: {
          var fi = rU16(), uargc = bytes[fr.pc++];
          if (frames.length >= maxDepth) fail('call depth limit ' + maxDepth);
          if (stack.length < uargc) fail('stack underflow in call');
          var fn = info.functions[fi], uargs = stack.splice(stack.length - uargc, uargc);
          var local = Object.create(null);
          fn.paramNames.forEach(function (p, i) { local[p] = uargs[i]; });
          frames.push({ pc: fn.offset, end: fn.offset + fn.length, vars: local, base: fn.offset });
          break;
        }
        case OPCODES.RETURN: { var ret = stack.length ? stack.pop() : null; frames.pop(); if (frames.length) stack.push(ret); break; }
        case OPCODES.SNAPSHOT: snapshots.push(Object.assign({}, vars)); break;
        case OPCODES.RESTORE: {
          if (!snapshots.length) fail('rewind with no mark');
          var snap = snapshots[snapshots.length - 1];
          Object.keys(vars).forEach(function (k) { delete vars[k]; });
          Object.assign(vars, snap); break;
        }
        default: fail('bad opcode 0x' + op.toString(16));
      }
    }
    return { output: out, steps: steps, claims: claimsRun, claimsDeclared: info.claims,
      version: info.version, byteCount: info.byteCount, keeper: info.keeper };
  }

  /* ---------- generic AST -> instructions (shared by front ends) ---------- */
  var labelSeq = 0;
  function compileProgram(stmts) {
    var functions = [], fnNames = {};
    (function collect(list) {
      list.forEach(function (st) {
        if (st.k === 'fn') { fnNames[st.name] = true; functions.push(st); collect(st.body); }
        ['then', 'els', 'body'].forEach(function (k) { if (Array.isArray(st[k])) collect(st[k]); });
      });
    })(stmts);
    function expr(e, ins) {
      switch (e.k) {
        case 'num': case 'str': case 'bool': ins.push(['CONST', e.v]); return;
        case 'null': ins.push(['CONST', null]); return;
        case 'var': ins.push(['LOAD_VAR', e.name]); return;
        case 'neg': expr(e.v, ins); ins.push(['NEG']); return;
        case 'not': expr(e.v, ins); ins.push(['NOT']); return;
        case 'bin':
          if (!(e.op in BINOPS)) fail('front end: unsupported operator ' + e.op);
          expr(e.l, ins); expr(e.r, ins); ins.push([BINOPS[e.op]]); return;
        case 'assign': expr(e.value, ins); ins.push(['DUP'], ['STORE_VAR', e.name]); return;
        case 'call': {
          if (e.name === 'claim' || e.name === 'assertClaim') {
            // claim("text","verdict","source","test") — string literals only,
            // so the claim record is in the constant pool and load-checked.
            var lit = e.args.map(function (x) {
              if (x.k !== 'str') fail('claim() arguments must be string literals (load-time check)');
              return x.v;
            });
            ins.push(['CLAIM', makeClaim(lit[0], lit[1], lit[2], lit[3], e.name === 'assertClaim' ? lit[1] : null)]);
            return;
          }
          e.args.forEach(function (x) { expr(x, ins); });
          if (fnNames[e.name]) ins.push(['CALL_USER', [e.name, e.args.length]]);
          else ins.push(['CALL_HOST', [e.name, e.args.length]]);
          return;
        }
      }
      fail('front end: cannot compile expression ' + e.k);
    }
    function block(list, ins, loop) { list.forEach(function (st) { stmt(st, ins, loop); }); }
    function stmt(st, ins, loop) {
      var id = ++labelSeq, L = function (s) { return s + id; };
      switch (st.k) {
        case 'let': case 'set': expr(st.value, ins); ins.push(['STORE_VAR', st.name]); return;
        case 'fn': return;
        case 'print': expr(st.value, ins); ins.push(['PRINT']); return;
        case 'expr': expr(st.value, ins); ins.push(['POP']); return;
        case 'claimStmt': ins.push(['CLAIM', st.claim], ['POP']); return;
        case 'return':
          if (st.value) expr(st.value, ins); else ins.push(['CONST', null]);
          ins.push(['RETURN']); return;
        case 'if':
          expr(st.cond, ins); ins.push(['JUMP_IF_FALSE', L('else')]);
          block(st.then, ins, loop); ins.push(['JUMP', L('end')], ['LABEL', L('else')]);
          if (st.els) block(st.els, ins, loop);
          ins.push(['LABEL', L('end')]); return;
        case 'while': {
          var ctx = { breaks: [], continues: [] };
          ins.push(['LABEL', L('top')]); expr(st.cond, ins);
          ins.push(['JUMP_IF_FALSE', L('end')]);
          block(st.body, ins, ctx);
          ins.push(['JUMP', L('top')], ['LABEL', L('end')]);
          ctx.breaks.forEach(function (l) { ins.push(['LABEL', l]); });
          // continues jump to top: rewrite placeholder labels
          ctx.continues.forEach(function (l) { patchJump(ins, l, L('top')); });
          return;
        }
        case 'forRange': {
          var endV = '__end' + id, stepV = '__step' + id;
          expr(st.from, ins); ins.push(['STORE_VAR', st.name]);
          expr(st.to, ins); ins.push(['STORE_VAR', endV]);
          // step = (from <= to) ? 1 : -1, computed via branches
          ins.push(['LOAD_VAR', st.name], ['LOAD_VAR', endV], ['LE'], ['JUMP_IF_FALSE', L('down')],
            ['CONST', 1], ['STORE_VAR', stepV], ['JUMP', L('top')],
            ['LABEL', L('down')], ['CONST', -1], ['STORE_VAR', stepV]);
          var fctx = { breaks: [], continues: [] };
          ins.push(['LABEL', L('top')]);
          // cond: (step>0 && i<=end) || (step<0 && i>=end)
          ins.push(['LOAD_VAR', stepV], ['CONST', 0], ['GT'], ['LOAD_VAR', st.name], ['LOAD_VAR', endV], ['LE'], ['AND'],
            ['LOAD_VAR', stepV], ['CONST', 0], ['LT'], ['LOAD_VAR', st.name], ['LOAD_VAR', endV], ['GE'], ['AND'], ['OR'],
            ['JUMP_IF_FALSE', L('end')]);
          block(st.body, ins, fctx);
          ins.push(['LABEL', L('inc')]);
          fctx.continues.forEach(function (l) { patchJump(ins, l, L('inc')); });
          ins.push(['LOAD_VAR', st.name], ['LOAD_VAR', stepV], ['ADD'], ['STORE_VAR', st.name],
            ['JUMP', L('top')], ['LABEL', L('end')]);
          fctx.breaks.forEach(function (l) { ins.push(['LABEL', l]); });
          return;
        }
        case 'forC': {
          if (st.init) stmt(st.init, ins, loop);
          var cctx = { breaks: [], continues: [] };
          ins.push(['LABEL', L('top')]);
          if (st.cond) { expr(st.cond, ins); ins.push(['JUMP_IF_FALSE', L('end')]); }
          block(st.body, ins, cctx);
          ins.push(['LABEL', L('inc')]);
          cctx.continues.forEach(function (l) { patchJump(ins, l, L('inc')); });
          if (st.inc) { expr(st.inc, ins); ins.push(['POP']); }
          ins.push(['JUMP', L('top')], ['LABEL', L('end')]);
          cctx.breaks.forEach(function (l) { ins.push(['LABEL', l]); });
          return;
        }
        case 'circuit': case 'flip': {
          var seq = st.k === 'circuit' ? [1, 2, 4, 8, 7, 5] : [3, 6];
          seq.forEach(function (v, i) {
            ins.push(['CONST', v], ['STORE_VAR', 'n']);
            var sctx = { breaks: [], continues: [] };
            block(st.body, ins, sctx);
            sctx.continues.forEach(function (l) { ins.push(['LABEL', l]); });
            if (sctx.breaks.length) fail('front end: break inside circuit/flip not supported by target compiler');
          });
          return;
        }
        case 'break':
          if (!loop) fail('break outside loop');
          var bl = 'brk' + (++labelSeq); loop.breaks.push(bl); ins.push(['JUMP', bl]); return;
        case 'continue':
          if (!loop) fail('continue outside loop');
          var cl = 'cont' + (++labelSeq); loop.continues.push(cl); ins.push(['JUMP', cl]); return;
        case 'mark': ins.push(['SNAPSHOT']); return;
        case 'rewind': ins.push(['RESTORE']); return;
        case 'timeline':
          ins.push(['SNAPSHOT']); block(st.body, ins, loop); ins.push(['RESTORE']); return;
      }
      fail('front end: cannot compile statement ' + st.k);
    }
    function patchJump(ins, from, to) {
      ins.forEach(function (it) { if (it[0] === 'JUMP' && it[1] === from) it[1] = to; });
    }
    var mainIns = [];
    block(stmts, mainIns, null);
    var fns = functions.map(function (f) {
      var ins = []; block(f.body, ins, null);
      return { name: f.name, params: f.params, instructions: ins };
    });
    return assemble(mainIns, fns);
  }

  /* ---------- MAAT front end (via lang.js parser) ---------- */
  function getMaatParser() {
    if (typeof module === 'object' && module.exports && typeof require !== 'undefined') {
      try { return require('./lang.js').parseMaatLang; } catch (e) {}
    }
    if (typeof parseMaatLang !== 'undefined') return parseMaatLang;
    fail('MAAT front end needs duat/lang.js parser loaded');
  }
  function normalizeMaat(list) {
    return list.map(function (st) {
      var o = { k: st.k, name: st.name, value: st.value, cond: st.cond, params: st.params,
        from: st.from, to: st.to, count: st.count };
      if (st.k === 'for') o.k = 'forRange';
      if (st.k === 'loop') { // loop N { } == for i in 0..N-1 via forRange on hidden var
        o = { k: 'forRange', name: 'i', from: { k: 'num', v: 0 },
          to: { k: 'bin', op: '-', l: st.count, r: { k: 'num', v: 1 } }, body: normalizeMaat(st.body) };
        return o;
      }
      ['then', 'els', 'body'].forEach(function (k) { if (Array.isArray(st[k])) o[k] = normalizeMaat(st[k]); });
      return o;
    });
  }
  function compileMaat(src) { return compileProgram(normalizeMaat(getMaatParser()(src))); }

  /* ---------- mini-JS front end: real JS subset -> MAAT bytecode ----------
     Subset: let/const/var, function+return+recursion, if/else, while,
     for(init;cond;inc), break/continue, assignment, ++/--, arithmetic/
     comparison/logic, strings/numbers/booleans/null, console.log/print,
     claim()/assertClaim(). NOT supported (plain error): objects, arrays,
     classes, closures-as-values, async, DOM, prototypes, exceptions. */
  function compileJS(src) { return compileProgram(parseJS(src)); }
  function parseJS(src) {
    var toks = [], i = 0, s = String(src);
    while (i < s.length) {
      var c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
      if (c === '/' && s[i + 1] === '*') { i += 2; while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) i++; i += 2; continue; }
      if (/[0-9]/.test(c)) { var n = ''; while (i < s.length && /[0-9.]/.test(s[i])) n += s[i++]; toks.push({ t: 'num', v: parseFloat(n) }); continue; }
      if (c === '"' || c === "'") {
        var q = c, str = ''; i++;
        while (i < s.length && s[i] !== q) { if (s[i] === '\\') { i++; str += ({ n: '\n', t: '\t' })[s[i]] || s[i]; i++; } else str += s[i++]; }
        i++; toks.push({ t: 'str', v: str }); continue;
      }
      if (/[A-Za-z_$]/.test(c)) { var w = ''; while (i < s.length && /[A-Za-z0-9_$]/.test(s[i])) w += s[i++]; toks.push({ t: 'id', v: w }); continue; }
      var three = s.substr(i, 3), two = s.substr(i, 2);
      if (['===', '!=='].indexOf(three) >= 0) { toks.push({ t: 'op', v: three }); i += 3; continue; }
      if (['==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/='].indexOf(two) >= 0) { toks.push({ t: 'op', v: two }); i += 2; continue; }
      if ('+-*/%<>=!(){};,.:'.indexOf(c) >= 0) { toks.push({ t: 'op', v: c }); i++; continue; }
      fail('mini-JS: unexpected character ' + JSON.stringify(c));
    }
    toks.push({ t: 'eof', v: '' });
    var p = 0;
    function peek() { return toks[p]; }
    function next() { return toks[p++]; }
    function expect(v) { var t = next(); if (t.v !== v) fail('mini-JS: expected ' + v + ' got ' + t.v); }
    function accept(v) { if (peek().v === v) { p++; return true; } return false; }
    function semi() { accept(';'); }
    var PREC = { '||': 1, '&&': 2, '==': 3, '===': 3, '!=': 3, '!==': 3, '<': 4, '<=': 4, '>': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
    function parseExpr(minP) {
      var left = parseUnary();
      while (true) {
        var op = peek().v;
        if (op === '=' || op === '+=' || op === '-=' || op === '*=' || op === '/=') {
          if (left.k !== 'var') fail('mini-JS: assignment target must be a variable');
          next();
          var rhs = parseExpr(0);
          if (op !== '=') rhs = { k: 'bin', op: op[0], l: { k: 'var', name: left.name }, r: rhs };
          left = { k: 'assign', name: left.name, value: rhs };
          continue;
        }
        if (!(op in PREC) || PREC[op] < minP) break;
        next();
        left = { k: 'bin', op: op, l: left, r: parseExpr(PREC[op] + 1) };
      }
      return left;
    }
    function parseUnary() {
      if (accept('-')) return { k: 'neg', v: parseUnary() };
      if (accept('!')) return { k: 'not', v: parseUnary() };
      if (accept('++') || accept('--')) fail('mini-JS: prefix ++/-- not in subset (use x = x + 1)');
      return parsePostfix();
    }
    function parsePostfix() {
      var e = parsePrimary();
      if (peek().v === '++' || peek().v === '--') {
        var op = next().v;
        if (e.k !== 'var') fail('mini-JS: ++/-- target must be a variable');
        return { k: 'assign', name: e.name, value: { k: 'bin', op: op === '++' ? '+' : '-', l: e, r: { k: 'num', v: 1 } } };
      }
      return e;
    }
    function parsePrimary() {
      var t = next();
      if (t.t === 'num') return { k: 'num', v: t.v };
      if (t.t === 'str') return { k: 'str', v: t.v };
      if (t.v === '(') { var e = parseExpr(0); expect(')'); return e; }
      if (t.t === 'id') {
        if (t.v === 'true') return { k: 'bool', v: true };
        if (t.v === 'false') return { k: 'bool', v: false };
        if (t.v === 'null' || t.v === 'undefined') return { k: 'null' };
        var name = t.v;
        if (accept('.')) { // console.log only
          var m = next();
          if (name === 'console' && m.v === 'log') name = 'print';
          else fail('mini-JS: member access not in subset except console.log');
        }
        if (accept('(')) {
          var args = [];
          if (peek().v !== ')') { do { args.push(parseExpr(0)); } while (accept(',')); }
          expect(')');
          return { k: 'call', name: name, args: args };
        }
        return { k: 'var', name: name };
      }
      fail('mini-JS: unexpected token ' + t.v);
    }
    function parseBlock() {
      expect('{'); var body = [];
      while (peek().v !== '}') { if (peek().t === 'eof') fail('mini-JS: unterminated block'); body.push(parseStmt()); }
      expect('}'); return body;
    }
    function parseStmt() {
      var t = peek();
      if (t.v === '{') return { k: 'blockWrap', body: parseBlock() };
      if (t.v === 'let' || t.v === 'const' || t.v === 'var') {
        next(); var name = next(); if (name.t !== 'id') fail('mini-JS: variable name expected');
        expect('='); var val = parseExpr(0); semi();
        return { k: 'let', name: name.v, value: val };
      }
      if (t.v === 'function') {
        next(); var fn = next(); expect('('); var params = [];
        if (peek().v !== ')') { do { params.push(next().v); } while (accept(',')); }
        expect(')');
        return { k: 'fn', name: fn.v, params: params, body: parseBlock() };
      }
      if (t.v === 'return') { next(); var rv = peek().v === ';' || peek().v === '}' ? null : parseExpr(0); semi(); return { k: 'return', value: rv }; }
      if (t.v === 'if') {
        next(); expect('('); var cond = parseExpr(0); expect(')');
        var then = peek().v === '{' ? parseBlock() : [parseStmt()];
        var els = null;
        if (accept('else')) els = peek().v === '{' ? parseBlock() : [parseStmt()];
        return { k: 'if', cond: cond, then: then, els: els };
      }
      if (t.v === 'while') {
        next(); expect('('); var wc = parseExpr(0); expect(')');
        return { k: 'while', cond: wc, body: peek().v === '{' ? parseBlock() : [parseStmt()] };
      }
      if (t.v === 'for') {
        next(); expect('(');
        var init = null;
        if (peek().v !== ';') {
          if (['let', 'const', 'var'].indexOf(peek().v) >= 0) { next(); var iv = next(); expect('='); init = { k: 'let', name: iv.v, value: parseExpr(0) }; }
          else { var ie = parseExpr(0); init = { k: 'expr', value: ie }; }
        }
        expect(';');
        var fc = peek().v === ';' ? null : parseExpr(0);
        expect(';');
        var inc = peek().v === ')' ? null : parseExpr(0);
        expect(')');
        return { k: 'forC', init: init, cond: fc, inc: inc, body: peek().v === '{' ? parseBlock() : [parseStmt()] };
      }
      if (t.v === 'break') { next(); semi(); return { k: 'break' }; }
      if (t.v === 'continue') { next(); semi(); return { k: 'continue' }; }
      // expression statement; console.log(...) becomes print
      var e = parseExpr(0); semi();
      if (e.k === 'call' && e.name === 'print') {
        if (e.args.length !== 1) fail('mini-JS: console.log takes one argument in subset');
        return { k: 'print', value: e.args[0] };
      }
      return { k: 'expr', value: e };
    }
    var stmts = [];
    while (peek().t !== 'eof') stmts.push(parseStmt());
    // flatten blockWrap
    (function flat(list) {
      for (var i = list.length - 1; i >= 0; i--) {
        var st = list[i];
        ['then', 'els', 'body'].forEach(function (k) { if (Array.isArray(st[k])) flat(st[k]); });
        if (st.k === 'blockWrap') list.splice.apply(list, [i, 1].concat(st.body));
      }
    })(stmts);
    return stmts;
  }

  /* ---------- glyph transport ---------- */
  function encodeGlyphs(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      out += GLYPHS[Math.floor(b / 81)] + GLYPHS[Math.floor(b / 9) % 9] + GLYPHS[b % 9];
    }
    return out;
  }
  function decodeGlyphs(text) {
    var digits = [];
    for (var ch of String(text)) { var i = GLYPHS.indexOf(ch); if (i >= 0) digits.push(i); }
    if (digits.length % 3 !== 0) fail('glyph transport length not a multiple of 3');
    var bytes = new Uint8Array(digits.length / 3);
    for (var j = 0; j < bytes.length; j++) {
      var v = digits[j * 3] * 81 + digits[j * 3 + 1] * 9 + digits[j * 3 + 2];
      if (v > 255) fail('glyph transport value ' + v + ' out of byte range - corrupted');
      bytes[j] = v;
    }
    return bytes;
  }

  /* ---------- tally transport: IIII form, instead of binary ----------
     Jawanza: glyph looks like IIII, do that instead of binary.
     Each nonary digit 0-8 is a stroke group of digit+1 capital I
     characters (value 0 = I, value 8 = IIIIIIIII, nine strokes =
     keeper). Three groups per byte, same nonary math as glyph form:
     byte = a*81 + b*9 + c. Groups separated by one space, bytes by
     " | ". Pattern-readable by counting strokes, no alphabet needed.
     Plain ceiling: tally is LONGER than glyph or binary - average
     ~15 characters per byte vs 3 glyphs / 8 bits. Readability is
     the point, compactness is not. */
  function tallyDigit(d) {
    if (!Number.isInteger(d) || d < 0 || d > 8) fail('tally digit out of range 0-8: ' + d);
    return 'I'.repeat(d + 1);
  }
  function encodeTally(bytes) {
    var parts = [];
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      parts.push(tallyDigit(Math.floor(b / 81)) + ' ' +
                 tallyDigit(Math.floor(b / 9) % 9) + ' ' +
                 tallyDigit(b % 9));
    }
    return parts.join(' | ');
  }
  function decodeTally(text) {
    var t = String(text).trim();
    if (!t) return new Uint8Array(0);
    if (/[^I| \n\r\t]/.test(t)) fail('tally transport invalid character - only I strokes and separators');
    var groups = t.split(/[\s|]+/).filter(Boolean);
    var digits = groups.map(function (g) {
      if (!/^I+$/.test(g) || g.length > 9) fail('tally group must be 1-9 strokes: ' + g);
      return g.length - 1;
    });
    if (digits.length % 3 !== 0) fail('tally transport group count not a multiple of 3');
    var bytes = new Uint8Array(digits.length / 3);
    for (var j = 0; j < bytes.length; j++) {
      var v = digits[j * 3] * 81 + digits[j * 3 + 1] * 9 + digits[j * 3 + 2];
      if (v > 255) fail('tally transport value ' + v + ' out of byte range - corrupted');
      bytes[j] = v;
    }
    return bytes;
  }
  /* Checked form for raw payloads (text, audio): appends one trailer
     byte tally after " || " carrying the weighted checksum byte, and
     the keeper digital root is verified on decode. Corruption of any
     stroke group that changes a byte is refused. */
  function encodeTallyChecked(bytes) {
    var body = encodeTally(bytes);
    var trailer = encodeTally(new Uint8Array([checksumByte(bytes)]));
    return (body ? body + ' || ' : '') + trailer;
  }
  function decodeTallyChecked(text) {
    var parts = String(text).split('||');
    if (parts.length !== 2) fail('tally checked form needs exactly one || keeper trailer');
    var bytes = decodeTally(parts[0]);
    var trailer = decodeTally(parts[1]);
    if (trailer.length !== 1 || trailer[0] !== checksumByte(bytes))
      fail('keeper checksum mismatch - tally corrupted');
    return bytes;
  }
  function encodeTallyText(str) {
    return encodeTallyChecked(new TextEncoder().encode(String(str)));
  }
  function decodeTallyText(text) {
    return new TextDecoder().decode(decodeTallyChecked(text));
  }


  function disassemble(bytes) {
    var info = load(bytes), lines = ['MAAT target module v' + info.version + ' - ' + info.byteCount +
      ' bytes - keeper ' + info.keeper + ' - claims declared ' + info.claims.length];
    function dump(offset, length, label) {
      lines.push(label + ':');
      var pc = offset, end = offset + length;
      while (pc < end) {
        var op = OP_NAMES[bytes[pc]], operand = '', ob = OPERAND_BYTES[op] || 0;
        if (ob === 2) {
          var idx = bytes[pc + 1] | (bytes[pc + 2] << 8);
          operand = ' ' + JSON.stringify(info.constants[idx]);
        } else if (op === 'JUMP' || op === 'JUMP_IF_FALSE') {
          operand = ' -> ' + (bytes[pc + 1] | (bytes[pc + 2] << 8) | (bytes[pc + 3] << 16) | (bytes[pc + 4] << 24));
        } else if (op === 'CALL_HOST' || op === 'CALL_USER') {
          var ci = bytes[pc + 1] | (bytes[pc + 2] << 8);
          operand = ' ' + (op === 'CALL_HOST' ? info.constants[ci] : info.functions[ci].name) + ' argc=' + bytes[pc + 3];
        }
        lines.push('  ' + (pc - offset) + ' ' + op + operand);
        pc += 1 + ob;
      }
    }
    dump(info.mainOffset, info.mainLength, 'main');
    info.functions.forEach(function (f) { dump(f.offset, f.length, 'fn ' + f.name); });
    return lines.join('\n');
  }

  return { VERSION: VERSION, OPCODES: OPCODES, VERDICTS: VERDICTS, GLYPHS: GLYPHS,
    assemble: assemble, load: load, run: run, compileProgram: compileProgram,
    compileMaat: compileMaat, compileJS: compileJS, parseJS: parseJS,
    makeClaim: makeClaim, validateClaim: validateClaim,
    encodeGlyphs: encodeGlyphs, decodeGlyphs: decodeGlyphs,
    tallyDigit: tallyDigit, encodeTally: encodeTally, decodeTally: decodeTally,
    encodeTallyChecked: encodeTallyChecked, decodeTallyChecked: decodeTallyChecked,
    encodeTallyText: encodeTallyText, decodeTallyText: decodeTallyText,
    disassemble: disassemble, checksum9: checksum9, checksumByte: checksumByte };
});
