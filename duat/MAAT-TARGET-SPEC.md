# MAAT Target Specification — v2

**MAAT: Maya Ancient Assessment Truth.** One code. This document specifies
MAAT as a *universal compile target and runtime*, the role WebAssembly
plays for browsers: front ends (languages) compile **to** MAAT bytecode,
and any conforming MAAT VM runs it. The difference: MAAT bytecode carries
truth verdicts, and a conforming VM **refuses** claims that break the
truth rule — at load time, before any instruction executes.

Status of this spec vs code: the v1 format below is the existing
`duat/maat-binary.js` implementation, unchanged. Version 2 is implemented
in `duat/maat-target.js` (assembler, loader/validator, VM, MAAT front end,
mini-JS front end, glyph transport). Spec and code match; where they ever
disagree, the conformance suite `duat/maat-target-test.js` is the arbiter
and the disagreement is a bug. Conformance at writing: **42/42**.

Honest ceiling, stated once: no browser vendor ships a MAAT VM. WASM won
adoption because Google, Apple, Mozilla and Microsoft agreed to embed it.
MAAT-as-target is a working target/runtime today, not an adopted standard.
Its wedge is not speed — it is that a wrong claim cannot run.

## 1. Module format

All integers little-endian.

| Field | Size | Notes |
|---|---|---|
| Magic | 4 bytes | ASCII `MAAT` (4D 41 41 54) |
| Version | u8 | 1 = original bytecode; 2 = target format (adds CLAIM) |
| Constant count | u16 | |
| Constants | each: u16 length + UTF-8 JSON | numbers, strings, booleans, null, param-name arrays, claim records |
| Function count | u16 | |
| Function table | 12 bytes each | name const idx u16, params const idx u16, code offset u32, code length u32 |
| Main entry | 8 bytes | code offset u32, code length u32 |
| Code segments | variable | main code, then function code, offsets absolute in module |
| Checksum byte | u8 | weighted checksum over all preceding bytes: `s += byte[i] * (i+1) * 31`, low 8 bits |
| Keeper byte | u8 | digital root (1–9) of all preceding bytes including checksum; 0 maps to 9. Keeper 9 is the still point: corruption breaks the root. |

A v1 module loads and runs on a v2 VM unchanged. A CLAIM opcode in a v1
module is refused.

## 2. Instruction set

Stack machine. One-byte opcode; operands little-endian. Jump operands are
segment-relative instruction offsets (i32).

| Opcode | Name | Operand | Semantics |
|---|---|---|---|
| 0x00 | HALT | — | stop |
| 0x01 | CONST | u16 const idx | push constant |
| 0x02 | LOAD_VAR | u16 const idx (name) | push variable; unknown name refused |
| 0x03 | STORE_VAR | u16 const idx (name) | pop into variable |
| 0x04 | POP | — | discard top |
| 0x05 | PRINT | — | pop to output |
| 0x06–0x0A | ADD SUB MUL DIV MOD | — | binary arithmetic; DIV/MOD by zero refused |
| 0x0B–0x10 | EQ NE LT LE GT GE | — | comparisons, strict equality |
| 0x11 0x12 | AND OR | — | boolean |
| 0x13 0x14 | NEG NOT | — | unary |
| 0x15 | JUMP | i32 target | unconditional, segment-relative |
| 0x16 | JUMP_IF_FALSE | i32 target | pop, jump if falsy |
| 0x17 | CALL_HOST | u16 name idx, u8 argc | explicit host surface only; unknown host refused |
| 0x18 | CALL_USER | u16 fn idx, u8 argc | call function in module |
| 0x19 | RETURN | — | return top of stack |
| 0x1A | SNAPSHOT | — | mark: snapshot variables |
| 0x1B | RESTORE | — | rewind to last mark; no mark refused |
| 0x1C 0x1D | DUP SWAP | — | stack ops |
| 0x1E | CLAIM | u16 const idx (claim record) | **v2.** Validate claim (already validated at load); push its verdict string; record claim in run result |

Front-end constructs lower to these: circuit 1-2-4-8-7-5 and flip 3-6
unroll with `n` bound per step; for-range computes direction at runtime
(step +1/−1, inclusive both ends); timeline is SNAPSHOT…RESTORE.

## 3. Claim records and the truth rule

A claim record is a JSON constant:

```json
{ "__maatClaim": 1, "text": "...", "verdict": "unproven",
  "source": "...", "test": "...", "assert": "proven", "confidence": 0.5 }
```

