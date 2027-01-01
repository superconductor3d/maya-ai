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
    if ('(){};,=<>+-*/%!'.includes(c)) { toks.push({ t: 'op', v: c }); i++; continue; }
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

if (typeof module !== 'undefined') module.exports = { lex, parseMaatLang, runMaat, runMaat2, CIRCUIT };
