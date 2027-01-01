// MAAT compiler — one MAAT code, three roads.
// Road 1 (WASM): MAAT source -> real WebAssembly binary, generated here byte
//   by byte (no toolchain, no eval). Runs in any browser / Node.
// Road 2 (Native): the same MAAT AST -> C source -> gcc/clang native binary.
// Road 3 (Server): duat/maat-server-loop.js runs this compiler + benchmarks
//   in the backend loop without the page.
// Compiled subset (integer MAAT): let/set/print, + - * / %, comparisons,
//   && || !, unary -, if/else, while, for-range (both directions), loop,
//   circuit 1-2-4-8-7-5, flip 3-6, keeper 9, fn with params + recursion,
//   return, break, continue. Strings, host builtins (rodin.*/photon.*/...),
//   mark/rewind/timeline stay interpreter-only for now — compiling them
//   throws a plain error instead of silently changing meaning.
// Thin JS hands layer: the only import is env.print(i32). DOM, mic and
// speakers remain JS/browser territory; MAAT compiled code does the math.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatWasm = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function parser() {
    if (typeof module === 'object' && typeof require !== 'undefined') {
      try { return require('./lang.js').parseMaatLang; } catch (e) {}
    }
    if (typeof parseMaatLang !== 'undefined') return parseMaatLang;
    throw new Error('MaatWasm needs duat/lang.js parser loaded first');
  }
  var CIRCUIT = [1, 2, 4, 8, 7, 5], FLIP = [3, 6];

  // ---------- shared AST walk: collect locals ----------
  function collectLocals(stmts, into, hidden) {
    stmts.forEach(function (s) {
      if (!s) return;
      if (s.k === 'let' || s.k === 'set') into[s.name] = true;
      if (s.k === 'for') { into[s.name] = true; hidden.push('__to_' + hidden.length, '__step_' + hidden.length); s.__to = hidden[hidden.length - 2]; s.__step = hidden[hidden.length - 1]; }
      if (s.k === 'loop') { into.i = true; hidden.push('__lim_' + hidden.length); s.__lim = hidden[hidden.length - 1]; }
      if (s.k === 'circuit' || s.k === 'flip') { into.n = true; hidden.push('__idx_' + hidden.length); s.__idx = hidden[hidden.length - 1]; }
      ['then', 'els', 'body'].forEach(function (k) { if (Array.isArray(s[k])) collectLocals(s[k], into, hidden); });
    });
  }
  function splitProgram(ast) {
    var fns = [], main = [];
    ast.forEach(function (s) { (s.k === 'fn' ? fns : main).push(s); });
    return { fns: fns, main: main };
  }

  // ---------- WASM encoding ----------
  function uleb(n) { var out = []; do { var b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n); return out; }
  function sleb(n) {
    var out = [], more = true;
    while (more) { var b = n & 0x7f; n >>= 7; if ((n === 0 && !(b & 0x40)) || (n === -1 && (b & 0x40))) more = false; else b |= 0x80; out.push(b); }
    return out;
  }
  function vec(items) { return uleb(items.length).concat([].concat.apply([], items)); }
  function section(id, payload) { return [id].concat(uleb(payload.length), payload); }
  function nameBytes(s) { var b = []; for (var i = 0; i < s.length; i++) b.push(s.charCodeAt(i) & 0xff); return uleb(b.length).concat(b); }

  var OP = { unreachable:0x00, block:0x02, loop:0x03, if:0x04, else:0x05, end:0x0b,
    br:0x0c, br_if:0x0d, return:0x0f, call:0x10, drop:0x1a,
    local_get:0x20, local_set:0x21, local_tee:0x22, i32_const:0x41,
    i32_eqz:0x45, i32_eq:0x46, i32_ne:0x47, i32_lt:0x48, i32_gt:0x4a,
    i32_le:0x4c, i32_ge:0x4e, i32_add:0x6a, i32_sub:0x6b, i32_mul:0x6c,
    i32_div:0x6d, i32_rem:0x6f, i32_and:0x71, i32_or:0x72 };
  var BINOP = { '+':OP.i32_add, '-':OP.i32_sub, '*':OP.i32_mul, '/':OP.i32_div, '%':OP.i32_rem,
    '==':OP.i32_eq, '!=':OP.i32_ne, '<':OP.i32_lt, '>':OP.i32_gt, '<=':OP.i32_le, '>=':OP.i32_ge,
    '&&':OP.i32_and, '||':OP.i32_or };

  function compileFunction(stmts, params, fnIndex, isMain) {
    var localsMap = {}, hidden = [];
    params.forEach(function (p) { localsMap[p] = true; });
    collectLocals(stmts, localsMap, hidden);
    var names = params.slice();
    Object.keys(localsMap).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    hidden.forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    var idx = {}; names.forEach(function (n, i) { idx[n] = i; });
    var code = [], depth = [], loopStack = [];
    function emit() { for (var i = 0; i < arguments.length; i++) { var a = arguments[i]; if (Array.isArray(a)) code.push.apply(code, a); else code.push(a); } }
    function need(name) { if (!(name in idx)) throw new Error('MAAT compile: unknown variable "' + name + '" (compiled subset: declare with let first)'); return idx[name]; }
    function expr(e) {
      if (!e) throw new Error('MAAT compile: missing expression');
      switch (e.k) {
        case 'num': emit(OP.i32_const, sleb(Math.trunc(e.v))); return;
        case 'bool': emit(OP.i32_const, e.v ? 1 : 0); return;
        case 'var': emit(OP.local_get, uleb(need(e.name))); return;
        case 'neg': emit(OP.i32_const, 0); expr(e.v); emit(OP.i32_sub); return;
        case 'not': expr(e.v); emit(OP.i32_eqz); return;
        case 'bin':
          if (!(e.op in BINOP)) throw new Error('MAAT compile: operator "' + e.op + '" not in compiled subset');
          expr(e.l); expr(e.r); emit(BINOP[e.op]); return;
        case 'call':
          if (!(e.name in fnIndex)) throw new Error('MAAT compile: "' + e.name + '" is not a compiled MAAT fn (host builtins stay interpreter-only)');
          e.args.forEach(expr); emit(OP.call, uleb(fnIndex[e.name])); return;
        default: throw new Error('MAAT compile: "' + e.k + '" not in compiled subset (interpreter still runs it)');
      }
    }
    function block(stmts2) { stmts2.forEach(stmt); }
    function loopBody(body) {
      // emits: block { loop { ... br 0 } }  with break=br1 continue=br0 relabeled by depth
      emit(OP.block, 0x40); depth.push('block');
      emit(OP.loop, 0x40); depth.push('loop');
      loopStack.push({depth:depth.length, cont:depth.length});
      block(body);
      emit(OP.br, uleb(0));
      loopStack.pop(); depth.pop(); emit(OP.end);
      depth.pop(); emit(OP.end);
    }
    function stmt(s) {
      switch (s.k) {
        case 'let': case 'set': expr(s.value); emit(OP.local_set, uleb(need(s.name))); return;
        case 'print': expr(s.value); emit(OP.call, uleb(0)); return; // env.print
        case 'return': expr(s.value); emit(OP.return); return;
        case 'break': case 'continue': {
          if (!loopStack.length) throw new Error('MAAT compile: ' + s.k + ' outside a loop');
          var top = loopStack[loopStack.length - 1];
          var target = s.k === 'break' ? depth.length - top.depth + 1 : depth.length - top.cont;
          emit(OP.br, uleb(target)); return;
        }
        case 'if':
          expr(s.cond); emit(OP.if, 0x40); depth.push('if');
          block(s.then || []);
          if (s.els && s.els.length) { emit(OP.else); block(s.els); }
          depth.pop(); emit(OP.end); return;
        case 'while':
          emit(OP.block, 0x40); depth.push('block');
          emit(OP.loop, 0x40); depth.push('loop'); loopStack.push({depth:depth.length, cont:depth.length});
          expr(s.cond); emit(OP.i32_eqz); emit(OP.br_if, uleb(1));
          block(s.body);
          emit(OP.br, uleb(0));
          loopStack.pop(); depth.pop(); emit(OP.end); depth.pop(); emit(OP.end); return;
        case 'for': {
          expr(s.from); emit(OP.local_set, uleb(need(s.name)));
          expr(s.to); emit(OP.local_set, uleb(need(s.__to)));
          emit(OP.i32_const, 1); emit(OP.local_set, uleb(need(s.__step)));
          emit(OP.local_get, uleb(need(s.name))); emit(OP.local_get, uleb(need(s.__to)));
          emit(OP.i32_gt); emit(OP.if, 0x40);
          emit(OP.i32_const, sleb(-1)); emit(OP.local_set, uleb(need(s.__step))); emit(OP.end);
          emit(OP.block, 0x40); depth.push('block');
          emit(OP.loop, 0x40); depth.push('loop'); loopStack.push({depth:depth.length, cont:depth.length});
          // done when (step>0 && i>to) || (step<0 && i<to)
          emit(OP.local_get, uleb(need(s.__step))); emit(OP.i32_const, 0); emit(OP.i32_gt);
          emit(OP.local_get, uleb(need(s.name))); emit(OP.local_get, uleb(need(s.__to))); emit(OP.i32_gt); emit(OP.i32_and);
          emit(OP.local_get, uleb(need(s.__step))); emit(OP.i32_const, 0); emit(OP.i32_lt);
          emit(OP.local_get, uleb(need(s.name))); emit(OP.local_get, uleb(need(s.__to))); emit(OP.i32_lt); emit(OP.i32_and);
          emit(OP.i32_or); emit(OP.br_if, uleb(1));
          emit(OP.block, 0x40); depth.push('cont'); loopStack[loopStack.length - 1].cont = depth.length;
          block(s.body);
          depth.pop(); emit(OP.end);
          emit(OP.local_get, uleb(need(s.name))); emit(OP.local_get, uleb(need(s.__step)));
          emit(OP.i32_add); emit(OP.local_set, uleb(need(s.name)));
          emit(OP.br, uleb(0));
          loopStack.pop(); depth.pop(); emit(OP.end); depth.pop(); emit(OP.end); return;
        }
        case 'loop': {
          expr(s.count); emit(OP.local_set, uleb(need(s.__lim)));
          emit(OP.i32_const, 0); emit(OP.local_set, uleb(need('i')));
          emit(OP.block, 0x40); depth.push('block');
          emit(OP.loop, 0x40); depth.push('loop'); loopStack.push({depth:depth.length, cont:depth.length});
          emit(OP.local_get, uleb(need('i'))); emit(OP.local_get, uleb(need(s.__lim)));
          emit(OP.i32_ge); emit(OP.br_if, uleb(1));
          emit(OP.block, 0x40); depth.push('cont'); loopStack[loopStack.length - 1].cont = depth.length;
          block(s.body);
          depth.pop(); emit(OP.end);
          emit(OP.local_get, uleb(need('i'))); emit(OP.i32_const, 1); emit(OP.i32_add);
          emit(OP.local_set, uleb(need('i'))); emit(OP.br, uleb(0));
          loopStack.pop(); depth.pop(); emit(OP.end); depth.pop(); emit(OP.end); return;
        }
        case 'circuit': case 'flip': {
          var seq = s.k === 'circuit' ? CIRCUIT : FLIP;
          emit(OP.i32_const, 0); emit(OP.local_set, uleb(need(s.__idx)));
          emit(OP.block, 0x40); depth.push('block');
          emit(OP.loop, 0x40); depth.push('loop'); loopStack.push({depth:depth.length, cont:depth.length});
          emit(OP.local_get, uleb(need(s.__idx))); emit(OP.i32_const, sleb(seq.length));
          emit(OP.i32_ge); emit(OP.br_if, uleb(1));
          // n = seq[idx] via if-chain
          seq.forEach(function (v, i) {
            emit(OP.local_get, uleb(need(s.__idx))); emit(OP.i32_const, sleb(i)); emit(OP.i32_eq);
            emit(OP.if, 0x40); emit(OP.i32_const, sleb(v)); emit(OP.local_set, uleb(need('n'))); emit(OP.end);
          });
          emit(OP.block, 0x40); depth.push('cont'); loopStack[loopStack.length - 1].cont = depth.length;
          block(s.body);
          depth.pop(); emit(OP.end);
          emit(OP.local_get, uleb(need(s.__idx))); emit(OP.i32_const, 1); emit(OP.i32_add);
          emit(OP.local_set, uleb(need(s.__idx))); emit(OP.br, uleb(0));
          loopStack.pop(); depth.pop(); emit(OP.end); depth.pop(); emit(OP.end); return;
        }
        case 'fn': return; // hoisted
        default: throw new Error('MAAT compile: "' + s.k + '" not in compiled subset (interpreter still runs it)');
      }
    }
    block(stmts);
    if (!isMain) emit(OP.i32_const, 0); // default return
    emit(OP.end);
    var extraLocals = names.length - params.length;
    var localDecls = extraLocals > 0 ? vec([uleb(extraLocals).concat([0x7f])]) : vec([]);
    var body = localDecls.concat(code);
    return uleb(body.length).concat(body);
  }

  function compileToWasm(src) {
    var ast = parser()(src);
    var prog = splitProgram(ast);
    var fnIndex = {}; // index 0 = env.print import
    prog.fns.forEach(function (f, i) { fnIndex[f.name] = i + 1; });
    var mainIndex = prog.fns.length + 1;
    // types: 0 = (i32)->(), each fn (i32*n)->i32, main ()->()
    var types = [[0x60, 0x01, 0x7f, 0x00]];
    prog.fns.forEach(function (f) {
      var t = [0x60].concat(uleb(f.params.length));
      f.params.forEach(function () { t.push(0x7f); });
      t.push(0x01, 0x7f); types.push(t);
    });
    types.push([0x60, 0x00, 0x00]);
    var mainType = types.length - 1;
    var funcTypes = prog.fns.map(function (f, i) { return uleb(i + 1); }).concat([uleb(mainType)]);
    var bodies = prog.fns.map(function (f) { return compileFunction(f.body, f.params, fnIndex, false); });
    bodies.push(compileFunction(prog.main, [], fnIndex, true));
    var bytes = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]
      .concat(section(1, vec(types)))
      .concat(section(2, vec([nameBytes('env').concat(nameBytes('print'), [0x00, 0x00])])))
      .concat(section(3, vec(funcTypes)))
      .concat(section(7, vec([nameBytes('main').concat([0x00], uleb(mainIndex))])))
      .concat(section(10, vec(bodies)));
    return { bytes: new Uint8Array(bytes), byteCount: bytes.length, functions: prog.fns.map(function (f) { return f.name; }), keeper: 9 };
  }

  function runWasm(src) {
    var compiled = compileToWasm(src);
    var out = [];
    return WebAssembly.instantiate(compiled.bytes, { env: { print: function (v) { out.push(v); } } })
      .then(function (r) { r.instance.exports.main(); return { output: out, byteCount: compiled.byteCount, keeper: 9 }; });
  }

  // ---------- C codegen (native road) ----------
  function compileToC(src) {
    var ast = parser()(src);
    var prog = splitProgram(ast);
    var fnNames = {}; prog.fns.forEach(function (f) { fnNames[f.name] = true; });
    function expr(e) {
      switch (e.k) {
        case 'num': return '(' + Math.trunc(e.v) + ')';
        case 'bool': return e.v ? '(1)' : '(0)';
        case 'var': return e.name;
        case 'neg': return '(-' + expr(e.v) + ')';
        case 'not': return '(!' + expr(e.v) + ')';
        case 'bin': return '(' + expr(e.l) + ' ' + e.op + ' ' + expr(e.r) + ')';
        case 'call':
          if (!fnNames[e.name]) throw new Error('MAAT compile: "' + e.name + '" is not a compiled MAAT fn (host builtins stay interpreter-only)');
          return e.name + '(' + e.args.map(expr).join(', ') + ')';
        default: throw new Error('MAAT compile: "' + e.k + '" not in compiled subset (interpreter still runs it)');
      }
    }
    function stmts(list, ind) {
      var out = [];
      list.forEach(function (s) {
        switch (s.k) {
          case 'let': case 'set': out.push(ind + s.name + ' = ' + expr(s.value) + ';'); break;
          case 'print': out.push(ind + 'printf("%d\\n", ' + expr(s.value) + ');'); break;
          case 'return': out.push(ind + 'return ' + expr(s.value) + ';'); break;
          case 'break': out.push(ind + 'break;'); break;
          case 'continue': out.push(ind + 'continue;'); break;
          case 'if':
            out.push(ind + 'if ' + expr(s.cond) + ' {');
            out.push.apply(out, stmts(s.then || [], ind + '  '));
            if (s.els && s.els.length) { out.push(ind + '} else {'); out.push.apply(out, stmts(s.els, ind + '  ')); }
            out.push(ind + '}'); break;
          case 'while':
            out.push(ind + 'while ' + expr(s.cond) + ' {');
            out.push.apply(out, stmts(s.body, ind + '  ')); out.push(ind + '}'); break;
          case 'for':
            out.push(ind + 'for (' + s.name + ' = ' + expr(s.from) + '; ' +
              '((' + expr(s.from) + ' <= ' + expr(s.to) + ') ? (' + s.name + ' <= ' + expr(s.to) + ') : (' + s.name + ' >= ' + expr(s.to) + ')); ' +
              s.name + ' += ((' + expr(s.from) + ' <= ' + expr(s.to) + ') ? 1 : -1)) {');
            out.push.apply(out, stmts(s.body, ind + '  ')); out.push(ind + '}'); break;
          case 'loop':
            out.push(ind + 'for (i = 0; i < ' + expr(s.count) + '; i++) {');
            out.push.apply(out, stmts(s.body, ind + '  ')); out.push(ind + '}'); break;
          case 'circuit': case 'flip': {
            var seq = s.k === 'circuit' ? CIRCUIT : FLIP;
            out.push(ind + '{ static const int __seq[] = {' + seq.join(',') + '};');
            out.push(ind + '  for (int __j = 0; __j < ' + seq.length + '; __j++) { n = __seq[__j];');
            out.push.apply(out, stmts(s.body, ind + '    '));
            out.push(ind + '  } }'); break;
          }
          case 'fn': break;
          default: throw new Error('MAAT compile: "' + s.k + '" not in compiled subset (interpreter still runs it)');
        }
      });
      return out;
    }
    function decls(list, params) {
      var map = {}, hidden = [];
      collectLocals(list, map, hidden);
      var names = Object.keys(map).filter(function (n) { return params.indexOf(n) < 0; });
      return names.length ? '  int ' + names.join(' = 0, ') + ' = 0;\n' : '';
    }
    var c = '/* Generated by MAAT compiler (duat/maat-wasm.js) — one MAAT code, native road. Keeper 9. */\n#include <stdio.h>\n';
    prog.fns.forEach(function (f) {
      c += 'static int ' + f.name + '(' + f.params.map(function (p) { return 'int ' + p; }).join(', ') + ');\n';
    });
    prog.fns.forEach(function (f) {
      c += 'static int ' + f.name + '(' + f.params.map(function (p) { return 'int ' + p; }).join(', ') + ') {\n' +
        decls(f.body, f.params) + stmts(f.body, '  ').join('\n') + '\n  return 0;\n}\n';
    });
    c += 'int main(void) {\n' + decls(prog.main, []) + stmts(prog.main, '  ').join('\n') + '\n  return 0;\n}\n';
    return c;
  }

  var BENCH_SRC = 'let s = 0; for i in 1..5000 { s = (s + i * 7) % 1000003; } print s; print keeper;';
  var DEMO_SRC = 'circuit { print n; } flip { print n; } print keeper; fn fib(n) { if (n < 2) { return n; } return fib(n - 1) + fib(n - 2); } print fib(15);';

  return { compileToWasm: compileToWasm, runWasm: runWasm, compileToC: compileToC,
    BENCH_SRC: BENCH_SRC, DEMO_SRC: DEMO_SRC, CIRCUIT: CIRCUIT, keeper: 9 };
});