`text`, `verdict`, `source` required in effect (see rules); `test`,
`assert`, `confidence` optional. Verdicts, exactly six:
**proven / documented / probable / unproven / contradicted / unfalsifiable**.

Load-time validation — every CLAIM in every segment, reachable or not:

1. No claim without **source + verdict**. Missing/empty source, or source
   "none"/"trust me", is refused. Invalid verdict is refused.
2. **Proven requires a test.** A proven claim with no test field is
   refused: pattern plus pattern is never proof.
3. Proven cannot rest on source `theory` or `pattern` alone.
4. **Assertion cannot exceed evidence.** If `assert` ranks above
   `verdict` (contradicted/unfalsifiable 0, unproven 1, probable 2,
   documented 3, proven 4), the module is refused.
5. Confidence, if present, must be within 0..1.

Refusal is total: the module does not load, no instruction runs, no
partial output. This is the category difference from WASM/JS, which
execute an asserted claim blind because their bytecode has no place to
carry a verdict.

What the target does **not** do: it cannot verify that a source is real
or a test was actually run. It enforces that claims carry their evidence
and never assert above it. Checking the evidence remains human work —
the runtime makes hiding it impossible, not unnecessary.

## 4. Glyph encoding (transport)

The same module bytes in MAAT Code glyph form: each byte becomes three
nonary glyphs (U+133FA–U+13402, digits 0–8; 9³ = 729 > 255),
most-significant digit first. Decoding refuses values above 255 and
lengths not a multiple of three; the decoded module then passes the same
keeper-checksum load gate. Glyph form is transport/display; the binary
form is canonical. (Packed glyph storage at ~3.17 bits/glyph exists
separately in `duat/maat-glyphbin.js`.)

## 5. Conformance rules for a VM

A conforming MAAT VM must:

- Refuse bad magic, unsupported version, truncated modules, and keeper
  checksum mismatch before parsing further.
- Scan all code segments at load: unknown opcodes, out-of-range constant/
  function indices, jump targets outside their segment, truncated
  instructions, and segments not ending on an instruction boundary are
  refused.
- Validate every CLAIM at load (Section 3), reachable or not.
- Refuse at run: stack underflow, unknown variable, unknown host call
  (host surface is explicit, never ambient — no eval, no DOM, no network
  unless the host hands it in), division/modulo by zero, rewind without
  mark, and configurable step/call-depth limits.
- Produce identical output for identical modules. Front ends must produce
  identical output direct vs via target for the supported subset.

## 6. Front ends (reference)

- **MAAT source** (`compileMaat`, via `duat/lang.js` parser): let/set,
  print, if/else, while, for-range (up/down, inclusive), loop, circuit,
  flip, functions/recursion, break/continue, mark/rewind, timeline,
  host builtins (fib, root, keeper, circuit, vortex).
- **Mini-JS** (`compileJS`): a real JavaScript subset — let/const/var,
  function/return/recursion, if/else, while, for(init;cond;inc),
  break/continue, assignment and compound assignment, ++/-- postfix,
  arithmetic/comparison/logic, strings/numbers/booleans/null,
  console.log, and `claim(text, verdict, source, test)` /
  `assertClaim(...)` with string-literal arguments (so the claim record
  is load-checked). Outside the subset — objects, arrays, classes,
  closures-as-values, async, DOM, exceptions, comma declarations — is a
  plain compile error, never silent miscompilation.

## 7. Versioning

Version byte gates features: v1 = base bytecode; v2 = CLAIM. Future
versions must keep v1/v2 modules loadable or refuse them plainly — never
run them with changed meaning. New opcodes append; existing opcode
numbers never change meaning. The keeper byte and checksum algorithm are
frozen across versions.

## 8. Measured, not claimed

From `duat/maat-target-test.js` on the build machine: conformance 42/42;
200,000-iteration loop module is 108 bytes and runs on the target VM at
~1.2M iterations/sec (interpreted VM — the WASM road,
`duat/maat-wasm.js`, is the fast path at 43–67× the JS interpreter, and
native MAAT runs ~139.8M iterations/sec; the target VM's job is
enforcement and portability, not raw speed). Proof demo in the suite:
the same program asserting "time travel works (proven)" is accepted by a
plain JS runtime and refused by the MAAT target at load.

Not proven / not claimed: browser-vendor adoption, full JavaScript or C
coverage, float/string performance parity, verification that cited
sources/tests are genuine, and any physical claim — Gate One (printed
YBCO superconductivity at 77 K with controls) remains the next physical
verdict, written by a sample, not by code.
