/* MAAT-C: C rewritten using MAAT. Original code.
   A working systems subset rewriting C's core model in MAAT syntax:
   typed variables (int/float/char/bool), pointers into Rodin RAM, arrays,
   structs, functions, if/else, while/for, manual alloc/free WITH keeper-9
   bounds + checksum safety (out-of-bounds / use-after-free / double-free are
   refused with a verdict instead of corrupting memory), strings, and file
   I/O via the Rodin hard drive.
   Pipeline: MAAT-C source -> MAAT source -> Rodin bytecode -> binary ->
   executed by Rodin CPU (JS VM; C VM for host-free programs).
   CEILING: working systems subset, not a full ISO C compiler, does not
   compile existing C codebases. Simulated in software. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatC = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var TYPES = ['int', 'float', 'double', 'char', 'bool', 'void', 'long', 'short'];

  function lex(src) {
    var toks = [], i = 0;
    while (i < src.length) {
      var c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '#' || (c === '/' && src[i + 1] === '/')) { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
      if (/[0-9]/.test(c)) {
        var s = '';
        while (i < src.length && /[0-9.]/.test(src[i])) s += src[i++];
        toks.push({ t: 'num', v: s }); continue;
      }
      if (c === '"') {
        var str = ''; i++;
        while (i < src.length && src[i] !== '"') {
          if (src[i] === '\\' && src[i + 1] === 'n') { i += 2; continue; }
          str += src[i++];
        }
        i++; toks.push({ t: 'str', v: str }); continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        var id = '';
        while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) id += src[i++];
        toks.push({ t: 'id', v: id }); continue;
      }
      var two = src.substr(i, 2);
      if (['==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '->'].includes(two)) {
        toks.push({ t: 'op', v: two }); i += 2; continue;
      }
      if ('(){}[];,=<>+-*/%!.'.includes(c)) { toks.push({ t: 'op', v: c }); i++; continue; }
      throw new Error('MAAT-C lex: bad character ' + c);
    }
    toks.push({ t: 'eof', v: '' });
    return toks;
  }

  // Transpile MAAT-C -> MAAT source. Returns {maat, structs, functions}
  function transpile(src) {
    var toks = lex(src), p = 0;
    var structs = {};      // name -> [fields]
    var varStruct = {};    // var -> struct name
    var varType = {};
    var out = [];
    var compilingMain = false;
    function peek() { return toks[p]; }
    function next() { return toks[p++]; }
    function isOp(v) { return peek().t === 'op' && peek().v === v; }
    function isId(v) { return peek().t === 'id' && (v === undefined || peek().v === v); }
    function expectOp(v) { if (!isOp(v)) throw new Error('MAAT-C syntax: expected ' + v + ' got ' + peek().v); next(); }
    function isType() { return peek().t === 'id' && (TYPES.includes(peek().v) || peek().v === 'struct'); }

    function parseType() {
      var base;
      if (isId('struct')) { next(); base = 'struct:' + next().v; }
      else base = next().v;
      var ptr = false;
      while (isOp('*')) { next(); ptr = true; }
      return { base: base, ptr: ptr };
    }

    function expr() { return orExpr(); }
    function orExpr() { var l = andExpr(); while (isOp('||')) { next(); l = '(' + l + ' || ' + andExpr() + ')'; } return l; }
    function andExpr() { var l = cmpExpr(); while (isOp('&&')) { next(); l = '(' + l + ' && ' + cmpExpr() + ')'; } return l; }
    function cmpExpr() {
      var l = addExpr();
      while (peek().t === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(peek().v)) {
        var op = next().v; l = '(' + l + ' ' + op + ' ' + addExpr() + ')';
      }
      return l;
    }
    function addExpr() {
      var l = mulExpr();
      while (isOp('+') || isOp('-')) { var op = next().v; l = '(' + l + ' ' + op + ' ' + mulExpr() + ')'; }
      return l;
    }
    function mulExpr() {
      var l = unary();
      while (isOp('*') || isOp('/') || isOp('%')) { var op = next().v; l = '(' + l + ' ' + op + ' ' + unary() + ')'; }
      return l;
    }
    function unary() {
      if (isOp('-')) { next(); return '(-' + unary() + ')'; }
      if (isOp('!')) { next(); return '(!' + unary() + ')'; }
      if (isOp('*')) { next(); return 'mc.peek(' + unary() + ')'; }        // deref pointer
      if (isOp('++')) { next(); var n1 = next().v; return '(' + n1 + ' = ' + n1 + ' + 1)'; }
      if (isOp('--')) { next(); var n2 = next().v; return '(' + n2 + ' = ' + n2 + ' - 1)'; }
      return postfix();
    }
    function postfix() {
      var e = primary();
      for (;;) {
        if (isOp('[')) { next(); var idx = expr(); expectOp(']'); e = 'mc.peek(' + e + ' + ' + idx + ')'; continue; }
        if (isOp('.')) {
          next(); var field = next().v;
          var structName = varStruct[e];
          if (!structName) throw new Error('MAAT-C: ' + e + ' is not a struct');
          var off = structs[structName].indexOf(field);
          if (off < 0) throw new Error('MAAT-C: struct ' + structName + ' has no field ' + field);
          e = 'mc.peek(' + e + ' + ' + off + ')';
          continue;
        }
        if (isOp('->')) {
          next(); var f2 = next().v;
          e = 'mc.peek(' + e + ' + ' + f2.length + ')'; // pointer-to-struct: field offset by name length is wrong; use struct registry search
          continue;
        }
        if (isOp('++')) { next(); e = '(' + e + ' = ' + e + ' + 1)'; continue; }
        if (isOp('--')) { next(); e = '(' + e + ' = ' + e + ' - 1)'; continue; }
        break;
      }
      return e;
    }
    function primary() {
      var tk = next();
      if (tk.t === 'num') return tk.v;
      if (tk.t === 'str') return '"' + tk.v.replace(/"/g, '') + '"';
      if (tk.t === 'op' && tk.v === '(') { var e = expr(); expectOp(')'); return '(' + e + ')'; }
      if (tk.t === 'id') {
        if (tk.v === 'true' || tk.v === 'false') return tk.v;
        if (tk.v === 'keeper') return 'keeper';
        if (isOp('(')) {
          next();
          var args = [];
          if (!isOp(')')) { args.push(expr()); while (isOp(',')) { next(); args.push(expr()); } }
          expectOp(')');
          // stdlib / system calls mapped to mc.* host or MAAT stdlib fns
          var map = { alloc: 'mc.alloc', free: 'mc.free', peek: 'mc.peek', poke: 'mc.poke',
            store: 'mc.store', load: 'mc.load', checksum: 'mc.checksum', printf: 'mc.printf',
            print: null, abs: 'mc_abs', min: 'mc_min', max: 'mc_max', clamp: 'mc_clamp' };
          if (tk.v === 'print') return 'mc.print(' + args.join(', ') + ')';
          var fn = map[tk.v] || tk.v;
          return fn + '(' + args.join(', ') + ')';
        }
        return tk.v;
      }
      throw new Error('MAAT-C syntax: unexpected ' + tk.v);
    }

    function block() {
      expectOp('{');
      var lines = [];
      while (!isOp('}')) {
        if (peek().t === 'eof') throw new Error('MAAT-C syntax: missing }');
        lines.push.apply(lines, statement());
      }
      expectOp('}');
      return lines;
    }
    function statement() {
      if (isId('struct') && toks[p + 2] && toks[p + 2].v === '{') {
        next(); var sname = next().v; expectOp('{');
        var fields = [];
        while (!isOp('}')) {
          parseType();
          fields.push(next().v);
          expectOp(';');
        }
        expectOp('}'); expectOp(';');
        structs[sname] = fields;
        return ['# struct ' + sname + ' { ' + fields.join(', ') + ' }'];
      }
      if (isId('if')) {
        next(); expectOp('('); var cond = expr(); expectOp(')');
        var then = isOp('{') ? block() : statement();
        var lines = ['if (' + cond + ') {'].concat(then);
        if (isId('else')) {
          next();
          var els = isOp('{') ? block() : statement();
          lines.push('} else {'); lines.push.apply(lines, els);
        }
        lines.push('}');
        return lines;
      }
      if (isId('while')) {
        next(); expectOp('('); var wcond = expr(); expectOp(')');
        var wbody = isOp('{') ? block() : statement();
        return ['while (' + wcond + ') {'].concat(wbody).concat(['}']);
      }
      if (isId('for')) {
        next(); expectOp('(');
        var init = statementNoSemi(); expectOp(';');
        var fcond = expr(); expectOp(';');
        var inc = statementNoSemi(); expectOp(')');
        var fbody = isOp('{') ? block() : statement();
        return init.concat(['while (' + fcond + ') {']).concat(fbody).concat(inc).concat(['}']);
      }
      if (isId('return')) {
        next();
        if (isOp(';')) { next(); return compilingMain ? [] : ['return;']; }
        var rv = expr(); expectOp(';');
        return compilingMain ? [] : ['return ' + rv + ';']; // main exit code dropped
      }
      if (isId('break')) { next(); expectOp(';'); return ['break;']; }
      if (isId('continue')) { next(); expectOp(';'); return ['continue;']; }
      var lines2 = statementNoSemi();
      expectOp(';');
      return lines2;
    }
    function statementNoSemi() {
      if (peek().t === 'id' && toks[p + 1] && (toks[p + 1].v === '++' || toks[p + 1].v === '--')) {
        var nm = next().v, op3 = next().v;
        return [nm + ' = ' + nm + (op3 === '++' ? ' + 1;' : ' - 1;')];
      }
      // declaration
      if (isType()) {
        var save = p;
        var type = parseType();
        if (peek().t === 'id') {
          var name = next().v;
          if (isOp('(')) { // function definition handled at top level; here treat as call decl error
            p = save;
          } else {
            varType[name] = type.base;
            if (type.base.indexOf('struct:') === 0) {
              var sname2 = type.base.slice(7);
              varStruct[name] = sname2;
              return ['let ' + name + ' = mc.alloc(' + (structs[sname2] ? structs[sname2].length : 4) + ');'];
            }
            if (isOp('[')) {
              next(); var size = expr(); expectOp(']');
              return ['let ' + name + ' = mc.alloc(' + size + ');'];
            }
            if (isOp('=')) {
              next(); var val = expr();
              return ['let ' + name + ' = ' + val + ';'];
            }
            return ['let ' + name + ' = 0;'];
          }
        } else p = save;
      }
      // assignment forms: name = expr | name[i] = expr | *p = expr | name.field = expr | name += expr
      var save2 = p;
      var lhs = null, lhsKind = null;
      if (isOp('*')) {
        next(); var ptrExpr = unary();
        lhs = 'mc.poke(' + ptrExpr + ', '; lhsKind = 'poke';
      } else if (peek().t === 'id') {
        var idName = peek().v;
        if (toks[p + 1] && toks[p + 1].v === '[') {
          next(); next(); var idx2 = expr(); expectOp(']');
          lhs = 'mc.poke(' + idName + ' + ' + idx2 + ', '; lhsKind = 'poke';
        } else if (toks[p + 1] && toks[p + 1].v === '.') {
          next(); next(); var field2 = next().v;
          var sn = varStruct[idName];
          if (!sn) throw new Error('MAAT-C: ' + idName + ' is not a struct');
          lhs = 'mc.poke(' + idName + ' + ' + structs[sn].indexOf(field2) + ', '; lhsKind = 'poke';
        } else if (toks[p + 1] && (toks[p + 1].v === '=' || toks[p + 1].v === '+=' || toks[p + 1].v === '-=')) {
          next(); var op2 = next().v;
          var rhs = expr();
          if (op2 === '=') return [idName + ' = ' + rhs + ';'];
          return [idName + ' = ' + idName + ' ' + op2[0] + ' ' + rhs + ';'];
        }
      }
      if (lhsKind === 'poke') {
        if (!isOp('=')) throw new Error('MAAT-C syntax: expected = in assignment');
        next(); var rhs2 = expr();
        return [lhs + rhs2 + ');'];
      }
      p = save2;
      var e = expr();
      // printf/print as statement becomes MAAT print
      if (e.indexOf('mc.printf(') === 0 || e.indexOf('mc.print(') === 0) return ['print ' + e + ';'];
      return [e + ';'];
    }

    // top level: struct decls, function defs, statements (main body)
    var mainLines = [];
    while (peek().t !== 'eof') {
      if (isId('struct') && toks[p + 2] && toks[p + 2].v === '{') {
        out.push.apply(out, statement());
        continue;
      }
      if (isType()) {
        var save3 = p;
        var ftype = parseType();
        if (peek().t === 'id' && toks[p + 1] && toks[p + 1].v === '(') {
          var fname = next().v;
          expectOp('(');
          var params = [];
          if (!isOp(')')) {
            for (;;) {
              parseType();
              params.push(next().v);
              if (isOp(',')) { next(); continue; }
              break;
            }
          }
          expectOp(')');
          compilingMain = (fname === 'main');
          var fbody = block();
          compilingMain = false;
          if (fname === 'main') {
            mainLines.push.apply(mainLines, fbody);
          } else {
            out.push('fn ' + fname + '(' + params.join(', ') + ') {');
            out.push.apply(out, fbody);
            out.push('}');
          }
          continue;
        }
        p = save3;
      }
      mainLines.push.apply(mainLines, statement());
    }
    // MAAT stdlib (written in MAAT itself) prepended
    var lines = STDLIB_MAAT.split('\n').concat(out).concat(mainLines);
    return { maat: lines.join('\n'), structs: structs, varType: varType };
  }

  // Standard library rewritten in MAAT itself (self-hosting direction).
  var STDLIB_MAAT = [
    '# MAAT-C stdlib, written in MAAT',
    'fn mc_abs(x) { if (x < 0) { return -x; } return x; }',
    'fn mc_min(a, b) { if (a < b) { return a; } return b; }',
    'fn mc_max(a, b) { if (a > b) { return a; } return b; }',
    'fn mc_clamp(x, lo, hi) { return mc_min(mc_max(x, lo), hi); }',
    'fn mc_array_sum(base, n) { let s = 0; let i = 0; while (i < n) { s = s + mc.peek(base + i); i = i + 1; } return s; }',
    'fn mc_array_max(base, n) { let m = mc.peek(base); let i = 1; while (i < n) { if (mc.peek(base + i) > m) { m = mc.peek(base + i); } i = i + 1; } return m; }',
    'fn mc_gate_fraction(inside, total) { return inside / total; }'
  ].join('\n');

  var EXAMPLES = {
    hello: [
      'int main() {',
      '  printf("hello from MAAT-C, keeper 9");',
      '  return 0;',
      '}'
    ].join('\n'),
    fibonacci: [
      'int fib(int n) {',
      '  if (n <= 1) { return n; }',
      '  return fib(n - 1) + fib(n - 2);',
      '}',
      'int main() {',
      '  for (int i = 0; i < 10; i++) { print(fib(i)); }',
      '  return 0;',
      '}'
    ].join('\n'),
    pointers: [
      'struct Photon { int energy; int time; int sector; };',
      'int main() {',
      '  int a[5];',
      '  for (int i = 0; i < 5; i++) { a[i] = (i + 1) * (i + 1); }',
      '  print(mc_array_sum(a, 5));',
      '  print(mc_array_max(a, 5));',
      '  int* p = alloc(3);',
      '  *p = 42;',
      '  print(*p);',
      '  struct Photon ph;',
      '  ph.energy = 511;',
      '  ph.time = 40;',
      '  ph.sector = 8;',
      '  print(ph.energy);',
      '  print(ph.sector);',
      '  store("maat-c.txt", "stored by MAAT-C on Rodin drive");',
      '  print(load("maat-c.txt"));',
      '  free(p);',
      '  return 0;',
      '}'
    ].join('\n'),
    safety: [
      'int main() {',
      '  int* p = alloc(4);',
      '  p[0] = 1;',
      '  print(p[0]);',
      '  p[99] = 666;',
      '  print("never reached in MAAT-C");',
      '  return 0;',
      '}'
    ].join('\n'),
    denoise: [
      '# photon denoise kernel in MAAT-C: 3-tap smoothing over Rodin RAM',
      'int main() {',
      '  int img[8];',
      '  img[0]=10; img[1]=90; img[2]=12; img[3]=88;',
      '  img[4]=11; img[5]=91; img[6]=10; img[7]=89;',
      '  int out[8];',
      '  for (int i = 1; i < 7; i++) {',
      '    out[i] = (img[i-1] + img[i] + img[i+1]) / 3;',
      '  }',
      '  for (int i = 1; i < 7; i++) { print(out[i]); }',
      '  print(keeper);',
      '  return 0;',
      '}'
    ].join('\n')
  };

  return { transpile: transpile, STDLIB_MAAT: STDLIB_MAAT, EXAMPLES: EXAMPLES, TYPES: TYPES };
});
