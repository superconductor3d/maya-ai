/* MAAT standard library + safe layer + maat.pkg packages.
   Jawanza Charles, Superconductor 3D LLC. One code: MAAT. Keeper 9.

   The library functions below are written IN MAAT (MAAT_SOURCE_STDLIB) and
   run through the real interpreter (runMaat) — no JS reimplementation.
   MAAT has numbers, strings, booleans and null; it has no array type and
   no string indexing/length builtin, so:
     - "arrays" are packed-digit numbers: sentinel 1 followed by one digit
       (0-9) per element. [3,1,4] is 1314, [] is 1. Max 14 elements
       (15 significant decimal digits stay exact).
     - string functions use concatenation/comparison only (repeat, join,
       wrap, label, bars). Reverse/substring/length are NOT claimed:
       they need a lexer/builtin change in lang.js (see fuzz report).
     - file-safe functions build names from pieces; the JS validators in
       this module (safeFileName/sanitizeFileName) are the gate, because
       MAAT string code cannot inspect characters.

   The safe layer (guardSource/runMaatSafe/simplifySafe/decodeSafe/
   unpackSafe) fixes, in this new module only, weaknesses the property/
   adversarial fuzz (maat-fuzz-test.js) found in lang.js: empty-body
   huge loop/for hangs, fib()/mc.alloc() with no step limit, simplify
   changing string-identity / loop-i / backslash / NaN / 1e21 programs,
   glyph decode ignoring surrounding text and wrapping bytes > 255,
   packed LZ match-length bombs, and prototype-chain builtin lookups
   (constructor/toString/...). Exact lang.js fixes are in the fuzz report.
   Honest limit: runMaatSafe is a preflight guard, not a sandbox. Code
   that passes the guard can still burn CPU until the interpreter step
   limit; run truly untrusted code in a worker/child with a timeout.

   Package format "maat.pkg": one JSON document
     { format: "maat.pkg/1",
       manifest: { name, version, description, entry, exports, keeper: 9,
                   created },
       source: "<MAAT source>",
       provenance: { algo, sourceHash, prevHash, chainHash, keeper: 9 } }
   chainHash = hash(prevHash | canonical(manifest) | sourceHash | keeper:9)
   so tampering with manifest, source or chain position is refused.
   verifyPackage() never throws. runPackage() verifies before running.

   UMD, like the other duat modules. Browser global: MaatStdlib.
   Load order in browser: lang.js (and optionally maat-chain.js /
   maat-binary.js for checkKeeperInvariants) before this file. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatStdlib = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEEPER = 9;
  var CIRCUIT = [1, 2, 4, 8, 7, 5];
  var GLYPHS = ['𓏺', '𓏻', '𓏼', '𓏽', '𓏾', '𓏿', '𓐀', '𓐁', '𓐂'];

  var LIMITS = {
    sourceBytes: 65536,        // guardSource default cap
    packageBytes: 1048576,     // whole .maat.pkg JSON cap
    packageSourceBytes: 262144,
    encodeBytes: 6560,         // maatEncode header: 4 nonary digits of length
    packedOrigBytes: 500000,   // maatPack header: 6 nonary digits (max 531440)
    depth: 200,                // bracket nesting cap (parser/eval recursion)
    loopLiteral: 200000,       // literal loop/for span cap (~step limit)
    fibLiteral: 10000,
    stringArgChars: 1000
  };

  // ------------------------------------------------------------------
  // MAAT_SOURCE_STDLIB — the standard library, written in MAAT.
  // Every function is exercised through runMaat in maat-fuzz-test.js.
  // ------------------------------------------------------------------
  var MAAT_SOURCE_STDLIB = [
    '# MAAT standard library (in MAAT). Keeper 9.',
    '# ---- math ----',
    'fn absNum(x) { if (x < 0) { return 0 - x; } return x; }',
    'fn signNum(x) { if (x > 0) { return 1; } if (x < 0) { return 0 - 1; } return 0; }',
    'fn min2(a, b) { if (a < b) { return a; } return b; }',
    'fn max2(a, b) { if (a > b) { return a; } return b; }',
    'fn min3(a, b, c) { return min2(min2(a, b), c); }',
    'fn max3(a, b, c) { return max2(max2(a, b), c); }',
    'fn clampNum(x, lo, hi) { return min2(max2(x, lo), hi); }',
    'fn betweenNum(x, lo, hi) { return x >= lo && x <= hi; }',
    'fn isEvenNum(n) { return n % 2 == 0; }',
    'fn isOddNum(n) { return n % 2 != 0; }',
    // floor via remainder + correction: O(1), exact while |x| < 2^52
    // (a step-halving version burned the interpreter step limit inside
    // arrGet/arrSortAsc; the fuzz caught that).
    'fn floorNum(x) {',
    '  if (x < 0) { return 0 - ceilNum(0 - x); }',
    '  let f = x - x % 1;',
    '  while (f > x) { f = f - 1; }',
    '  while (f + 1 <= x) { f = f + 1; }',
    '  return f;',
    '}',
    'fn ceilNum(x) { if (x < 0) { return 0 - floorNum(0 - x); }',
    '  let f = floorNum(x); if (f == x) { return f; } return f + 1; }',
    'fn truncNum(x) { if (x < 0) { return ceilNum(x); } return floorNum(x); }',
    'fn roundNum(x) { return floorNum(x + 0.5); }',
    'fn modPos(a, b) { let r = a % b; if (r < 0) { r = r + absNum(b); } return r; }',
    'fn powInt(base, n) {',
    '  if (n < 0) { return 1 / powInt(base, 0 - n); }',
    '  let r = 1; let i = 0;',
    '  while (i < n) { r = r * base; i = i + 1; }',
    '  return r;',
    '}',
    'fn sqrtNum(x) {',
    '  if (x < 0) { return 0 - 1; }',
    '  if (x == 0) { return 0; }',
    '  let g = x / 2; if (g < 1) { g = 1; }',
    '  let i = 0;',
    '  while (i < 60) { g = (g + x / g) / 2; i = i + 1; }',
    '  return g;',
    '}',
    'fn hypot2(a, b) { return sqrtNum(a * a + b * b); }',
    'fn gcdNum(a, b) {',
    '  a = absNum(truncNum(a)); b = absNum(truncNum(b));',
    '  while (b != 0) { let t = a % b; a = b; b = t; }',
    '  return a;',
    '}',
    'fn lcmNum(a, b) { if (a == 0 || b == 0) { return 0; } return absNum(a * b) / gcdNum(a, b); }',
    'fn isPrimeNum(n) {',
    '  if (n < 2) { return false; }',
    '  let i = 2;',
    '  while (i * i <= n) { if (n % i == 0) { return false; } i = i + 1; }',
    '  return true;',
    '}',
    'fn factorialNum(n) { let r = 1; let i = 2; while (i <= n) { r = r * i; i = i + 1; } return r; }',
    'fn sumToNum(n) { return n * (n + 1) / 2; }',
    'fn avg2(a, b) { return (a + b) / 2; }',
    'fn avg3(a, b, c) { return (a + b + c) / 3; }',
    'fn percentOf(part, whole) { if (whole == 0) { return 0; } return part * 100 / whole; }',
    'fn lerpNum(a, b, t) { return a + (b - a) * t; }',
    'fn approxEq(a, b, eps) { return absNum(a - b) <= eps; }',
    'fn digitSumNum(n) {',
    '  n = absNum(truncNum(n)); let s = 0;',
    '  while (n > 0) { s = s + n % 10; n = floorNum(n / 10); }',
    '  return s;',
    '}',
    'fn digitalRoot9(n) {',
    '  n = absNum(truncNum(n));',
    '  while (n > 9) { n = digitSumNum(n); }',
    '  return n;',
    '}',
    'fn circuitNext(n) { return digitalRoot9(n * 2); }',
    'fn flip36(n) { if (n == 3) { return 6; } if (n == 6) { return 3; } return digitalRoot9(n * 2); }',
    'fn keeperCheck(n) { return digitalRoot9(n) == keeper; }',
    '# ---- strings (concat/compare only: MAAT has no index/length) ----',
    'fn strRepeat(s, n) { let r = ""; let i = 0; while (i < n) { r = r + s; i = i + 1; } return r; }',
    'fn strConcat2(a, b) { return a + b; }',
    'fn strConcat3(a, b, c) { return a + b + c; }',
    'fn strEq(a, b) { return a == b; }',
    'fn strEmpty(s) { return s == ""; }',
    'fn strWrap(s, left, right) { return left + s + right; }',
    'fn strJoin2(a, sep, b) { return a + sep + b; }',
    'fn strJoin3(a, sep, b, c) { return a + sep + b + sep + c; }',
    'fn strChoose(cond, a, b) { if (cond) { return a; } return b; }',
    'fn strYesNo(cond) { if (cond) { return "yes"; } return "no"; }',
    'fn strLabel(label, value) { return label + ": " + value; }',
    'fn strBar(n) { return strRepeat("|", n); }',
    'fn strAppendRepeat(s, pad, n) { return s + strRepeat(pad, n); }',
    'fn strPrependRepeat(s, pad, n) { return strRepeat(pad, n) + s; }',
    '# ---- arrays: packed digits, sentinel 1, one digit 0-9 per element ----',
    'fn arrEmpty() { return 1; }',
    'fn arrFrom1(a) { return 10 + a; }',
    'fn arrFrom2(a, b) { return 100 + a * 10 + b; }',
    'fn arrFrom3(a, b, c) { return 1000 + a * 100 + b * 10 + c; }',
    // arrLen by thresholds and digit extraction inline: nested fn calls
    // per digit burned the 100k step limit in arrSortAsc (fuzz-caught).
    'fn pow10Num(k) {',
    '  if (k <= 0) { return 1; } if (k == 1) { return 10; } if (k == 2) { return 100; }',
    '  if (k == 3) { return 1000; } if (k == 4) { return 10000; } if (k == 5) { return 100000; }',
    '  if (k == 6) { return 1000000; } if (k == 7) { return 10000000; }',
    '  if (k == 8) { return 100000000; } if (k == 9) { return 1000000000; }',
    '  if (k == 10) { return 10000000000; } if (k == 11) { return 100000000000; }',
    '  if (k == 12) { return 1000000000000; } if (k == 13) { return 10000000000000; }',
    '  return 100000000000000;',
    '}',
    'fn arrLen(a) {',
    '  if (a >= 100000000000000) { return 14; } if (a >= 10000000000000) { return 13; }',
    '  if (a >= 1000000000000) { return 12; } if (a >= 100000000000) { return 11; }',
    '  if (a >= 10000000000) { return 10; } if (a >= 1000000000) { return 9; }',
    '  if (a >= 100000000) { return 8; } if (a >= 10000000) { return 7; }',
    '  if (a >= 1000000) { return 6; } if (a >= 100000) { return 5; }',
    '  if (a >= 10000) { return 4; } if (a >= 1000) { return 3; }',
    '  if (a >= 100) { return 2; } if (a >= 10) { return 1; } return 0;',
    '}',
    'fn arrGet(a, i) {',
    '  let len = arrLen(a);',
    '  if (i < 0 || i >= len) { return 0 - 1; }',
    '  let t = a / pow10Num(len - 1 - i) % 10;',
    '  return t - t % 1;',
    '}',
    'fn arrSet(a, i, v) {',
    '  let len = arrLen(a);',
    '  if (i < 0 || i >= len || v < 0 || v > 9) { return a; }',
    '  let div = pow10Num(len - 1 - i);',
    '  let t = a / div % 10;',
    '  return a + (v - (t - t % 1)) * div;',
    '}',
    'fn arrPush(a, v) { if (v < 0 || v > 9) { return a; } return a * 10 + v; }',
    'fn arrPop(a) { if (arrLen(a) == 0) { return a; } let t = a / 10; return t - t % 1; }',
    'fn arrLast(a) { let len = arrLen(a); if (len == 0) { return 0 - 1; } return arrGet(a, len - 1); }',
    'fn arrSum(a) { let s = 0; let i = 0; let len = arrLen(a);',
    '  while (i < len) { s = s + arrGet(a, i); i = i + 1; } return s; }',
    'fn arrProduct(a) { let p = 1; let i = 0; let len = arrLen(a);',
    '  while (i < len) { p = p * arrGet(a, i); i = i + 1; } return p; }',
    'fn arrMax(a) { let m = 0 - 1; let i = 0; let len = arrLen(a);',
    '  while (i < len) { m = max2(m, arrGet(a, i)); i = i + 1; } return m; }',
    'fn arrMin(a) { let m = 10; let i = 0; let len = arrLen(a);',
    '  while (i < len) { m = min2(m, arrGet(a, i)); i = i + 1; }',
    '  if (len == 0) { return 0 - 1; } return m; }',
    'fn arrContains(a, v) { return arrIndexOf(a, v) >= 0; }',
    'fn arrIndexOf(a, v) { let i = 0; let len = arrLen(a);',
    '  while (i < len) { if (arrGet(a, i) == v) { return i; } i = i + 1; } return 0 - 1; }',
    'fn arrCountOf(a, v) { let c = 0; let i = 0; let len = arrLen(a);',
    '  while (i < len) { if (arrGet(a, i) == v) { c = c + 1; } i = i + 1; } return c; }',
    'fn arrReverse(a) { let r = 1; let i = arrLen(a) - 1;',
    '  while (i >= 0) { r = arrPush(r, arrGet(a, i)); i = i - 1; } return r; }',
    'fn arrMapInc(a) { let r = 1; let i = 0; let len = arrLen(a);',
    '  while (i < len) { r = arrPush(r, (arrGet(a, i) + 1) % 10); i = i + 1; } return r; }',
    'fn arrMapDoubleRoot(a) { let r = 1; let i = 0; let len = arrLen(a);',
    '  while (i < len) { r = arrPush(r, digitalRoot9(arrGet(a, i) * 2)); i = i + 1; } return r; }',
    'fn arrSortAsc(a) {',
    '  let len = arrLen(a); let i = 0;',
    '  while (i < len) {',
    '    let j = 0;',
    '    while (j + 1 < len - i) {',
    '      if (arrGet(a, j) > arrGet(a, j + 1)) {',
    '        let t = arrGet(a, j);',
    '        a = arrSet(a, j, arrGet(a, j + 1));',
    '        a = arrSet(a, j + 1, t);',
    '      }',
    '      j = j + 1;',
    '    }',
    '    i = i + 1;',
    '  }',
    '  return a;',
    '}',
    'fn arrIsCircuit(a) { return a == 1124875; }',
    '# ---- file-safe name building (validate pieces with safeFileName) ----',
    'fn fileKey(ns, name) { return ns + "-" + name; }',
    'fn fileExtName(base, ext) { return base + "." + ext; }',
    'fn isSafeExt(ext) {',
    '  return ext == "maat" || ext == "txt" || ext == "json" || ext == "pkg" ||',
    '         ext == "stl" || ext == "obj" || ext == "md";',
    '}',
    'fn keeperStamp(name) { return name + "-keeper9"; }',
    'fn versionTag(major, minor, patch) { return "v" + major + "." + minor + "." + patch; }'
  ].join('\n');

  function listStdlibFunctions() {
    var names = [], re = /^fn\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/gm, m;
    while ((m = re.exec(MAAT_SOURCE_STDLIB)) !== null) names.push(m[1]);
    return names;
  }

  // ------------------------------------------------------------------
  // Lazy host-module resolution (Node require, browser globals).
  // ------------------------------------------------------------------
  function lazyRequire(path) {
    if (typeof module === 'object' && typeof require !== 'undefined') {
      try { return require(path); } catch (e) { return null; }
    }
    return null;
  }
  function langLib() {
    var lib = lazyRequire('./lang.js');
    if (lib) return lib;
    if (typeof globalThis !== 'undefined' && typeof globalThis.runMaat === 'function')
      return { runMaat: globalThis.runMaat, maatSimplify: globalThis.MaatCode && globalThis.MaatCode.simplify,
               maatEncode: globalThis.MaatCode && globalThis.MaatCode.encode,
               maatPack: globalThis.MaatCode && globalThis.MaatCode.pack };
    return null;
  }
  function needLang() {
    var lib = langLib();
    if (!lib || typeof lib.runMaat !== 'function')
      throw new Error('MAAT stdlib: duat/lang.js not loaded');
    return lib;
  }
  function utf8Len(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
    return unescape(encodeURIComponent(s)).length;
  }
  function utf8Bytes(s) {
    if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(s));
    var bin = unescape(encodeURIComponent(s)), out = [];
    for (var i = 0; i < bin.length; i++) out.push(bin.charCodeAt(i));
    return out;
  }

  // ------------------------------------------------------------------
  // Canonical encoding with circular detection (chain.canonical recurses
  // forever on circular input; this one refuses).
  // ------------------------------------------------------------------
  function canonicalSafe(v) {
    var seen = new Set();
    function enc(x) {
      if (x === undefined || x === null) return 'null';
      if (typeof x === 'number') {
        if (Number.isNaN(x)) return '"NaN"';
        if (!Number.isFinite(x)) return x > 0 ? '"Infinity"' : '"-Infinity"';
        if (Object.is(x, -0)) return '"-0"';
        return JSON.stringify(x);
      }
      if (typeof x === 'bigint') return JSON.stringify(x.toString() + 'n');
      if (typeof x === 'string' || typeof x === 'boolean') return JSON.stringify(x);
      if (typeof x === 'object') {
        if (seen.has(x)) throw new Error('MAAT verdict: circular structure refused, keeper 9');
        seen.add(x);
        var out;
        if (Array.isArray(x)) out = '[' + x.map(enc).join(',') + ']';
        else out = '{' + Object.keys(x).sort().map(function (k) {
          return JSON.stringify(k) + ':' + enc(x[k]);
        }).join(',') + '}';
        seen.delete(x);
        return out;
      }
      return JSON.stringify(String(x));
    }
    return enc(v);
  }

  // Provenance hash: SHA-256 under Node, labeled FNV-1a64 fallback in
  // browser (same policy as maat-chain.js; never presented as SHA-256).
  function fnv1a64(str) {
    var h = 0xcbf29ce484222325n, prime = 0x100000001b3n, mask = 0xffffffffffffffffn;
    var bytes = utf8Bytes(str);
    for (var i = 0; i < bytes.length; i++) { h ^= BigInt(bytes[i]); h = (h * prime) & mask; }
    var hex = h.toString(16);
    while (hex.length < 16) hex = '0' + hex;
    return hex;
  }
  function hashProvenance(str) {
    var crypto = lazyRequire('crypto');
    if (crypto && crypto.createHash)
      return { hash: crypto.createHash('sha256').update(String(str), 'utf8').digest('hex'), algo: 'sha256' };
    return { hash: fnv1a64(String(str)), algo: 'fnv1a64-fallback' };
  }
  function hashWithAlgo(str, algo) {
    if (algo === 'sha256') {
      var crypto = lazyRequire('crypto');
      if (crypto && crypto.createHash)
        return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
      return null; // browser: verify with a Node/coordinator pass, stated plainly
    }
    if (algo === 'fnv1a64-fallback') return fnv1a64(String(str));
    return null;
  }

  // ------------------------------------------------------------------
  // Source guard + safe runner.
  // ------------------------------------------------------------------
  function stripStringsAndComments(src) {
    // MAAT lexer: strings end at the next '"' (no escapes), # and //
    // comments run to end of line. Mirror that exactly for scanning.
    var out = '', i = 0, unterminated = false;
    while (i < src.length) {
      var c = src[i];
      if (c === '"') {
        out += '""'; i++;
        while (i < src.length && src[i] !== '"') { out += src[i] === '\n' ? '\n' : ' '; i++; }
        if (i >= src.length) unterminated = true; else i++;
        continue;
      }
      if (c === '#' || (c === '/' && src[i + 1] === '/')) {
        while (i < src.length && src[i] !== '\n') { out += ' '; i++; }
        continue;
      }
      out += c; i++;
    }
    return { code: out, unterminated: unterminated };
  }

  function guardSource(src, opts) {
    opts = opts || {};
    var errors = [], warnings = [];
    if (typeof src !== 'string') return { ok: false, errors: ['source is not a string'], warnings: warnings };
    var maxBytes = opts.maxBytes || LIMITS.sourceBytes;
    if (utf8Len(src) > maxBytes) errors.push('source exceeds ' + maxBytes + ' bytes');
    if (/[\0-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(src)) errors.push('source contains control characters');
    var stripped = stripStringsAndComments(src);
    if (stripped.unterminated) errors.push('unterminated string literal');
    var code = stripped.code;
    // Nesting depth (parser and evaluator recurse per level).
    var depth = 0, maxDepth = 0;
    for (var i = 0; i < code.length; i++) {
      if ('({['.indexOf(code[i]) >= 0) { depth++; if (depth > maxDepth) maxDepth = depth; }
      else if (')}]'.indexOf(code[i]) >= 0) depth--;
    }
    if (maxDepth > (opts.maxDepth || LIMITS.depth))
      errors.push('nesting depth ' + maxDepth + ' exceeds ' + (opts.maxDepth || LIMITS.depth));
    // Host namespaces: side effects / nested execution / unbounded builtins.
    var allowHost = opts.allowHost || [];
    var hostRe = /\b(rodin|photon|forge|maya|universe|mc|maatc|binary|quantum|alien|maat)\s*\./g, hm;
    while ((hm = hostRe.exec(code)) !== null) {
      if (allowHost.indexOf(hm[1]) < 0)
        errors.push('host call ' + hm[1] + '.* not allowed in safe mode (allowHost to permit)');
    }
    // Prototype-chain builtin lookups in lang.js (BUILTINS['constructor']
    // etc. resolve through Object.prototype). Refuse those names.
    if (/\b(constructor|toString|valueOf|hasOwnProperty|isPrototypeOf|propertyIsEnumerable|__defineGetter__|__lookupGetter__)\s*\(/.test(code))
      errors.push('reserved prototype name called as function');
    if (/\b(let|fn)\s+(__proto__|constructor|prototype)\b/.test(code))
      errors.push('reserved prototype name declared');
    // fib() has no step limit in lang.js: literal argument only, capped.
    var fibRe = /\bfib\s*\(\s*([^)]*)\)/g, fm;
    while ((fm = fibRe.exec(code)) !== null) {
      var arg = fm[1].trim();
      if (!/^\d+$/.test(arg) || Number(arg) > LIMITS.fibLiteral)
        errors.push('fib() argument must be a literal <= ' + LIMITS.fibLiteral + ' in safe mode');
    }
    // Empty-body loop/for never increments the interpreter step counter:
    // a huge literal count hangs. Dynamic counts can hide the same hang.
    var loopRe = /\bloop\s+([^\s{;]+)/g, lm;
    while ((lm = loopRe.exec(code)) !== null) {
      if (/^\d+(\.\d+)?$/.test(lm[1])) {
        if (Number(lm[1]) > LIMITS.loopLiteral) errors.push('loop count ' + lm[1] + ' exceeds safe cap');
      } else if (!opts.allowDynamicLoops) {
        errors.push('dynamic loop count "' + lm[1] + '" not allowed in safe mode (allowDynamicLoops to permit)');
      }
    }
    var forRe = /\bfor\s+[A-Za-z_]\w*\s+in\s+([^\s{;]+)\s*\.\.\s*([^\s{;]+)/g, rm;
    while ((rm = forRe.exec(code)) !== null) {
      var a = rm[1], b = rm[2];
      if (/^-?\d+(\.\d+)?$/.test(a) && /^-?\d+(\.\d+)?$/.test(b)) {
        if (Math.abs(Number(b) - Number(a)) > LIMITS.loopLiteral)
          errors.push('for range span exceeds safe cap');
      } else if (!opts.allowDynamicLoops) {
        errors.push('dynamic for range not allowed in safe mode (allowDynamicLoops to permit)');
      }
    }
    // Exponential string doubling outruns the step limit (memory first).
    if (!opts.allowStringDoubling && /\b([A-Za-z_]\w*)\s*=\s*\1\s*\+\s*\1\b/.test(code))
      errors.push('string-doubling assignment s = s + s not allowed in safe mode');
    return { ok: errors.length === 0, errors: errors, warnings: warnings };
  }

  function runMaatSafe(src, opts) {
    var guard = guardSource(src, opts);
    if (!guard.ok) throw new Error('MAAT verdict: safe-mode refusal: ' + guard.errors.join('; ') + ', keeper 9');
    try {
      return needLang().runMaat(src);
    } catch (e) {
      if (e instanceof RangeError)
        throw new Error('MAAT verdict: recursion/stack limit refused gracefully (' + e.message + '), keeper 9');
      throw e;
    }
  }

  function withStdlib(src) { return MAAT_SOURCE_STDLIB + '\n' + String(src); }
  function runWithStdlib(src, opts) { return runMaatSafe(withStdlib(src), opts); }

  function encodeArg(v) {
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) throw new Error('MAAT stdlib: non-finite numeric argument refused');
      return String(v);
    }
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'string') {
      // lang.js lexer has no string escapes: a quote/backslash/control in
      // an interpolated literal would break out of the string. Refuse.
      if (v.length > LIMITS.stringArgChars || /["\\\0-\x1F\x7F]/.test(v))
        throw new Error('MAAT stdlib: string argument contains quote/backslash/control or is too long - refused (lexer has no escapes)');
      return '"' + v + '"';
    }
    throw new Error('MAAT stdlib: unsupported argument type ' + typeof v);
  }
  function callStdlib(name, args) {
    if (listStdlibFunctions().indexOf(name) < 0)
      throw new Error('MAAT stdlib: unknown stdlib function ' + name);
    var encoded = (args || []).map(encodeArg).join(',');
    return runWithStdlib('print ' + name + '(' + encoded + ');')[0];
  }

  // Simplify only when equivalence is proven by running both forms.
  // lang.js maatSimplify alone changes some programs (see fuzz report);
  // this wrapper falls back to the original instead of shipping a change.
  function simplifySafe(src, opts) {
    var lib = needLang();
    var guard = guardSource(src, opts);
    if (!guard.ok) return { code: String(src), simplified: false, reason: 'guard: ' + guard.errors.join('; ') };
    var baseline;
    try { baseline = runMaatSafe(src, opts); }
    catch (e) { return { code: String(src), simplified: false, reason: 'original does not run clean: ' + e.message }; }
    var candidate;
    try { candidate = lib.maatSimplify(String(src)); }
    catch (e) { return { code: String(src), simplified: false, reason: 'simplify failed: ' + e.message }; }
    if (candidate === String(src)) return { code: candidate, simplified: false, reason: 'already simple' };
    try {
      var out = runMaatSafe(candidate, opts);
      if (canonicalSafe(out) !== canonicalSafe(baseline))
        return { code: String(src), simplified: false,
                 reason: 'MAAT verdict: simplified output differs - refused, keeper 9',
                 baseline: baseline, candidateOutput: out, candidate: candidate };
    } catch (e) {
      return { code: String(src), simplified: false,
               reason: 'MAAT verdict: simplified form does not run - refused, keeper 9: ' + e.message,
               candidate: candidate };
    }
    return { code: candidate, simplified: true, reason: 'output equivalence verified', baseline: baseline };
  }

  // ------------------------------------------------------------------
  // Strict glyph decode / packed unpack (lang.js versions ignore
  // surrounding text, wrap bytes > 255, accept any pack mode digit,
  // and check LZ lengths only after allocating). These refuse first.
  // ------------------------------------------------------------------
  function strictGlyphDigits(text, headerNeedle) {
    if (typeof text !== 'string') throw new Error('MAAT verdict: glyph code is not text - refused, keeper 9');
    if (text.length > 4000000) throw new Error('MAAT verdict: glyph code too large - refused, keeper 9');
    var lines = text.trim().split(/\r?\n/);
    if (!lines.length || lines[0].indexOf(headerNeedle) < 0)
      throw new Error('MAAT verdict: missing MAAT CODE header - refused, keeper 9');
    var digits = [];
    for (var i = 1; i < lines.length; i++) {
      var line = lines[i].trim();
      if (line.indexOf('circuit ') === 0) {
        if (i !== lines.length - 1 || !/^circuit [| ]+ flip [| ]+ keeper [|]+$/.test(line))
          throw new Error('MAAT verdict: malformed bars line / trailing content - refused, keeper 9');
        continue;
      }
      var chars = Array.from(line);
      for (var j = 0; j < chars.length; j++) {
        if (chars[j] === ' ') continue;
        var idx = GLYPHS.indexOf(chars[j]);
        if (idx < 0) throw new Error('MAAT verdict: non-glyph content in code body - refused, keeper 9');
        digits.push(idx);
      }
    }
    return digits;
  }
  function digitsNum(digits, off, w) {
    var n = 0;
    for (var i = 0; i < w; i++) n = n * 9 + digits[off + i];
    return n;
  }
  function fnvMod(bytes, mod) {
    var h = 2166136261;
    bytes.forEach(function (b) { h ^= b; h = Math.imul(h, 16777619); });
    return (h >>> 0) % mod;
  }
  function fatalUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined')
      return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
    var s = Buffer.from(bytes).toString('utf8');
    if (Buffer.from(s, 'utf8').length !== bytes.length)
      throw new Error('MAAT verdict: invalid UTF-8 payload - refused, keeper 9');
    return s;
  }

  function encodeSafe(src) {
    var lib = needLang();
    if (typeof src !== 'string' || utf8Len(src) > LIMITS.encodeBytes)
      throw new Error('MAAT verdict: encode input exceeds ' + LIMITS.encodeBytes + ' bytes (header length field) - refused, keeper 9');
    var code = lib.maatEncode(src);
    if (decodeSafe(code) !== src) throw new Error('MAAT verdict: encode round-trip mismatch - refused, keeper 9');
    return code;
  }
  function decodeSafe(text) {
    var digits = strictGlyphDigits(text, 'MAAT CODE');
    if (digits.length < 20) throw new Error('MAAT verdict: code too short - refused, keeper 9');
    var ver = digitsNum(digits, 0, 2), gw = digitsNum(digits, 2, 2), gh = digitsNum(digits, 4, 2),
        bits = digitsNum(digits, 6, 4), len = digitsNum(digits, 10, 4), chk = digitsNum(digits, 14, 2);
    var primes = digits.slice(16, 20);
    if (ver !== 1 || gw !== 23 || gh !== 73 || bits !== 1679 || primes.join(',') !== '2,3,5,7')
      throw new Error('MAAT verdict: codex bootstrap header mismatch - refused, keeper 9');
    if (len > LIMITS.encodeBytes) throw new Error('MAAT verdict: declared length too large - refused, keeper 9');
    var payload = digits.slice(20);
    if (payload.length !== len * 3)
      throw new Error('MAAT verdict: length mismatch ' + payload.length + ' glyphs for ' + len + ' bytes - refused, keeper 9');
    var bytes = [];
    for (var i = 0; i < len; i++) {
      var b = payload[i * 3] * 81 + payload[i * 3 + 1] * 9 + payload[i * 3 + 2];
      if (b > 255) throw new Error('MAAT verdict: glyph byte value ' + b + ' > 255 - refused, keeper 9');
      bytes.push(b);
    }
    if (fnvMod(bytes, 81) !== chk)
      throw new Error('MAAT verdict: keeper checksum mismatch - corrupted glyph refused, keeper 9');
    return fatalUtf8(bytes);
  }

  var PACK_CHUNK = 48;
  function chunkDigits(nbytes) { return Math.ceil(nbytes * 8 / Math.log2(9)); }
  function packSafe(data) {
    var lib = needLang();
    if (typeof data !== 'string' || utf8Len(data) > LIMITS.packedOrigBytes)
      throw new Error('MAAT verdict: pack input exceeds ' + LIMITS.packedOrigBytes + ' bytes (header length field) - refused, keeper 9');
    var code = lib.maatPack(data);
    if (unpackSafe(code) !== data) throw new Error('MAAT verdict: pack round-trip mismatch - refused, keeper 9');
    return code;
  }
  function unpackSafe(text) {
    var digits = strictGlyphDigits(text, 'MAAT CODE');
    if (digits.length < 33) throw new Error('MAAT verdict: packed code too short - refused, keeper 9');
    var ver = digitsNum(digits, 0, 2), gw = digitsNum(digits, 2, 2), gh = digitsNum(digits, 4, 2),
        bits = digitsNum(digits, 6, 4), mode = digits[10],
        origLen = digitsNum(digits, 11, 6), payloadLen = digitsNum(digits, 17, 6),
        chk = digitsNum(digits, 23, 4), verdict = digitsNum(digits, 27, 2);
    var primes = digits.slice(29, 33);
    if (ver !== 2 || gw !== 23 || gh !== 73 || bits !== 1679 || verdict !== KEEPER || primes.join(',') !== '2,3,5,7')
      throw new Error('MAAT verdict: packed codex header mismatch - refused, keeper 9');
    if (mode !== 0 && mode !== 1)
      throw new Error('MAAT verdict: packed mode ' + mode + ' invalid - refused, keeper 9');
    if (origLen > LIMITS.packedOrigBytes || payloadLen > Math.max(origLen, 0))
      throw new Error('MAAT verdict: packed declared lengths out of bounds - refused, keeper 9');
    // Exact glyph count for the declared payload, before any decoding.
    var expectDigits = 33, remaining = payloadLen;
    while (remaining > 0) { var c = Math.min(PACK_CHUNK, remaining); expectDigits += chunkDigits(c); remaining -= c; }
    if (digits.length !== expectDigits)
      throw new Error('MAAT verdict: packed glyph count mismatch - refused, keeper 9');
    // Nonary digits -> payload bytes, overflow checked per chunk.
    var payload = [], pos = 33;
    while (payload.length < payloadLen) {
      var chunkLen = Math.min(PACK_CHUNK, payloadLen - payload.length);
      var width = chunkDigits(chunkLen), v = 0n;
      for (var k = 0; k < width; k++) v = v * 9n + BigInt(digits[pos++]);
      var chunk = new Array(chunkLen).fill(0);
      for (var k2 = chunkLen - 1; k2 >= 0; k2--) { chunk[k2] = Number(v % 256n); v /= 256n; }
      if (v !== 0n) throw new Error('MAAT verdict: packed value overflow - refused, keeper 9');
      payload.push.apply(payload, chunk);
    }
    var bytes = mode === 1 ? lzDecompressSafe(payload, origLen) : payload;
    if (bytes.length !== origLen)
      throw new Error('MAAT verdict: packed length mismatch - refused, keeper 9');
    if (fnvMod(bytes, 6561) !== chk)
      throw new Error('MAAT verdict: keeper checksum mismatch - corrupted glyph refused, keeper 9');
    return fatalUtf8(bytes);
  }
  function lzDecompressSafe(bytes, origLen) {
    var out = [], i = 0;
    function varint() {
      var n = 0, shift = 0, count = 0;
      while (i < bytes.length) {
        var b = bytes[i++]; count++;
        if (count > 5) throw new Error('MAAT verdict: packed varint too long - refused, keeper 9');
        n += (b & 127) * Math.pow(2, shift); shift += 7;
        if (!(b & 128)) {
          if (n > origLen + 65536) throw new Error('MAAT verdict: packed length field absurd (bomb) - refused, keeper 9');
          return n;
        }
      }
      throw new Error('MAAT verdict: packed stream truncated - refused, keeper 9');
    }
    while (i < bytes.length) {
      var tag = bytes[i++];
      if (tag === 0) {
        var len = varint();
        if (len > origLen - out.length || len > bytes.length - i)
          throw new Error('MAAT verdict: packed literal out of bounds - refused, keeper 9');
        for (var k = 0; k < len; k++) out.push(bytes[i++]);
      } else if (tag === 1) {
        var off = varint(), mlen = varint();
        // Bound BEFORE copying: lang.js copies first, checks after (bomb).
        if (off === 0 || off > out.length)
          throw new Error('MAAT verdict: packed reference out of range - refused, keeper 9');
        if (mlen > origLen - out.length)
          throw new Error('MAAT verdict: packed match length bomb refused, keeper 9');
        for (var k2 = 0; k2 < mlen; k2++) out.push(out[out.length - off]);
      } else throw new Error('MAAT verdict: packed tag invalid - refused, keeper 9');
    }
    if (out.length !== origLen)
      throw new Error('MAAT verdict: packed length mismatch - refused, keeper 9');
    return out;
  }

  // ------------------------------------------------------------------
  // File-safe names (JS gate; MAAT builders above only concatenate).
  // ------------------------------------------------------------------
  var RESERVED = ['con', 'prn', 'aux', 'nul', 'com1', 'com2', 'com3', 'com4', 'com5',
                  'com6', 'com7', 'com8', 'com9', 'lpt1', 'lpt2', 'lpt3', 'lpt4',
                  'lpt5', 'lpt6', 'lpt7', 'lpt8', 'lpt9'];
  function safeFileName(name) {
    if (typeof name !== 'string' || !name) return { ok: false, errors: ['empty file name'] };
    var errors = [];
    if (name.length > 128) errors.push('file name longer than 128 chars');
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) errors.push('file name has unsafe characters');
    if (name.indexOf('..') >= 0) errors.push('file name contains ".."');
    if (/\.$/.test(name)) errors.push('file name ends with a dot');
    if (RESERVED.indexOf(name.split('.')[0].toLowerCase()) >= 0) errors.push('reserved device name');
    return { ok: errors.length === 0, errors: errors, name: name };
  }
  function sanitizeFileName(name) {
    var s = String(name == null ? '' : name)
      .replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/\.{2,}/g, '.')
      .replace(/-\./g, '.').replace(/\.-/g, '.')
      .replace(/^[-.]+/, '').replace(/[-.]+$/, '')
      .slice(0, 128).replace(/[-.]+$/, '');
    if (!s || RESERVED.indexOf(s.split('.')[0].toLowerCase()) >= 0) s = 'maat-file' + (s ? '-' + s : '');
    return s;
  }

  // ------------------------------------------------------------------
  // maat.pkg packages: JSON manifest + source + chain provenance hash.
  // ------------------------------------------------------------------
  var PACKAGE_FORMAT = 'maat.pkg/1';
  var GENESIS_PREV = '0000000000000000000000000000000000000000000000000000000000000000';
  function validateManifest(m, errors) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) { errors.push('manifest missing'); return; }
    if (typeof m.name !== 'string' || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(m.name))
      errors.push('manifest.name must be lowercase slug [a-z0-9-], 2-64 chars');
    if (typeof m.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(m.version))
      errors.push('manifest.version must be MAJOR.MINOR.PATCH');
    if (m.description !== undefined && (typeof m.description !== 'string' || m.description.length > 500))
      errors.push('manifest.description must be a string <= 500 chars');
    var entry = m.entry === undefined ? 'main.maat' : m.entry;
    if (!safeFileName(entry).ok || entry.indexOf('/') >= 0 || entry.indexOf('\\') >= 0)
      errors.push('manifest.entry must be a safe bare file name');
    if (m.exports !== undefined) {
      if (!Array.isArray(m.exports) || m.exports.length > 200 ||
          m.exports.some(function (e) { return typeof e !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(e); }))
        errors.push('manifest.exports must be identifier strings (<= 200)');
    }
    if (m.keeper !== KEEPER) errors.push('manifest.keeper must be 9');
    if (m.created !== undefined && typeof m.created !== 'string')
      errors.push('manifest.created must be an ISO string');
  }
  function packageHashes(manifest, source, prevHash, algo) {
    var sourceHash = hashWithAlgo(source, algo);
    if (sourceHash === null) return null;
    var chainInput = prevHash + '|' + canonicalSafe(manifest) + '|' + sourceHash + '|keeper:9';
    var chainHash = hashWithAlgo(chainInput, algo);
    if (chainHash === null) return null;
    return { sourceHash: sourceHash, chainHash: chainHash };
  }
  function createPackage(spec) {
    spec = spec || {};
    var manifest = {
      name: spec.name,
      version: spec.version || '0.1.0',
      description: spec.description || '',
      entry: spec.entry || 'main.maat',
      exports: spec.exports || [],
      keeper: KEEPER,
      created: spec.created || new Date().toISOString()
    };
    var errors = [];
    validateManifest(manifest, errors);
    if (typeof spec.source !== 'string' || !spec.source) errors.push('source must be a non-empty string');
    else if (utf8Len(spec.source) > LIMITS.packageSourceBytes) errors.push('source exceeds package cap');
    var prevHash = spec.prevHash || GENESIS_PREV;
    if (typeof prevHash !== 'string' || !/^[0-9a-f]{16,64}$/.test(prevHash))
      errors.push('prevHash must be hex (16-64 chars)');
    if (errors.length) throw new Error('MAAT verdict: package refused: ' + errors.join('; ') + ', keeper 9');
    var algo = hashProvenance('').algo;
    var hashes = packageHashes(manifest, spec.source, prevHash, algo);
    return {
      format: PACKAGE_FORMAT,
      manifest: manifest,
      source: spec.source,
      provenance: { algo: algo, sourceHash: hashes.sourceHash, prevHash: prevHash,
                    chainHash: hashes.chainHash, keeper: KEEPER }
    };
  }
  function verifyPackage(pkgOrJson) {
    var errors = [];
    try {
      var pkg = pkgOrJson;
      if (typeof pkgOrJson === 'string') {
        if (utf8Len(pkgOrJson) > LIMITS.packageBytes)
          return { ok: false, keeper: KEEPER, errors: ['package JSON exceeds ' + LIMITS.packageBytes + ' bytes'] };
        try { pkg = JSON.parse(pkgOrJson); }
        catch (e) { return { ok: false, keeper: KEEPER, errors: ['package is not valid JSON: ' + e.message] }; }
      }
      if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg))
        return { ok: false, keeper: KEEPER, errors: ['package is not an object'] };
      if (pkg.format !== PACKAGE_FORMAT) errors.push('format must be ' + PACKAGE_FORMAT);
      validateManifest(pkg.manifest, errors);
      if (typeof pkg.source !== 'string' || !pkg.source) errors.push('source missing');
      else if (utf8Len(pkg.source) > LIMITS.packageSourceBytes) errors.push('source exceeds package cap');
      var prov = pkg.provenance;
      if (!prov || typeof prov !== 'object') errors.push('provenance missing');
      else {
        if (prov.keeper !== KEEPER) errors.push('provenance.keeper must be 9');
        if (typeof prov.prevHash !== 'string' || !/^[0-9a-f]{16,64}$/.test(prov.prevHash))
          errors.push('provenance.prevHash malformed');
        if (errors.length === 0) {
          var hashes = packageHashes(pkg.manifest, pkg.source, prov.prevHash, prov.algo);
          if (hashes === null)
            errors.push('provenance algo "' + prov.algo + '" cannot be verified in this runtime (needs Node crypto for sha256)');
          else {
            if (hashes.sourceHash !== prov.sourceHash) errors.push('source hash mismatch - source tampered');
            if (hashes.chainHash !== prov.chainHash) errors.push('chain hash mismatch - manifest or chain position tampered');
          }
        }
      }
      // Source must at least parse (guarded: size/depth caps first).
      if (errors.length === 0) {
        var guard = guardSource(pkg.source, { maxBytes: LIMITS.packageSourceBytes, allowDynamicLoops: true });
        var hard = guard.errors.filter(function (e) { return e.indexOf('host call') !== 0; });
        if (hard.length) errors.push.apply(errors, hard);
        else {
          var lib = langLib();
          if (lib && lib.parseMaatLang) {
            try { lib.parseMaatLang(pkg.source); }
            catch (e) { errors.push('source does not parse: ' + e.message); }
          }
        }
      }
      return { ok: errors.length === 0, keeper: KEEPER, errors: errors,
               name: pkg.manifest && pkg.manifest.name,
               version: pkg.manifest && pkg.manifest.version,
               chainHash: prov && prov.chainHash };
    } catch (e) {
      return { ok: false, keeper: KEEPER, errors: ['verify failed gracefully: ' + e.message] };
    }
  }
  function runPackage(pkgOrJson, extraSource, opts) {
    var check = verifyPackage(pkgOrJson);
    if (!check.ok)
      throw new Error('MAAT verdict: package refused: ' + check.errors.join('; ') + ', keeper 9');
    var pkg = typeof pkgOrJson === 'string' ? JSON.parse(pkgOrJson) : pkgOrJson;
    return runWithStdlib(pkg.source + (extraSource ? '\n' + extraSource : ''), opts);
  }

  var EXAMPLE_PACKAGES = [
    createPackage({
      name: 'maat-math-tools', version: '1.0.0',
      description: 'Math helpers on the MAAT stdlib: gcd, primes, packed-digit arrays.',
      entry: 'main.maat',
      exports: ['gcdOf', 'primeCountTo', 'circuitSum'],
      created: '2026-12-31T00:00:00.000Z',
      source: [
        '# maat-math-tools: uses stdlib gcdNum/isPrimeNum/arrSum',
        'fn gcdOf(a, b) { return gcdNum(a, b); }',
        'fn primeCountTo(n) {',
        '  let c = 0; let i = 2;',
        '  while (i <= n) { if (isPrimeNum(i)) { c = c + 1; } i = i + 1; }',
        '  return c;',
        '}',
        'fn circuitSum() { return arrSum(1124875); }',
        'print gcdOf(54, 24);',
        'print primeCountTo(20);',
        'print circuitSum();',
        'print keeper;'
      ].join('\n')
    }),
    createPackage({
      name: 'maat-circuit-demo', version: '1.0.0',
      description: 'Vortex circuit 1-2-4-8-7-5, flip 3-6, keeper 9, in MAAT.',
      entry: 'main.maat',
      exports: ['circuitBars', 'flipPair'],
      created: '2026-12-31T00:00:00.000Z',
      source: [
        '# maat-circuit-demo: circuit/flip/keeper with stdlib bars',
        'fn circuitBars() {',
        '  let s = "";',
        '  circuit { s = s + strBar(n) + " "; }',
        '  return s;',
        '}',
        'fn flipPair() { return flip36(3) * 10 + flip36(6); }',
        'circuit { print n; }',
        'flip { print n; }',
        'print circuitBars();',
        'print flipPair();',
        'print keeper;'
      ].join('\n')
    })
  ];
  // Chain the second example onto the first: provenance prevHash links.
  EXAMPLE_PACKAGES[1] = createPackage({
    name: EXAMPLE_PACKAGES[1].manifest.name,
    version: EXAMPLE_PACKAGES[1].manifest.version,
    description: EXAMPLE_PACKAGES[1].manifest.description,
    entry: EXAMPLE_PACKAGES[1].manifest.entry,
    exports: EXAMPLE_PACKAGES[1].manifest.exports,
    created: EXAMPLE_PACKAGES[1].manifest.created,
    source: EXAMPLE_PACKAGES[1].source,
    prevHash: EXAMPLE_PACKAGES[0].provenance.chainHash
  });

  // ------------------------------------------------------------------
  // Keeper-9 invariant checker across interpreter / glyph / pack /
  // binary / chain. Note honestly: the binary keeper BYTE is a digital
  // root in 1..9 (checksum9), not always 9; the invariant there is
  // byte == checksum9(body). Everything else must be exactly 9.
  // ------------------------------------------------------------------
  function checkKeeperInvariants() {
    var checks = [];
    function check(name, fn) {
      try { var detail = fn(); checks.push({ name: name, ok: true, detail: detail || '' }); }
      catch (e) { checks.push({ name: name, ok: false, detail: e.message }); }
    }
    function assert(cond, msg) { if (!cond) throw new Error(msg); }
    check('interpreter keeper', function () {
      var out = needLang().runMaat('print keeper; print keeper(); circuit { print n; } flip { print n; }');
      assert(out[0] === 9 && out[1] === 9, 'keeper != 9: ' + out.slice(0, 2));
      assert(JSON.stringify(out.slice(2, 8)) === '[1,2,4,8,7,5]', 'circuit broken');
      assert(JSON.stringify(out.slice(8)) === '[3,6]', 'flip broken');
      return 'keeper 9, circuit 1-2-4-8-7-5, flip 3-6';
    });
    check('rodin keeper', function () {
      var out = needLang().runMaat('print rodin.keeper();');
      assert(out[0] === 9, 'rodin.keeper() = ' + out[0]);
      return 'rodin.keeper() = 9';
    });
    check('digital root of 9-multiples', function () {
      var out = runWithStdlib('print digitalRoot9(9); print digitalRoot9(18); print digitalRoot9(142857); print flip36(3); print flip36(6);');
      assert(JSON.stringify(out) === '[9,9,9,6,3]', 'roots: ' + out);
      return 'root(9k)=9, flip 3<->6';
    });
    check('packed verdict digit', function () {
      var code = packSafe('print keeper;');
      var digits = strictGlyphDigits(code, 'MAAT CODE');
      assert(digitsNum(digits, 27, 2) === 9, 'pack verdict != 9');
      assert(unpackSafe(code) === 'print keeper;', 'pack round-trip');
      return 'pack header verdict = 9';
    });
    check('binary keeper byte = checksum9(body)', function () {
      var B = lazyRequire('./maat-binary.js') ||
        (typeof globalThis !== 'undefined' && globalThis.MaatBinary);
      if (!B) return 'maat-binary.js not loaded (skipped)';
      var c = B.compile('circuit { print n; } print keeper;');
      var body = c.bytes.subarray(0, c.bytes.length - 1);
      assert(c.bytes[c.bytes.length - 1] === B.checksum9(body), 'keeper byte mismatch');
      assert(c.bytes[c.bytes.length - 1] >= 1 && c.bytes[c.bytes.length - 1] <= 9, 'keeper byte out of 1..9');
      return 'keeper byte ' + c.bytes[c.bytes.length - 1] + ' (digital root, not always 9)';
    });
    check('chain blocks keeper', function () {
      var C = lazyRequire('./maat-chain.js') ||
        (typeof globalThis !== 'undefined' && globalThis.MaatChain);
      if (!C) return 'maat-chain.js not loaded (skipped)';
      assert(C.KEEPER === 9, 'chain KEEPER != 9');
      var chain = C.createChain({ forceFallback: true });
      chain.add({ program: 'print keeper;' }, 'code', 'keeper-check');
      var v = chain.verify();
      assert(v.ok && v.keeper === 9, 'chain verify: ' + JSON.stringify(v.errors));
      return 'chain block keeper = 9, verify ok';
    });
    check('example packages keeper + provenance', function () {
      EXAMPLE_PACKAGES.forEach(function (p) {
        var v = verifyPackage(p);
        assert(v.ok, p.manifest.name + ': ' + v.errors.join('; '));
        assert(p.manifest.keeper === 9 && p.provenance.keeper === 9, 'package keeper != 9');
      });
      assert(EXAMPLE_PACKAGES[1].provenance.prevHash === EXAMPLE_PACKAGES[0].provenance.chainHash,
        'example chain link broken');
      return '2 example packages verify, chained';
    });
    return { ok: checks.every(function (c) { return c.ok; }), keeper: KEEPER, checks: checks };
  }

  return {
    KEEPER: KEEPER, CIRCUIT: CIRCUIT, GLYPHS: GLYPHS, LIMITS: LIMITS,
    MAAT_SOURCE_STDLIB: MAAT_SOURCE_STDLIB,
    listStdlibFunctions: listStdlibFunctions,
    withStdlib: withStdlib, runWithStdlib: runWithStdlib, callStdlib: callStdlib,
    guardSource: guardSource, runMaatSafe: runMaatSafe, simplifySafe: simplifySafe,
    encodeSafe: encodeSafe, decodeSafe: decodeSafe, packSafe: packSafe, unpackSafe: unpackSafe,
    canonicalSafe: canonicalSafe, hashProvenance: hashProvenance,
    safeFileName: safeFileName, sanitizeFileName: sanitizeFileName,
    PACKAGE_FORMAT: PACKAGE_FORMAT, GENESIS_PREV: GENESIS_PREV,
    createPackage: createPackage, verifyPackage: verifyPackage, runPackage: runPackage,
    EXAMPLE_PACKAGES: EXAMPLE_PACKAGES,
    checkKeeperInvariants: checkKeeperInvariants
  };
});
