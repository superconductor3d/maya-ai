/* MaatFFI - foreign-function interop for MAAT.
   Jawanza Charles, Superconductor 3D LLC. One code: MAAT. Keeper 9.

   Three hosts, one allowlist discipline, verdicts instead of crashes:

   JS host (runs everywhere, browser and Node):
     Only functions explicitly register()ed with a declared signature can
     be called, by exact name. There is no eval, no global lookup, no
     property-path walking: "constructor", "__proto__", "process.exit"
     and anything unregistered are refused NOT_ALLOWLISTED. Arguments and
     return values are marshalled (deep-copied + type-checked) as
     int / float / string / bool / array / struct; an int promotes to
     float, nothing else converts. Sandbox limits: max args, string
     length, array length, struct depth/fields, and calls per bridge.
     A synchronous host function cannot be time-sliced from JS, so there
     is no per-call timeout on the JS host - registered functions are
     trusted host code, the sandbox governs what MAAT can reach.

   Python host (bridge code generated here; executed only under Node):
     generatePythonBridge() returns a self-contained Python 3 script
     (math + json only, allowlist dict, JSON-lines protocol on
     stdin/stdout, no eval/exec/os). In a browser that is all that
     happens - code generation, honestly labeled; a web page cannot run
     Python. Under Node, runPythonBridge() executes that exact script
     with child_process.spawnSync('python3', ['-c', source]) - fixed
     argv, no shell - with a timeout and output cap, and labels the
     environment it ran in.

   C host (maat-ffi.c / maat-ffi.h, compiled separately):
     dlopen/dlsym of libm sqrt/pow/sin plus custom C functions, same
     marshalling and verdict codes. This module carries the symbol list
     and compile command (C_SYMBOLS / C_COMPILE) for display; it does
     not compile or run C from JS.

   Verdict mapping (same as the C bridge):
     OK               proven
     MISSING_SYMBOL / BAD_TYPE / BAD_ARITY / BAD_RETURN /
     NOT_ALLOWLISTED / DOMAIN / LIMIT / HOST_ERROR   contradicted
     ENVIRONMENT (host cannot run here)              unfalsifiable

   UMD, like the other duat modules. Browser global: MaatFFI. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatFFI = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEEPER = 9;
  var CIRCUIT = [1, 2, 4, 8, 7, 5];
  var IS_NODE = typeof process !== 'undefined' && !!(process.versions && process.versions.node) &&
    typeof require === 'function';
  var ENVIRONMENT = IS_NODE ? 'node ' + process.version : 'browser';

  var DEFAULT_LIMITS = {
    maxArgs: 8, maxString: 1024, maxArray: 1024,
    maxDepth: 4, maxFields: 32, maxCalls: 1000
  };

  var TYPES = ['int', 'float', 'string', 'bool', 'void', 'array', 'struct',
    'int[]', 'float[]', 'string[]', 'bool[]'];
  var BLOCKED = { constructor: 1, prototype: 1, __proto__: 1, eval: 1, Function: 1 };

  function verdictFor(code) {
    if (code === 'OK') return 'proven';
    if (code === 'ENVIRONMENT') return 'unfalsifiable';
    return 'contradicted';
  }
  function result(call, code, value, message, source) {
    return {
      ok: code === 'OK', call: call || null, code: code,
      verdict: verdictFor(code), value: code === 'OK' ? value : null,
      message: message || '', source: source || 'js:allowlist',
      environment: ENVIRONMENT, keeper: KEEPER
    };
  }
  function typeOf(v) {
    if (v === null || v === undefined) return 'void';
    if (Array.isArray(v)) return 'array';
    if (typeof v === 'number') return Number.isInteger(v) ? 'int' : 'float';
    if (typeof v === 'string') return 'string';
    if (typeof v === 'boolean') return 'bool';
    if (typeof v === 'object') return 'struct';
    return typeof v;
  }
  function isPlainObject(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
    var p = Object.getPrototypeOf(v);
    return p === Object.prototype || p === null;
  }

  /* Marshalling: validate + deep-copy one value against a type spec.
     Spec is a type string, an array spec like 'float[]', or a struct
     spec like { x: 'float', y: 'float', keeper: 'int' }.
     Returns { ok, value } or { ok:false, code, message }. */
  function marshal(value, spec, limits, depth, path) {
    depth = depth || 0; path = path || 'arg';
    if (depth > limits.maxDepth)
      return { ok: false, code: 'LIMIT', message: path + ' nested deeper than ' + limits.maxDepth };
    if (spec && typeof spec === 'object') { /* struct spec */
      if (!isPlainObject(value))
        return { ok: false, code: 'BAD_TYPE', message: path + ' wants struct, got ' + typeOf(value) };
      var keys = Object.keys(value), want = Object.keys(spec);
      if (keys.length > limits.maxFields)
        return { ok: false, code: 'LIMIT', message: path + ' has ' + keys.length + ' fields, limit ' + limits.maxFields };
      for (var i = 0; i < keys.length; i++)
        if (!Object.prototype.hasOwnProperty.call(spec, keys[i]))
          return { ok: false, code: 'BAD_TYPE', message: path + ' has unexpected field "' + keys[i] + '"' };
      var out = {};
      for (var j = 0; j < want.length; j++) {
        if (!Object.prototype.hasOwnProperty.call(value, want[j]))
          return { ok: false, code: 'BAD_TYPE', message: path + ' is missing field "' + want[j] + '"' };
        var m = marshal(value[want[j]], spec[want[j]], limits, depth + 1, path + '.' + want[j]);
        if (!m.ok) return m;
        out[want[j]] = m.value;
      }
      return { ok: true, value: out };
    }
    switch (spec) {
      case 'int':
        if (typeof value !== 'number' || !Number.isSafeInteger(value))
          return { ok: false, code: 'BAD_TYPE', message: path + ' wants int, got ' + typeOf(value) + ' ' + String(value) };
        return { ok: true, value: value };
      case 'float':
        if (typeof value !== 'number' || !Number.isFinite(value))
          return { ok: false, code: 'BAD_TYPE', message: path + ' wants float, got ' + typeOf(value) + ' ' + String(value) };
        return { ok: true, value: value }; /* int promotes: it is a finite number */
      case 'string':
        if (typeof value !== 'string')
          return { ok: false, code: 'BAD_TYPE', message: path + ' wants string, got ' + typeOf(value) };
        if (value.length > limits.maxString)
          return { ok: false, code: 'LIMIT', message: path + ' is ' + value.length + ' chars, limit ' + limits.maxString };
        return { ok: true, value: value };
      case 'bool':
        if (typeof value !== 'boolean')
          return { ok: false, code: 'BAD_TYPE', message: path + ' wants bool, got ' + typeOf(value) };
        return { ok: true, value: value };
      case 'void':
        if (value !== null && value !== undefined)
          return { ok: false, code: 'BAD_TYPE', message: path + ' wants void, got ' + typeOf(value) };
        return { ok: true, value: null };
      case 'array': case 'int[]': case 'float[]': case 'string[]': case 'bool[]': {
        if (!Array.isArray(value))
          return { ok: false, code: 'BAD_TYPE', message: path + ' wants ' + spec + ', got ' + typeOf(value) };
        if (value.length > limits.maxArray)
          return { ok: false, code: 'LIMIT', message: path + ' has ' + value.length + ' items, limit ' + limits.maxArray };
        var elem = spec === 'array' ? null : spec.slice(0, -2);
        var arr = [];
        for (var k = 0; k < value.length; k++) {
          if (elem) {
            var em = marshal(value[k], elem, limits, depth + 1, path + '[' + k + ']');
            if (!em.ok) return em;
            arr.push(em.value);
          } else {
            var gm = marshalGeneric(value[k], limits, depth + 1, path + '[' + k + ']');
            if (!gm.ok) return gm;
            arr.push(gm.value);
          }
        }
        return { ok: true, value: arr };
      }
      case 'struct': {
        if (!isPlainObject(value))
          return { ok: false, code: 'BAD_TYPE', message: path + ' wants struct, got ' + typeOf(value) };
        var ks = Object.keys(value);
        if (ks.length > limits.maxFields)
          return { ok: false, code: 'LIMIT', message: path + ' has ' + ks.length + ' fields, limit ' + limits.maxFields };
        var so = {};
        for (var q = 0; q < ks.length; q++) {
          if (BLOCKED[ks[q]])
            return { ok: false, code: 'BAD_TYPE', message: path + ' field "' + ks[q] + '" is refused' };
          var sm = marshalGeneric(value[ks[q]], limits, depth + 1, path + '.' + ks[q]);
          if (!sm.ok) return sm;
          so[ks[q]] = sm.value;
        }
        return { ok: true, value: so };
      }
      default:
        return { ok: false, code: 'BAD_TYPE', message: 'unknown type spec ' + String(spec) };
    }
  }
  /* Generic JSON-shaped value (for 'array'/'struct' without a spec).
     Functions, symbols, class instances and cycles never cross. */
  function marshalGeneric(value, limits, depth, path) {
    if (value === null || value === undefined) return { ok: true, value: null };
    var t = typeof value;
    if (t === 'number' || t === 'string' || t === 'boolean')
      return marshal(value, t === 'number' ? 'float' : t, limits, depth, path);
    if (Array.isArray(value)) return marshal(value, 'array', limits, depth, path);
    if (isPlainObject(value)) return marshal(value, 'struct', limits, depth, path);
    return { ok: false, code: 'BAD_TYPE', message: path + ' is ' + t + '; only int/float/string/bool/array/struct cross the bridge' };
  }
  function specText(spec) {
    if (spec && typeof spec === 'object')
      return 'struct{' + Object.keys(spec).map(function (k) { return k + ':' + specText(spec[k]); }).join(',') + '}';
    return String(spec);
  }
  function validSpec(spec) {
    if (spec && typeof spec === 'object')
      return Object.keys(spec).every(function (k) { return validSpec(spec[k]); });
    return TYPES.indexOf(spec) >= 0;
  }
  function validName(name) {
    return typeof name === 'string' && /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/.test(name) &&
      name.length <= 64 && !name.split('.').some(function (p) { return BLOCKED[p]; });
  }

  /* ---------------- JS host bridge ---------------- */
  function createBridge(options) {
    var limits = {};
    Object.keys(DEFAULT_LIMITS).forEach(function (k) {
      limits[k] = options && options.limits && options.limits[k] != null
        ? options.limits[k] : DEFAULT_LIMITS[k];
    });
    var registry = Object.create(null); /* no prototype chain to walk */
    var calls = 0;

    function register(name, fn, signature) {
      if (!validName(name)) throw new Error('MAAT FFI: bad or blocked name "' + name + '"');
      if (typeof fn !== 'function') throw new Error('MAAT FFI: "' + name + '" is not a function');
      if (!signature || !Array.isArray(signature.args) || !validSpec(signature.returns) ||
          !signature.args.every(validSpec))
        throw new Error('MAAT FFI: "' + name + '" needs a signature {args:[types], returns:type}');
      if (registry[name]) throw new Error('MAAT FFI: "' + name + '" is already registered');
      registry[name] = { fn: fn, args: signature.args.slice(), returns: signature.returns };
      return name;
    }
    /* Expose named methods of a host object — only the listed ones,
       each with its own signature; `this` stays bound to the object. */
    function registerObject(prefix, obj, signatures) {
      if (!obj || typeof obj !== 'object') throw new Error('MAAT FFI: registerObject needs an object');
      Object.keys(signatures).forEach(function (method) {
        if (typeof obj[method] !== 'function')
          throw new Error('MAAT FFI: object has no method "' + method + '"');
        register(prefix + '.' + method, obj[method].bind(obj), signatures[method]);
      });
      return list();
    }
    function list() {
      return Object.keys(registry).sort().map(function (name) {
        var e = registry[name];
        return { name: name, signature: e.args.map(specText).join(', ') + ' -> ' + specText(e.returns) };
      });
    }
    function call(name, args) {
      if (!validName(name) || !registry[name])
        return result(name, 'NOT_ALLOWLISTED', null,
          '"' + String(name) + '" is not registered on this bridge; refused, nothing called');
      if (!Array.isArray(args))
        return result(name, 'BAD_TYPE', null, 'args must be an array, got ' + typeOf(args));
      if (args.length > limits.maxArgs)
        return result(name, 'LIMIT', null, args.length + ' arguments exceeds the limit of ' + limits.maxArgs);
      var entry = registry[name];
      if (args.length !== entry.args.length)
        return result(name, 'BAD_ARITY', null,
          name + ' takes ' + entry.args.length + ' argument(s), got ' + args.length);
      if (calls >= limits.maxCalls)
        return result(name, 'LIMIT', null, 'bridge call budget of ' + limits.maxCalls + ' exhausted');
      var marshalled = [];
      for (var i = 0; i < args.length; i++) {
        var m = marshal(args[i], entry.args[i], limits, 0, 'arg' + i);
        if (!m.ok) return result(name, m.code, null, m.message);
        marshalled.push(m.value);
      }
      calls++;
      var raw;
      try { raw = entry.fn.apply(null, marshalled); }
      catch (e) {
        return result(name, 'HOST_ERROR', null,
          name + ' threw in the host: ' + (e && e.message ? e.message : String(e)));
      }
      if (typeof raw === 'number' && Number.isNaN(raw))
        return result(name, 'DOMAIN', null, name + ' returned NaN (argument outside its domain); refused as a value');
      var back = marshal(raw, entry.returns, limits, 0, 'return');
      if (!back.ok)
        return result(name, 'BAD_RETURN', null,
          name + ' returned a value that does not marshal as ' + specText(entry.returns) + ': ' + back.message);
      return result(name, 'OK', back.value,
        name + '(' + marshalled.map(function (v) { return JSON.stringify(v); }).join(', ') + ') via js:allowlist');
    }
    return {
      register: register, registerObject: registerObject, call: call, list: list,
      limits: limits, callsUsed: function () { return calls; }
    };
  }

  var POINT_SPEC = { x: 'float', y: 'float', keeper: 'int' };
  function pointScore(p) {
    if (p.keeper !== KEEPER) throw new Error('keeper field is ' + p.keeper + ', must be ' + KEEPER);
    return Math.sqrt(p.x * p.x + p.y * p.y) + p.keeper;
  }
  /* The demo allowlist: JS Math + custom functions mirroring the C and
     Python hosts, so one table can show all three honestly. */
  function createDemoBridge(options) {
    var b = createBridge(options);
    b.register('js.math.sqrt', function (x) { return Math.sqrt(x); }, { args: ['float'], returns: 'float' });
    b.register('js.math.pow', function (x, y) { return Math.pow(x, y); }, { args: ['float', 'float'], returns: 'float' });
    b.register('js.math.sin', function (x) { return Math.sin(x); }, { args: ['float'], returns: 'float' });
    b.register('js.add', function (a, c) { return a + c; }, { args: ['int', 'int'], returns: 'int' });
    b.register('js.greet', function (s) { return 'maat:' + s + ':' + KEEPER; }, { args: ['string'], returns: 'string' });
    b.register('js.sum', function (arr) { return arr.reduce(function (t, v) { return t + v; }, 0); },
      { args: ['float[]'], returns: 'float' });
    b.register('js.pointScore', pointScore, { args: [POINT_SPEC], returns: 'float' });
    b.register('js.makePoint', function (x, y) { return { x: x, y: y, keeper: KEEPER }; },
      { args: ['float', 'float'], returns: POINT_SPEC });
    b.register('js.circuit', function () { return CIRCUIT.slice(); }, { args: [], returns: 'int[]' });
    b.register('js.json', function (o) { return JSON.stringify(o); }, { args: ['struct'], returns: 'string' });
    return b;
  }

  /* ---------------- Python host: generated bridge ---------------- */
  var PYTHON_CALLS = [
    { name: 'py.math.sqrt', signature: 'float -> float' },
    { name: 'py.math.pow', signature: 'float, float -> float' },
    { name: 'py.math.sin', signature: 'float -> float' },
    { name: 'py.add', signature: 'int, int -> int' },
    { name: 'py.greet', signature: 'string -> string' },
    { name: 'py.sum', signature: 'float[] -> float' },
    { name: 'py.point_score', signature: 'struct{x,y,keeper} -> float' },
    { name: 'py.json.dumps', signature: 'struct -> string' },
    { name: 'py.json.loads', signature: 'string -> struct' }
  ];

  function generatePythonBridge() {
    return [
      '# MAAT FFI Python bridge - generated by duat/maat-ffi.js (MaatFFI).',
      '# Allowlist only: math + json + custom functions below. No eval,',
      '# no exec, no os/sys beyond stdin/stdout. Keeper 9.',
      '# Protocol: one JSON object per stdin line',
      '#   {"call": "py.math.sqrt", "args": [144]}',
      '# one JSON object per stdout line',
      '#   {"ok": true, "call": "py.math.sqrt", "code": "OK",',
      '#    "verdict": "proven", "value": 12.0, "message": "..."}',
      'import json',
      'import math',
      'import sys',
      '',
      'KEEPER = 9',
      'MAX_STRING = 1024',
      'MAX_ARRAY = 1024',
      '',
      'def _num(v):',
      '    return type(v) in (int, float) and math.isfinite(v)',
      '',
      'def _sqrt(x):',
      '    if not _num(x): raise TypeError("py.math.sqrt wants float")',
      '    return math.sqrt(x)',
      '',
      'def _pow(x, y):',
      '    if not _num(x) or not _num(y): raise TypeError("py.math.pow wants float, float")',
      '    return math.pow(x, y)',
      '',
      'def _sin(x):',
      '    if not _num(x): raise TypeError("py.math.sin wants float")',
      '    return math.sin(x)',
      '',
      'def _add(a, b):',
      '    if type(a) is not int or type(b) is not int:',
      '        raise TypeError("py.add wants int, int")',
      '    return a + b',
      '',
      'def _greet(s):',
      '    if type(s) is not str: raise TypeError("py.greet wants string")',
      '    if len(s) > MAX_STRING: raise ValueError("string over limit")',
      '    return "maat:" + s + ":" + str(KEEPER)',
      '',
      'def _sum(arr):',
      '    if type(arr) is not list: raise TypeError("py.sum wants float[]")',
      '    if len(arr) > MAX_ARRAY: raise ValueError("array over limit")',
      '    if not all(_num(v) for v in arr): raise TypeError("py.sum items must be float/int")',
      '    return float(sum(arr))',
      '',
      'def _point_score(p):',
      '    if type(p) is not dict or set(p) != {"x", "y", "keeper"}:',
      '        raise TypeError("py.point_score wants struct{x,y,keeper}")',
      '    if not _num(p["x"]) or not _num(p["y"]) or type(p["keeper"]) is not int:',
      '        raise TypeError("py.point_score field types x:float y:float keeper:int")',
      '    if p["keeper"] != KEEPER: raise TypeError("keeper must be 9")',
      '    return math.sqrt(p["x"] ** 2 + p["y"] ** 2) + p["keeper"]',
      '',
      'def _json_dumps(o):',
      '    if type(o) is not dict: raise TypeError("py.json.dumps wants struct")',
      '    return json.dumps(o, sort_keys=True)',
      '',
      'def _json_loads(s):',
      '    if type(s) is not str: raise TypeError("py.json.loads wants string")',
      '    v = json.loads(s)',
      '    if type(v) is not dict: raise TypeError("py.json.loads must decode a struct")',
      '    return v',
      '',
      'ALLOWLIST = {',
      '    "py.math.sqrt": (_sqrt, 1),',
      '    "py.math.pow": (_pow, 2),',
      '    "py.math.sin": (_sin, 1),',
      '    "py.add": (_add, 2),',
      '    "py.greet": (_greet, 1),',
      '    "py.sum": (_sum, 1),',
      '    "py.point_score": (_point_score, 1),',
      '    "py.json.dumps": (_json_dumps, 1),',
      '    "py.json.loads": (_json_loads, 1),',
      '}',
      '',
      'def handle(req):',
      '    name = req.get("call")',
      '    args = req.get("args", [])',
      '    if name not in ALLOWLIST:',
      '        return {"ok": False, "call": name, "code": "NOT_ALLOWLISTED",',
      '                "verdict": "contradicted", "value": None,',
      '                "message": str(name) + " is not on the Python allowlist; refused"}',
      '    fn, arity = ALLOWLIST[name]',
      '    if type(args) is not list or len(args) != arity:',
      '        return {"ok": False, "call": name, "code": "BAD_ARITY",',
      '                "verdict": "contradicted", "value": None,',
      '                "message": name + " takes " + str(arity) + " argument(s)"}',
      '    try:',
      '        value = fn(*args)',
      '    except TypeError as e:',
      '        return {"ok": False, "call": name, "code": "BAD_TYPE",',
      '                "verdict": "contradicted", "value": None, "message": str(e)}',
      '    except (ValueError, OverflowError) as e:',
      '        code = "LIMIT" if "limit" in str(e) else "DOMAIN"',
      '        return {"ok": False, "call": name, "code": code,',
      '                "verdict": "contradicted", "value": None, "message": str(e)}',
      '    if type(value) is float and math.isnan(value):',
      '        return {"ok": False, "call": name, "code": "DOMAIN",',
      '                "verdict": "contradicted", "value": None,',
      '                "message": name + " returned NaN; refused as a value"}',
      '    return {"ok": True, "call": name, "code": "OK", "verdict": "proven",',
      '            "value": value, "message": name + " via python:allowlist"}',
      '',
      'def main():',
      '    for line in sys.stdin:',
      '        line = line.strip()',
      '        if not line:',
      '            continue',
      '        try:',
      '            req = json.loads(line)',
      '        except ValueError:',
      '            print(json.dumps({"ok": False, "call": None, "code": "BAD_TYPE",',
      '                              "verdict": "contradicted", "value": None,',
      '                              "message": "request line is not JSON"}), flush=True)',
      '            continue',
      '        print(json.dumps(handle(req)), flush=True)',
      '',
      'if __name__ == "__main__":',
      '    main()',
      ''
    ].join('\n');
  }

  /* Execute the generated Python bridge. Node only; in a browser this
     returns an ENVIRONMENT verdict and the generated code is the honest
     deliverable. Fixed argv, no shell, timeout + output cap. */
  function runPythonBridge(calls, options) {
    var source = generatePythonBridge();
    if (!IS_NODE) {
      return {
        ok: false, code: 'ENVIRONMENT', verdict: 'unfalsifiable',
        environment: ENVIRONMENT, source: source, results: [],
        message: 'browser cannot run Python; bridge code generated only (' +
          source.split('\n').length + ' lines). Run it under Node or save it as a .py file.'
      };
    }
    var spawnSync = require('child_process').spawnSync;
    var input = calls.map(function (c) { return JSON.stringify(c); }).join('\n') + '\n';
    var proc = spawnSync((options && options.python) || 'python3', ['-c', source], {
      input: input, encoding: 'utf8', shell: false,
      timeout: (options && options.timeoutMs) || 5000,
      maxBuffer: 1024 * 1024
    });
    if (proc.error) {
      return {
        ok: false, code: 'ENVIRONMENT', verdict: 'unfalsifiable',
        environment: ENVIRONMENT, source: source, results: [],
        message: 'python3 could not run in this environment: ' + proc.error.message
      };
    }
    var results = String(proc.stdout || '').split('\n').filter(Boolean).map(function (line) {
      var r = JSON.parse(line);
      r.source = 'python:allowlist';
      r.environment = ENVIRONMENT + ' -> python3 subprocess';
      r.keeper = KEEPER;
      return r;
    });
    return {
      ok: proc.status === 0 && results.length === calls.length,
      code: proc.status === 0 ? 'OK' : 'HOST_ERROR',
      verdict: proc.status === 0 ? 'proven' : 'contradicted',
      environment: ENVIRONMENT + ' -> python3 subprocess',
      exitStatus: proc.status, stderr: String(proc.stderr || ''),
      source: source, results: results,
      message: results.length + ' Python result(s) from ' + calls.length + ' call(s)'
    };
  }

  /* ---------------- C host description (compiled separately) ---------------- */
  var C_COMPILE = 'gcc -O2 -std=c11 -Wall -Wextra -rdynamic -o maat-ffi-demo maat-ffi.c -lm -ldl && ./maat-ffi-demo';
  var C_SYMBOLS = [
    { name: 'sqrt', signature: 'float -> float', origin: 'libm' },
    { name: 'pow', signature: 'float, float -> float', origin: 'libm' },
    { name: 'sin', signature: 'float -> float', origin: 'libm' },
    { name: 'maat_custom_add_int', signature: 'int, int -> int', origin: 'custom' },
    { name: 'maat_custom_greet', signature: 'string -> string', origin: 'custom' },
    { name: 'maat_custom_sum_array', signature: 'float[] -> float', origin: 'custom' },
    { name: 'maat_custom_point_score', signature: 'struct{x,y,keeper} -> float', origin: 'custom' },
    { name: 'maat_custom_make_point', signature: 'float, float -> struct{x,y,keeper}', origin: 'custom' },
    { name: 'maat_custom_circuit', signature: 'void -> int[]', origin: 'custom' }
  ];

  /* ---------------- MAAT builtins for the coordinator ----------------
     Merge FFI_BUILTINS into lang.js dispatch (call evaluation + hostCall).
     MAAT values are numbers/strings, so structured args cross as JSON
     text:  print maat.ffi.call("js.add", "[40, 2]");
            print maat.ffi.call("js.pointScore", "[{\"x\":3,\"y\":4,\"keeper\":9}]");
            print maat.ffi.pythonCall("py.math.sqrt", "[144]");  // Node only
     Every builtin returns a string (demo returns an array of lines,
     which print spreads). Refusals return verdict text, never throw. */
  var _demo = null;
  function demoBridge() { if (!_demo) _demo = createDemoBridge(); return _demo; }
  function parseArgsJson(text) {
    var v = JSON.parse(String(text == null ? '[]' : text));
    if (!Array.isArray(v)) throw new Error('args JSON must be an array, e.g. "[40, 2]"');
    return v;
  }
  function formatResult(r) {
    if (r.ok) return JSON.stringify(r.value) + ' verdict=' + r.verdict + ' source=' + r.source;
    return 'REFUSED ' + r.code + ' verdict=' + r.verdict + ': ' + r.message;
  }
  var FFI_BUILTINS = {
    'maat.ffi.list': function () {
      return demoBridge().list().map(function (e) { return e.name + '(' + e.signature + ')'; }).join(', ') +
        ' | python: ' + PYTHON_CALLS.map(function (e) { return e.name; }).join(', ') +
        ' | C: ' + C_SYMBOLS.map(function (e) { return e.name; }).join(', ');
    },
    'maat.ffi.call': function (name, argsJson) {
      try { return formatResult(demoBridge().call(String(name), parseArgsJson(argsJson))); }
      catch (e) { return 'REFUSED BAD_TYPE verdict=contradicted: ' + e.message; }
    },
    'maat.ffi.pythonCall': function (name, argsJson) {
      var args;
      try { args = parseArgsJson(argsJson); }
      catch (e) { return 'REFUSED BAD_TYPE verdict=contradicted: ' + e.message; }
      var run = runPythonBridge([{ call: String(name), args: args }]);
      if (!run.results.length)
        return 'REFUSED ' + run.code + ' verdict=' + run.verdict + ': ' + run.message;
      return formatResult(run.results[0]) + ' [' + run.environment + ']';
    },
    'maat.ffi.python': function () {
      var src = generatePythonBridge();
      return 'python bridge: ' + src.split('\n').length + ' lines, allowlist ' +
        PYTHON_CALLS.map(function (e) { return e.name; }).join(', ') +
        ' (' + (IS_NODE ? 'Node runs it via python3, no shell'
                         : 'browser generates code only, cannot run Python') + ')';
    },
    'maat.ffi.c': function () {
      return 'C bridge maat-ffi.c/.h: ' + C_SYMBOLS.map(function (e) {
        return e.name + ' [' + e.origin + ']';
      }).join(', ') + ' | compile: ' + C_COMPILE;
    },
    'maat.ffi.limits': function () {
      return 'FFI sandbox limits: maxArgs ' + DEFAULT_LIMITS.maxArgs +
        ', maxString ' + DEFAULT_LIMITS.maxString + ', maxArray ' + DEFAULT_LIMITS.maxArray +
        ', maxDepth ' + DEFAULT_LIMITS.maxDepth + ', maxFields ' + DEFAULT_LIMITS.maxFields +
        ', maxCalls ' + DEFAULT_LIMITS.maxCalls + ' per bridge; allowlist only, no eval, no shell, keeper ' + KEEPER;
    },
    'maat.ffi.demo': function () {
      var b = createDemoBridge();
      var lines = [
        'js.math.sqrt(144) = ' + formatResult(b.call('js.math.sqrt', [144])),
        'js.add(40, 2) = ' + formatResult(b.call('js.add', [40, 2])),
        'js.greet("keeper") = ' + formatResult(b.call('js.greet', ['keeper'])),
        'js.sum([1.5, 2, 3.5, 3]) = ' + formatResult(b.call('js.sum', [[1.5, 2, 3.5, 3]])),
        'js.pointScore({x:3,y:4,keeper:9}) = ' +
          formatResult(b.call('js.pointScore', [{ x: 3, y: 4, keeper: 9 }])),
        'js.circuit() = ' + formatResult(b.call('js.circuit', []))
      ];
      var py = runPythonBridge([
        { call: 'py.math.sqrt', args: [144] },
        { call: 'py.add', args: [40, 2] }
      ]);
      if (py.results.length) {
        lines.push('py.math.sqrt(144) = ' + formatResult(py.results[0]) + ' [' + py.environment + ']');
        lines.push('py.add(40, 2) = ' + formatResult(py.results[1]) + ' [' + py.environment + ']');
      } else {
        lines.push('python: ' + py.message);
      }
      lines.push('C: compile and run maat-ffi-demo (' + C_COMPILE + ')');
      return lines;
    }
  };

  return {
    KEEPER: KEEPER, CIRCUIT: CIRCUIT, ENVIRONMENT: ENVIRONMENT, IS_NODE: IS_NODE,
    DEFAULT_LIMITS: DEFAULT_LIMITS, POINT_SPEC: POINT_SPEC,
    createBridge: createBridge, createDemoBridge: createDemoBridge,
    marshal: function (value, spec, limits) {
      var l = {};
      Object.keys(DEFAULT_LIMITS).forEach(function (k) {
        l[k] = limits && limits[k] != null ? limits[k] : DEFAULT_LIMITS[k];
      });
      return marshal(value, spec, l, 0, 'value');
    },
    typeOf: typeOf, verdictFor: verdictFor,
    generatePythonBridge: generatePythonBridge, runPythonBridge: runPythonBridge,
    PYTHON_CALLS: PYTHON_CALLS, C_SYMBOLS: C_SYMBOLS, C_COMPILE: C_COMPILE,
    FFI_BUILTINS: FFI_BUILTINS
  };
});
