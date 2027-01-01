/* MAAT self-hosting compiler: MAAT compiling MAAT to MAAT binary.
   The compiler below (MAAT_SOURCE_COMPILER) is written IN the MAAT language:
   lexer, recursive-descent parser, code generator, constant pool with dedup,
   function table, serializer and keeper checksum all run as MAAT code on the
   lang.js interpreter, emitting bytecode bytes compatible with the
   maat-binary.js VM (same layout, same opcode table, same checksums).
   For canonical programs in the supported subset the emitted bytes are
   byte-for-byte identical to the JS compiler in maat-binary.js (tested).

   Host JS does only this: UTF-8 encode the input program, preload its bytes
   into Rodin RAM (memory-mapped input, like stdin), run the interpreter,
   collect the printed bytes, and hand them to the VM. No lexing, parsing,
   code generation or serialization happens in host JS.

   Simple surface (coordinator wires these into lang.js MAAT_CODE_BUILTINS):
     print maat.compileSelf("circuit { print n; } flip { print n; } print keeper;");
     print maat.runSelf("let x = 6; print x * 7;");
     print maat.selfHosted();
     print maat.encode("circuit { print n; } flip { print n; } print keeper;"); // glyph kept
   Glyph form is preserved throughout, never simplified away: the example
   program and the full compiler source (in glyph blocks under the
   6560-byte single-block limit) round-trip glyph-exact, tested.

   Coverage: nested fn anywhere a statement fits (fn table order and the
   JS compiler's double-collect of fn bodies replicated byte-for-byte),
   glyph statements and glyph variables (maat.glyph / maatglyphN), multi-dot
   host calls (maat.chain.generation), else-if, legacy single-statement
   if/loop bodies, number forms 5. / 1.50 / 007.500 / 1.2.3 normalized to
   the JS constant. A prescan pass records every fn declaration before the
   main pass, so hoisted calls, builtin-shadowing fns and unknown host
   calls all emit constants in JS compiler order.

   Honest limits (subset): source <= 2048 bytes; the interpreter step
   budget for the compiler run scales with source size (100000 +
   900/byte, opt-in via lang.js runMaat opts.maxSteps, default cap for
   ordinary programs unchanged) so the full source buffer is usable;
   main code <= 2560 bytes; fn code <= 2560 bytes; <= 256 constants
   (<= 1536 JSON bytes, one constant <= 1280); <= 32 functions counting
   nested duplicates, <= 12 params each; dotted names <= 8 segments;
   reserved words (let/fn/print/if/...) cannot be identifiers, and glyph
   names cannot be let/parameter names; keyword recognition is length +
   base-31 hash (a same-length identifier with a colliding hash would
   misread as that keyword; fn/var names are stored and compared exactly);
   dotted host calls accept any namespace (JS parser restricts the list);
   not reentrant (one fixed Rodin RAM region, cells 0..12175).
   Physical superconducting core not yet demonstrated; Gate One first. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatSelf = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* The compiler, in MAAT. Input contract: driver sets srcLen and preloads
     source bytes at Rodin RAM byte address 16384 + cell*4, cells 0..srcLen-1.
     Output: print of each binary byte, or print -1 then an error code
     (1 bad character, 2 syntax, 3 unsupported construct, 4 limit exceeded,
     5 unterminated string/block). */
  var MAAT_SOURCE_COMPILER = `
# MAAT self-hosting compiler: MAAT compiling MAAT to MAAT binary.
# Lexer, parser, codegen, constant pool, serializer, keeper checksum: MAAT.
# RAM map (word cells, byte addr 16384+cell*4): source 0 (2048), main code
# 2048 (2560), fn code 4608 (2560), constant bytes 7168 (1536), scratch
# 8704 (1280),
# const table 9984 (256), fn table 10496 (32 x 32), break patches 11520,
# continue patches 11776, loop frames 12032, dotted-name segments 12160.
let halted = 0;
let errCode = 0;
let pos = 0;
let tok = 0;
let tokStart = 0;
let tokLen = 0;
let tokHash = 0;
let tokVal = 0;
let eKind = 0;
let eVal = 0;
let emitBase = 24576;
let emitLen = 0;
let emitCap = 2560;
let mainLen = 0;
let fnCodeLen = 0;
let constCount = 0;
let constBytesLen = 0;
let scrLen = 0;
let fnCount = 0;
let hidden = 0;
let curHid = 0;
let breakTop = 0;
let contTop = 0;
let loopDepth = 0;
let outPos = 0;
let sumW = 0;
let sum9 = 0;
let cch0l = 0; let cch0a = 0; let cch0b = 0; let cch0c = 0; let cch0i = 0;
let cch1l = 0; let cch1a = 0; let cch1b = 0; let cch1c = 0; let cch1i = 0;
let cch2l = 0; let cch2a = 0; let cch2b = 0; let cch2c = 0; let cch2i = 0;
let cch3l = 0; let cch3a = 0; let cch3b = 0; let cch3c = 0; let cch3i = 0;
let cchNext = 0;

fn rd(c) = rodin.ram(16384 + c * 4);
fn wr(c, v) { rodin.ram(16384 + c * 4, v); return v; }
fn srcAt(i) = rodin.ram(16384 + i * 4);
fn err(code) { if (halted == 0) { halted = 1; errCode = code; } return 0; }
fn isDigit(c) { if (c >= 48 && c <= 57) { return 1; } return 0; }
fn isAlpha(c) {
  if (c >= 65 && c <= 90) { return 1; }
  if (c >= 97 && c <= 122) { return 1; }
  if (c == 95) { return 1; }
  return 0;
}
fn isAlnum(c) { if (isAlpha(c) == 1) { return 1; } return isDigit(c); }
fn expectOp(v) { if (tok == 4 && tokVal == v) { advance(); } else { err(2); } return 0; }
fn semi() { if (tok == 4 && tokVal == 59) { advance(); } return 0; }

fn kwCode() {
  if (tokLen == 1) { return 0; }
  if (tokLen == 2) {
    if (tokHash == 3357) { return 5; }
    if (tokHash == 3272) { return 2; }
    return 0;
  }
  if (tokLen == 3) {
    if (tokHash == 107035) { return 1; }
    if (tokHash == 101577) { return 7; }
    return 0;
  }
  if (tokLen == 4) {
    if (tokHash == 3327652) { return 8; }
    if (tokHash == 3145837) { return 10; }
    if (tokHash == 3344077) { return 11; }
    if (tokHash == 3116345) { return 17; }
    return 0;
  }
  if (tokLen == 5) {
    if (tokHash == 106934957) { return 4; }
    if (tokHash == 113101617) { return 6; }
    if (tokHash == 94001407) { return 15; }
    return 0;
  }
  if (tokLen == 6) {
    if (tokHash == 3360570672) { return 3; }
    if (tokHash == 3360648379) { return 12; }
    if (tokHash == 3507215344) { return 14; }
    return 0;
  }
  if (tokLen == 7) {
    if (tokHash == 90977271785) { return 9; }
    return 0;
  }
  if (tokLen == 8) {
    if (tokHash == 3287868298305) { return 13; }
    if (tokHash == 2825521278119) { return 16; }
    return 0;
  }
  return 0;
}

fn advance() {
  tokHash = 0;
  tokVal = 0;
  while (pos < srcLen) {
    let c = rodin.ram(16384 + pos * 4);
    if (c == 32 || c == 9 || c == 10 || c == 13) { pos = pos + 1; }
    else {
      if (c == 35 || (c == 47 && pos + 1 < srcLen && rodin.ram(16384 + (pos + 1) * 4) == 47)) {
        while (pos < srcLen && rodin.ram(16384 + pos * 4) != 10) { pos = pos + 1; }
      } else { break; }
    }
  }
  if (pos >= srcLen) { tok = 0; tokStart = pos; tokLen = 0; return 0; }
  let c = rodin.ram(16384 + pos * 4);
  tokStart = pos;
  if (c >= 48 && c <= 57) {
    while (pos < srcLen) {
      c = rodin.ram(16384 + pos * 4);
      if (c >= 48 && c <= 57) { pos = pos + 1; }
      else {
        if (c == 46 && pos + 1 < srcLen && rodin.ram(16384 + (pos + 1) * 4) != 46) { pos = pos + 1; }
        else { break; }
      }
    }
    tok = 1;
    tokLen = pos - tokStart;
    return 0;
  }
  if (c == 34) {
    pos = pos + 1;
    tokStart = pos;
    while (pos < srcLen && rodin.ram(16384 + pos * 4) != 34) { pos = pos + 1; }
    if (pos >= srcLen) { err(5); tok = 2; tokLen = pos - tokStart; return 0; }
    tok = 2;
    tokLen = pos - tokStart;
    pos = pos + 1;
    return 0;
  }
  if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c == 95) {
    let h = 0;
    while (pos < srcLen) {
      c = rodin.ram(16384 + pos * 4);
      if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c == 95) { h = h * 31 + c; pos = pos + 1; }
      else { break; }
    }
    tok = 3;
    tokLen = pos - tokStart;
    tokHash = h;
    return 0;
  }
  if (c == 240 && pos + 3 < srcLen && rodin.ram(16384 + (pos + 1) * 4) == 147) {
    let g2 = rodin.ram(16384 + (pos + 2) * 4);
    let g3 = rodin.ram(16384 + (pos + 3) * 4);
    if (g2 == 143 && g3 >= 186 && g3 <= 191) { tok = 5; tokVal = g3 - 186; tokLen = 4; pos = pos + 4; return 0; }
    if (g2 == 144 && g3 >= 128 && g3 <= 130) { tok = 5; tokVal = 6 + g3 - 128; tokLen = 4; pos = pos + 4; return 0; }
  }
  let c2 = 0;
  if (pos + 1 < srcLen) { c2 = rodin.ram(16384 + (pos + 1) * 4); }
  tok = 4;
  tokLen = 1;
  tokVal = c;
  pos = pos + 1;
  if (c == 61 && c2 == 61) { tokVal = 1001; tokLen = 2; pos = pos + 1; }
  if (c == 33 && c2 == 61) { tokVal = 1002; tokLen = 2; pos = pos + 1; }
  if (c == 60 && c2 == 61) { tokVal = 1003; tokLen = 2; pos = pos + 1; }
  if (c == 62 && c2 == 61) { tokVal = 1004; tokLen = 2; pos = pos + 1; }
  if (c == 38 && c2 == 38) { tokVal = 1005; tokLen = 2; pos = pos + 1; }
  if (c == 124 && c2 == 124) { tokVal = 1006; tokLen = 2; pos = pos + 1; }
  if (c == 46 && c2 == 46) { tokVal = 1007; tokLen = 2; pos = pos + 1; }
  if (tokLen == 1) {
    if (c != 40 && c != 41 && c != 123 && c != 125 && c != 59 && c != 44 && c != 61 && c != 60 && c != 62 && c != 43 && c != 45 && c != 42 && c != 47 && c != 37 && c != 33 && c != 46) { err(1); }
  }
  return 0;
}

fn emit(b) {
  if (emitLen >= emitCap) { err(4); return 0; }
  rodin.ram(emitBase + emitLen * 4, b);
  emitLen = emitLen + 1;
  return b;
}
fn emitU16(v) { emit(v % 256); emit((v - v % 256) / 256); return v; }
fn emitI32(v) {
  if (emitLen + 4 > emitCap) { err(4); return 0; }
  let i = 0;
  while (i < 4) { rodin.ram(emitBase + (emitLen + i) * 4, v % 256); v = (v - v % 256) / 256; i = i + 1; }
  emitLen = emitLen + 4;
  return 0;
}
fn patchI32(p, v) {
  let i = 0;
  while (i < 4) { rodin.ram(emitBase + (p + i) * 4, v % 256); v = (v - v % 256) / 256; i = i + 1; }
  return 0;
}
fn scrByte(b) {
  if (scrLen >= 1280) { err(4); return 0; }
  rodin.ram(51200 + scrLen * 4, b);
  scrLen = scrLen + 1;
  return b;
}
fn scrSpan(s, l) {
  if (scrLen + l > 1280) { err(4); return 0; }
  let i = 0;
  while (i < l) { rodin.ram(51200 + scrLen * 4, rodin.ram(16384 + (s + i) * 4)); scrLen = scrLen + 1; i = i + 1; }
  return 0;
}
fn hexDigit(d) { if (d < 10) { return 48 + d; } return 87 + d; }
fn scrQuoted(s, l) {
  if (scrLen + l + 2 > 1280) { err(4); return 0; }
  rodin.ram(51200 + scrLen * 4, 34);
  scrLen = scrLen + 1;
  let i = 0;
  while (i < l) {
    if (scrLen + 6 > 1280) { err(4); return 0; }
    let c = rodin.ram(16384 + (s + i) * 4);
    if (c > 34 && c != 92) {
      rodin.ram(51200 + scrLen * 4, c);
      scrLen = scrLen + 1;
    } else { if (c == 34 || c == 92) {
      rodin.ram(51200 + scrLen * 4, 92);
      rodin.ram(51200 + (scrLen + 1) * 4, c);
      scrLen = scrLen + 2;
    } else { if (c == 10) {
      rodin.ram(51200 + scrLen * 4, 92);
      rodin.ram(51200 + (scrLen + 1) * 4, 110);
      scrLen = scrLen + 2;
    } else { if (c == 13) {
      rodin.ram(51200 + scrLen * 4, 92);
      rodin.ram(51200 + (scrLen + 1) * 4, 114);
      scrLen = scrLen + 2;
    } else { if (c == 9) {
      rodin.ram(51200 + scrLen * 4, 92);
      rodin.ram(51200 + (scrLen + 1) * 4, 116);
      scrLen = scrLen + 2;
    } else { if (c < 32) {
      rodin.ram(51200 + scrLen * 4, 92);
      rodin.ram(51200 + (scrLen + 1) * 4, 117);
      rodin.ram(51200 + (scrLen + 2) * 4, 48);
      rodin.ram(51200 + (scrLen + 3) * 4, 48);
      rodin.ram(51200 + (scrLen + 4) * 4, hexDigit((c - c % 16) / 16));
      rodin.ram(51200 + (scrLen + 5) * 4, hexDigit(c % 16));
      scrLen = scrLen + 6;
    } else {
      rodin.ram(51200 + scrLen * 4, c);
      scrLen = scrLen + 1;
    } } } } } }
    i = i + 1;
  }
  rodin.ram(51200 + scrLen * 4, 34);
  scrLen = scrLen + 1;
  return 0;
}

fn scrIntRec(v) {
  if (v >= 10) { scrIntRec((v - v % 10) / 10); }
  scrByte(48 + v % 10);
  return 0;
}
fn scrInt(v) {
  if (v < 0) { scrByte(45); v = 0 - v; }
  scrIntRec(v);
  return 0;
}
fn constEq(idx) {
  let off = rodin.ram(56320 + idx * 8);
  let j = 0;
  while (j < scrLen) {
    if (rodin.ram(45056 + (off + j) * 4) != rodin.ram(51200 + j * 4)) { return 0; }
    j = j + 1;
  }
  return 1;
}
fn addConst() {
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  if (scrLen > 0) { b0 = rodin.ram(51200); }
  if (scrLen > 1) { b1 = rodin.ram(51204); }
  if (scrLen > 2) { b2 = rodin.ram(51208); }
  if (scrLen > 0 && scrLen == cch0l && b0 == cch0a && b1 == cch0b && b2 == cch0c && (scrLen <= 3 || constEq(cch0i) == 1)) { return cch0i; }
  if (scrLen > 0 && scrLen == cch1l && b0 == cch1a && b1 == cch1b && b2 == cch1c && (scrLen <= 3 || constEq(cch1i) == 1)) { return cch1i; }
  if (scrLen > 0 && scrLen == cch2l && b0 == cch2a && b1 == cch2b && b2 == cch2c && (scrLen <= 3 || constEq(cch2i) == 1)) { return cch2i; }
  if (scrLen > 0 && scrLen == cch3l && b0 == cch3a && b1 == cch3b && b2 == cch3c && (scrLen <= 3 || constEq(cch3i) == 1)) { return cch3i; }
  let res = 0 - 1;
  let i = 0;
  while (i < constCount) {
    if (rodin.ram(56324 + i * 8) == scrLen && constEq(i) == 1) { res = i; i = constCount; }
    else { i = i + 1; }
  }
  if (res < 0) {
    if (constCount >= 256 || constBytesLen + scrLen > 1536) { err(4); return 0; }
    let j = 0;
    while (j < scrLen) { rodin.ram(45056 + (constBytesLen + j) * 4, rodin.ram(51200 + j * 4)); j = j + 1; }
    rodin.ram(56320 + constCount * 8, constBytesLen);
    rodin.ram(56324 + constCount * 8, scrLen);
    constBytesLen = constBytesLen + scrLen;
    res = constCount;
    constCount = constCount + 1;
  }
  if (cchNext == 0) { cch0l = scrLen; cch0a = b0; cch0b = b1; cch0c = b2; cch0i = res; }
  if (cchNext == 1) { cch1l = scrLen; cch1a = b0; cch1b = b1; cch1c = b2; cch1i = res; }
  if (cchNext == 2) { cch2l = scrLen; cch2a = b0; cch2b = b1; cch2c = b2; cch2i = res; }
  if (cchNext == 3) { cch3l = scrLen; cch3a = b0; cch3b = b1; cch3c = b2; cch3i = res; }
  cchNext = (cchNext + 1) % 4;
  return res;
}

fn emitConstOp(op) {
  let idx = addConst();
  if (emitLen + 3 > emitCap) { err(4); return idx; }
  rodin.ram(emitBase + emitLen * 4, op);
  rodin.ram(emitBase + (emitLen + 1) * 4, idx % 256);
  rodin.ram(emitBase + (emitLen + 2) * 4, (idx - idx % 256) / 256);
  emitLen = emitLen + 3;
  return idx;
}
fn constName(op, s, l) { scrLen = 0; scrQuoted(s, l); return emitConstOp(op); }
fn constInt(op, v) { scrLen = 0; scrInt(v); return emitConstOp(op); }
fn constNull(op) { scrLen = 0; scrByte(110); scrByte(117); scrByte(108); scrByte(108); return emitConstOp(op); }
fn constLetter(op, c) { scrLen = 0; scrByte(34); scrByte(c); scrByte(34); return emitConstOp(op); }
fn constHidden(op, kind, n) {
  scrLen = 0;
  scrByte(34); scrByte(95); scrByte(95);
  if (kind == 0) { scrByte(101); scrByte(110); scrByte(100); }
  if (kind == 1) { scrByte(99); scrByte(111); scrByte(117); scrByte(110); scrByte(116); }
  if (kind == 2) { scrByte(105); scrByte(100); scrByte(120); }
  scrInt(n);
  scrByte(34);
  return emitConstOp(op);
}

fn constGlyph(op, kind, gi) {
  scrLen = 0;
  scrByte(34); scrByte(109); scrByte(97); scrByte(97); scrByte(116);
  if (kind == 1) { scrByte(46); scrByte(103); scrByte(108); scrByte(121); scrByte(112); scrByte(104); }
  else {
    scrByte(103); scrByte(108); scrByte(121); scrByte(112); scrByte(104);
    scrByte(48 + gi);
  }
  scrByte(34);
  return emitConstOp(op);
}

fn ftab(i) = 10496 + i * 32;
fn spanEq(s1, l1, s2, l2) {
  if (l1 != l2) { return 0; }
  let i = 0;
  while (i < l1) {
    if (srcAt(s1 + i) != srcAt(s2 + i)) { return 0; }
    i = i + 1;
  }
  return 1;
}
fn findFn(s, l) {
  let found = 0 - 1;
  let i = 0;
  while (i < fnCount) {
    if (spanEq(s, l, rd(ftab(i)), rd(ftab(i) + 1)) == 1) { found = i; }
    i = i + 1;
  }
  return found;
}
fn skipBlockTokens() {
  let depth = 0;
  while (tok != 0 && halted == 0) {
    if ((tok == 4 && tokVal == 123)) { depth = depth + 1; advance(); }
    else {
      if ((tok == 4 && tokVal == 125)) {
        depth = depth - 1;
        advance();
        if (depth == 0) { return 0; }
      } else { advance(); }
    }
  }
  err(5);
  return 0;
}
fn skipExprSemi() {
  advance();
  let depth = 0;
  while (tok != 0 && halted == 0) {
    if (tok == 4 && tokVal == 40) { depth = depth + 1; }
    if (tok == 4 && tokVal == 41) { depth = depth - 1; }
    if (depth == 0 && tok == 4 && tokVal == 59) { advance(); return 0; }
    if (depth == 0 && tok == 4 && tokVal == 125) { return 0; }
    advance();
  }
  return 0;
}
fn isFnDeclAhead() {
  let resume = tokStart;
  let ok = 0;
  advance();
  if (tok == 3) {
    advance();
    if (tok == 4 && tokVal == 40) {
      let depth = 0;
      while (tok != 0 && halted == 0) {
        if (tok == 4 && tokVal == 40) { depth = depth + 1; }
        if (tok == 4 && tokVal == 41) { depth = depth - 1; if (depth == 0) { advance(); break; } }
        advance();
      }
      if (tok == 4 && (tokVal == 123 || tokVal == 61)) { ok = 1; }
    }
  }
  pos = resume;
  advance();
  return ok;
}
fn recordFnDecl() {
  advance();
  if (tok != 3) { err(2); return 0; }
  if (fnCount >= 32) { err(4); return 0; }
  let fi = fnCount;
  fnCount = fnCount + 1;
  wr(ftab(fi), tokStart);
  wr(ftab(fi) + 1, tokLen);
  wr(ftab(fi) + 4, 0);
  advance();
  expectOp(40);
  let pc = 0;
  if (tok != 4 || tokVal != 41) {
    while (halted == 0) {
      if (tok != 3) { err(2); return 0; }
      if (pc >= 12) { err(4); return 0; }
      wr(ftab(fi) + 5 + pc * 2, tokStart);
      wr(ftab(fi) + 6 + pc * 2, tokLen);
      pc = pc + 1;
      advance();
      if (tok == 4 && tokVal == 44) { advance(); } else { break; }
    }
  }
  wr(ftab(fi) + 4, pc);
  expectOp(41);
  if (tok == 4 && tokVal == 61) {
    wr(ftab(fi) + 31, 0 - tokStart);
    skipExprSemi();
  } else {
    if (tok == 4 && tokVal == 123) {
      let bp = tokStart;
      wr(ftab(fi) + 31, bp);
      skipBlockTokens();
      let resume = tokStart;
      if (hasFnBytes(bp, resume) == 1) { scanNested(bp); scanNested(bp); }
      pos = resume;
      advance();
    } else { err(2); }
  }
  return 0;
}
fn scanNested(bp) {
  pos = bp;
  advance();
  let depth = 0;
  while (tok != 0 && halted == 0) {
    if (tok == 4 && tokVal == 123) { depth = depth + 1; advance(); }
    else {
      if (tok == 4 && tokVal == 125) {
        depth = depth - 1;
        advance();
        if (depth == 0) { return 0; }
      } else {
        if (tok == 3 && tokLen == 2 && tokHash == 3272 && isFnDeclAhead() == 1) { recordFnDecl(); }
        else { advance(); }
      }
    }
  }
  return 0;
}
fn hasFnBytes(a, b) {
  let i = a;
  while (i + 1 < b) {
    if (rodin.ram(16384 + i * 4) == 102 && rodin.ram(16384 + (i + 1) * 4) == 110) { return 1; }
    i = i + 1;
  }
  return 0;
}
fn prescanFns() {
  if (hasFnBytes(0, srcLen) == 0) { return 0; }
  pos = 0;
  advance();
  while (tok != 0 && halted == 0) {
    if (tok == 3 && tokLen == 2 && tokHash == 3272 && isFnDeclAhead() == 1) { recordFnDecl(); }
    else { advance(); }
  }
  return 0;
}
fn skipFnDecl() {
  advance();
  if (tok != 3) { err(2); return 0; }
  advance();
  expectOp(40);
  while (tok != 0 && (tok != 4 || tokVal != 41) && halted == 0) { advance(); }
  expectOp(41);
  if (tok == 4 && tokVal == 61) { skipExprSemi(); }
  else {
    if (tok == 4 && tokVal == 123) { skipBlockTokens(); }
    else { err(2); }
  }
  return 0;
}

fn parseExpr(minPrec) { parseUnary(); parseRest(minPrec); return 0; }
fn parseRest(minPrec) {
  while (halted == 0 && tok == 4) {
    let p = 0;
    if (tokVal == 1006) { p = 1; }
    else { if (tokVal == 1005) { p = 2; }
    else { if (tokVal == 1001 || tokVal == 1002 || tokVal == 60 || tokVal == 1003 || tokVal == 62 || tokVal == 1004) { p = 3; }
    else { if (tokVal == 43 || tokVal == 45) { p = 4; }
    else { if (tokVal == 42 || tokVal == 47 || tokVal == 37) { p = 5; } } } } }
    if (p == 0 || p < minPrec) { break; }
    let op = tokVal;
    advance();
    parseExpr(p + 1);
    if (op == 43) { emit(6); }
    else { if (op == 45) { emit(7); }
    else { if (op == 42) { emit(8); }
    else { if (op == 47) { emit(9); }
    else { if (op == 37) { emit(10); }
    else { if (op == 1001) { emit(11); }
    else { if (op == 1002) { emit(12); }
    else { if (op == 60) { emit(13); }
    else { if (op == 1003) { emit(14); }
    else { if (op == 62) { emit(15); }
    else { if (op == 1004) { emit(16); }
    else { if (op == 1005) { emit(17); }
    else { emit(18); } } } } } } } } } } } }
    eKind = 0;
  }
  return 0;
}

fn parseUnary() {
  if ((tok == 4 && tokVal == 45)) { advance(); parseUnary(); emit(19); eKind = 0; return 0; }
  if ((tok == 4 && tokVal == 33)) { advance(); parseUnary(); emit(20); eKind = 0; return 0; }
  primary();
  return 0;
}
fn numValue(s, l) {
  let v = 0;
  let i = 0;
  let frac = 0;
  let div = 1;
  while (i < l) {
    let c = srcAt(s + i);
    if (c == 46) { frac = 1; }
    else {
      if (frac == 1) { div = div * 10; v = v + (c - 48) / div; }
      else { v = v * 10 + (c - 48); }
    }
    i = i + 1;
  }
  return v;
}
fn primary() {
  if (halted == 1) { return 0; }
  if (tok == 1) {
    let s = tokStart;
    let l = tokLen;
    while (l > 1 && srcAt(s) == 48 && isDigit(srcAt(s + 1)) == 1) { s = s + 1; l = l - 1; }
    let end = s + l;
    let i = s;
    let dotPos = 0 - 1;
    while (i < end) {
      if (srcAt(i) == 46) {
        if (dotPos >= 0) { end = i; i = end; }
        else { dotPos = i; i = i + 1; }
      } else { i = i + 1; }
    }
    if (dotPos >= 0) {
      while (end > dotPos + 1 && srcAt(end - 1) == 48) { end = end - 1; }
      if (end == dotPos + 1) { end = dotPos; }
    }
    l = end - s;
    scrLen = 0;
    scrSpan(s, l);
    emitConstOp(1);
    eKind = 1;
    eVal = numValue(s, l);
    advance();
    return 0;
  }
  if (tok == 5) { constGlyph(2, 0, tokVal); eKind = 0; advance(); return 0; }
  if (tok == 2) { constName(1, tokStart, tokLen); eKind = 0; advance(); return 0; }
  if ((tok == 4 && tokVal == 40)) { advance(); parseExpr(0); expectOp(41); return 0; }
  if (tok == 3) {
    let s = tokStart;
    let l = tokLen;
    let h = tokHash;
    advance();
    emitName(s, l, h);
    return 0;
  }
  err(2);
  advance();
  constInt(1, 0);
  eKind = 0;
  return 0;
}
fn parseArgs() {
  expectOp(40);
  let argc = 0;
  if ((tok != 4 || tokVal != 41)) {
    while (halted == 0) {
      parseExpr(0);
      argc = argc + 1;
      if ((tok == 4 && tokVal == 44)) { advance(); } else { break; }
    }
  }
  expectOp(41);
  return argc;
}
fn emitCallName(s, l, h, argc) {
  let fi = findFn(s, l);
  if (fi >= 0) { emit(24); emitU16(fi); emit(argc); return 0; }
  constName(23, s, l);
  emit(argc);
  return 0;
}

fn emitName(s, l, h) {
  eKind = 0;
  if (l == 4 && h == 3569038) { scrLen = 0; scrSpan(s, l); emitConstOp(1); return 0; }
  if (l == 5 && h == 97196323) { scrLen = 0; scrSpan(s, l); emitConstOp(1); return 0; }
  if (l == 6 && h == 3159714546 && (tok != 4 || tokVal != 40)) { constInt(1, keeper); return 0; }
  if ((tok == 4 && tokVal == 46)) {
    let segs = 0;
    wr(12160, s);
    wr(12161, l);
    segs = 1;
    while (tok == 4 && tokVal == 46 && halted == 0) {
      advance();
      if (tok != 3) { err(2); return 0; }
      if (segs >= 8) { err(4); return 0; }
      wr(12160 + segs * 2, tokStart);
      wr(12161 + segs * 2, tokLen);
      segs = segs + 1;
      advance();
    }
    let argc = parseArgs();
    scrLen = 0;
    scrByte(34);
    let gi = 0;
    while (gi < segs) {
      if (gi > 0) { scrByte(46); }
      scrSpan(rd(12160 + gi * 2), rd(12161 + gi * 2));
      gi = gi + 1;
    }
    scrByte(34);
    let idx = addConst();
    emit(23);
    emitU16(idx);
    emit(argc);
    return 0;
  }
  if ((tok == 4 && tokVal == 40)) {
    let argc = parseArgs();
    emitCallName(s, l, h, argc);
    return 0;
  }
  constName(2, s, l);
  return 0;
}

fn pushLoop(contTarget) {
  if (loopDepth >= 32) { err(4); return 0; }
  let f = 12032 + loopDepth * 4;
  wr(f, breakTop);
  wr(f + 1, contTop);
  wr(f + 2, contTarget);
  loopDepth = loopDepth + 1;
  return 0;
}
fn popLoop(endPos, contPos) {
  loopDepth = loopDepth - 1;
  let f = 12032 + loopDepth * 4;
  let i = rd(f);
  while (i < breakTop) { patchI32(rd(11520 + i), endPos); i = i + 1; }
  breakTop = rd(f);
  i = rd(f + 1);
  while (i < contTop) { patchI32(rd(11776 + i), contPos); i = i + 1; }
  contTop = rd(f + 1);
  return 0;
}
fn recordBreak(p) {
  if (breakTop >= 256) { err(4); return 0; }
  wr(11520 + breakTop, p);
  breakTop = breakTop + 1;
  return 0;
}
fn recordCont(p) {
  if (contTop >= 256) { err(4); return 0; }
  wr(11776 + contTop, p);
  contTop = contTop + 1;
  return 0;
}
fn block() {
  expectOp(123);
  while (halted == 0 && tok != 0 && (tok != 4 || tokVal != 125)) { statement(0); }
  expectOp(125);
  return 0;
}
fn blockOrStmt() {
  if ((tok == 4 && tokVal == 123)) { block(); } else { statement(0); }
  return 0;
}
fn condParen() {
  if ((tok == 4 && tokVal == 40)) { advance(); parseExpr(0); expectOp(41); }
  else { parseExpr(0); }
  return 0;
}
fn emitSeqEntry(v, i) {
  constHidden(2, 2, curHid);
  constInt(1, i);
  emit(11);
  emit(22);
  let jp = emitLen;
  emitI32(0);
  constInt(1, v);
  constLetter(3, 110);
  patchI32(jp, emitLen);
  return 0;
}
fn statement(top) {
  if (halted == 1 || tok == 0) { return 0; }
  if (tok == 5) {
    let gi = tokVal;
    advance();
    semi();
    constInt(1, gi);
    constGlyph(23, 1, gi);
    emit(1);
    emit(5);
    return 0;
  }
  let kc = 0;
  if (tok == 3) { kc = kwCode(); }
  if (kc == 1) {
    advance();
    if (tok != 3) { err(2); return 0; }
    let s = tokStart;
    let l = tokLen;
    advance();
    expectOp(61);
    parseExpr(0);
    semi();
    constName(3, s, l);
    return 0;
  }
  if (kc == 2) { skipFnDecl(); return 0; }
  if (kc == 3) {
    advance();
    if ((tok == 4 && tokVal == 59) || (tok == 4 && tokVal == 125) || tok == 0) { constNull(1); }
    else { parseExpr(0); }
    semi();
    emit(25);
    return 0;
  }
  if (kc == 4) { advance(); parseExpr(0); semi(); emit(5); return 0; }
  if (kc == 5) {
    advance();
    condParen();
    emit(22);
    let jp = emitLen;
    emitI32(0);
    blockOrStmt();
    if (tok == 3 && tokLen == 4 && tokHash == 3116345) {
      advance();
      emit(21);
      let ep = emitLen;
      emitI32(0);
      patchI32(jp, emitLen);
      blockOrStmt();
      patchI32(ep, emitLen);
    } else { patchI32(jp, emitLen); }
    return 0;
  }
  if (kc == 6) {
    advance();
    let start = emitLen;
    condParen();
    emit(22);
    let jp = emitLen;
    emitI32(0);
    pushLoop(start);
    block();
    emit(21);
    emitI32(start);
    patchI32(jp, emitLen);
    popLoop(emitLen, start);
    return 0;
  }
  if (kc == 7) {
    advance();
    if (tok != 3) { err(2); return 0; }
    let s = tokStart;
    let l = tokLen;
    advance();
    if (tok != 3 || tokLen != 2 || tokHash != 3365) { err(2); return 0; }
    advance();
    let hid = hidden;
    hidden = hidden + 1;
    parseExpr(0);
    let fromKind = eKind;
    let fromVal = eVal;
    constName(3, s, l);
    expectOp(1007);
    parseExpr(0);
    let desc = 0;
    if (fromKind == 1 && eKind == 1 && fromVal > eVal) { desc = 1; }
    constHidden(3, 0, hid);
    let start = emitLen;
    constName(2, s, l);
    constHidden(2, 0, hid);
    if (desc == 1) { emit(16); } else { emit(14); }
    emit(22);
    let jp = emitLen;
    emitI32(0);
    pushLoop(0 - 1);
    block();
    let inc = emitLen;
    constName(2, s, l);
    if (desc == 1) { constInt(1, 0 - 1); } else { constInt(1, 1); }
    emit(6);
    constName(3, s, l);
    emit(21);
    emitI32(start);
    patchI32(jp, emitLen);
    popLoop(emitLen, inc);
    return 0;
  }
  if (kc == 8) {
    advance();
    let hid = hidden;
    hidden = hidden + 1;
    constInt(1, 0);
    constLetter(3, 105);
    parseExpr(0);
    constHidden(3, 1, hid);
    let start = emitLen;
    constLetter(2, 105);
    constHidden(2, 1, hid);
    emit(13);
    emit(22);
    let jp = emitLen;
    emitI32(0);
    pushLoop(0 - 1);
    blockOrStmt();
    let inc = emitLen;
    constLetter(2, 105);
    constInt(1, 1);
    emit(6);
    constLetter(3, 105);
    emit(21);
    emitI32(start);
    patchI32(jp, emitLen);
    popLoop(emitLen, inc);
    return 0;
  }
  if (kc == 9 || kc == 10) {
    let isCirc = 0;
    if (kc == 9) { isCirc = 1; }
    advance();
    let hid = hidden;
    hidden = hidden + 1;
    curHid = hid;
    constInt(1, 0);
    constHidden(3, 2, hid);
    let start = emitLen;
    constHidden(2, 2, hid);
    if (isCirc == 1) { constInt(1, 6); } else { constInt(1, 2); }
    emit(13);
    emit(22);
    let jp = emitLen;
    emitI32(0);
    let si = 0;
    if (isCirc == 1) { circuit { emitSeqEntry(n, si); si = si + 1; } }
    else { flip { emitSeqEntry(n, si); si = si + 1; } }
    pushLoop(0 - 1);
    block();
    let inc = emitLen;
    constHidden(2, 2, hid);
    constInt(1, 1);
    emit(6);
    constHidden(3, 2, hid);
    emit(21);
    emitI32(start);
    patchI32(jp, emitLen);
    popLoop(emitLen, inc);
    return 0;
  }
  if (kc == 11) { advance(); semi(); emit(26); return 0; }
  if (kc == 12) { advance(); semi(); emit(27); return 0; }
  if (kc == 13 || kc == 14) {
    advance();
    emit(26);
    block();
    emit(27);
    return 0;
  }
  if (kc == 15) {
    advance();
    semi();
    if (loopDepth == 0) { err(2); return 0; }
    emit(21);
    recordBreak(emitLen);
    emitI32(0);
    return 0;
  }
  if (kc == 16) {
    advance();
    semi();
    if (loopDepth == 0) { err(2); return 0; }
    let ct = rd(12032 + (loopDepth - 1) * 4 + 2);
    if (ct >= 0) { emit(21); emitI32(ct); }
    else { emit(21); recordCont(emitLen); emitI32(0); }
    return 0;
  }
  if (kc == 17) { err(2); advance(); return 0; }
  if (tok == 3) {
    let s = tokStart;
    let l = tokLen;
    let h = tokHash;
    advance();
    if (l == 3 && h == 101375 && (tok != 4 || tokVal != 40)) {
      parseExpr(0);
      semi();
      emitCallName(s, l, h, 1);
      emit(5);
      return 0;
    }
    if (l == 6 && h == 3484261550 && (tok == 4 && tokVal == 59)) {
      advance();
      emitCallName(s, l, h, 0);
      emit(5);
      return 0;
    }
    if ((tok == 4 && tokVal == 61)) {
      advance();
      parseExpr(0);
      semi();
      constName(3, s, l);
      return 0;
    }
    emitName(s, l, h);
    parseRest(0);
    semi();
    emit(4);
    return 0;
  }
  parseExpr(0);
  semi();
  emit(4);
  return 0;
}

fn mainPass() {
  pos = 0;
  advance();
  emitBase = 24576;
  emitCap = 2560;
  emitLen = 0;
  while (halted == 0 && tok != 0) { statement(1); }
  emit(0);
  mainLen = emitLen;
  return 0;
}
fn compileFns() {
  emitBase = 34816;
  emitCap = 2560;
  emitLen = 0;
  let fi = 0;
  while (fi < fnCount && halted == 0) {
    wr(ftab(fi) + 2, emitLen);
    let bp = rd(ftab(fi) + 31);
    if (bp < 0) {
      pos = 0 - bp;
      advance();
      advance();
      parseExpr(0);
      semi();
      emit(25);
    } else {
      pos = bp;
      advance();
      block();
    }
    constNull(1);
    emit(25);
    wr(ftab(fi) + 3, emitLen - rd(ftab(fi) + 2));
    fi = fi + 1;
  }
  fnCodeLen = emitLen;
  return 0;
}

fn printByte(b) {
  print b;
  sumW = sumW + b * (outPos + 1) * 31;
  sum9 = sum9 + b;
  outPos = outPos + 1;
  return b;
}
fn printU16(v) { printByte(v % 256); printByte((v - v % 256) / 256); return 0; }
fn printU32(v) {
  let i = 0;
  while (i < 4) { printByte(v % 256); v = (v - v % 256) / 256; i = i + 1; }
  return 0;
}
fn serialize() {
  let fi = 0;
  while (fi < fnCount) {
    scrLen = 0;
    scrQuoted(rd(ftab(fi)), rd(ftab(fi) + 1));
    wr(ftab(fi) + 29, addConst());
    scrLen = 0;
    scrByte(91);
    let pc = rd(ftab(fi) + 4);
    let pi = 0;
    while (pi < pc) {
      if (pi > 0) { scrByte(44); }
      scrQuoted(rd(ftab(fi) + 5 + pi * 2), rd(ftab(fi) + 6 + pi * 2));
      pi = pi + 1;
    }
    scrByte(93);
    wr(ftab(fi) + 30, addConst());
    fi = fi + 1;
  }
  if (halted == 1) { return 0; }
  let constSection = 0;
  let i = 0;
  while (i < constCount) { constSection = constSection + 2 + rd(9984 + i * 2 + 1); i = i + 1; }
  let mainOffset = 5 + 2 + constSection + 2 + fnCount * 12 + 8;
  printByte(77);
  printByte(65);
  printByte(65);
  printByte(84);
  printByte(1);
  printU16(constCount);
  i = 0;
  while (i < constCount) {
    let off = rd(9984 + i * 2);
    let len = rd(9984 + i * 2 + 1);
    printU16(len);
    let j = 0;
    while (j < len) { printByte(rodin.ram(45056 + (off + j) * 4)); j = j + 1; }
    i = i + 1;
  }
  printU16(fnCount);
  let fnOff = mainOffset + mainLen;
  fi = 0;
  while (fi < fnCount) {
    printU16(rd(ftab(fi) + 29));
    printU16(rd(ftab(fi) + 30));
    printU32(fnOff);
    printU32(rd(ftab(fi) + 3));
    fnOff = fnOff + rd(ftab(fi) + 3);
    fi = fi + 1;
  }
  printU32(mainOffset);
  printU32(mainLen);
  i = 0;
  while (i < mainLen) { printByte(rodin.ram(24576 + i * 4)); i = i + 1; }
  i = 0;
  while (i < fnCodeLen) { printByte(rodin.ram(34816 + i * 4)); i = i + 1; }
  printByte(sumW % 256); // weighted checksum byte
  let k = sum9 % 9;
  if (k == 0) { k = keeper; }
  print k;
  return 0;
}

prescanFns();
if (halted == 0) { mainPass(); }
if (halted == 0) { compileFns(); }
if (halted == 0) { serialize(); }
if (halted == 1) { print 0 - 1; print errCode; }
`;

  var SELF_LIMITS = {
    maxSourceBytes: 2048, maxMainCodeBytes: 2560, maxFnCodeBytes: 2560,
    maxConstants: 256, maxConstantBytes: 1536, maxFunctions: 32,
    maxParams: 12, ramBase: 16384, ramCells: 12176,
    stepBudgetBase: 100000, stepBudgetPerByte: 900
  };
  var ERROR_TEXT = {
    1: 'bad character', 2: 'syntax error',     3: 'unsupported construct (reserved word)',
    4: 'self-hosted compiler limit exceeded', 5: 'unterminated string or block'
  };

  function loadRunMaat(opts) {
    if (opts && opts.runMaat) return opts.runMaat;
    if (typeof module === 'object' && typeof require !== 'undefined') {
      try { return require('./lang.js').runMaat; } catch (e) { /* fall through */ }
    }
    if (typeof globalThis !== 'undefined' && globalThis.runMaat) return globalThis.runMaat;
    throw new Error('MAAT self-hosted compiler needs lang.js runMaat (pass opts.runMaat)');
  }
  function loadBinary(opts) {
    if (opts && opts.binary) return opts.binary;
    if (typeof module === 'object' && typeof require !== 'undefined') {
      try { return require('./maat-binary.js'); } catch (e) { /* fall through */ }
    }
    if (typeof globalThis !== 'undefined' && globalThis.MaatBinary) return globalThis.MaatBinary;
    throw new Error('MAAT self-hosted compiler needs maat-binary.js (pass opts.binary)');
  }

  /* Compile program (MAAT source string) with the compiler written in MAAT.
     Returns { bytes, byteCount, hex, keeper, checksum }. */
  function maatCompileSelf(program, opts) {
    opts = opts || {};
    var src = String(program == null ? '' : program);
    var encoded = typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(src)
      : Buffer.from(src, 'utf8');
    if (encoded.length > SELF_LIMITS.maxSourceBytes) {
      throw new Error('MAAT self-hosted compiler: source ' + encoded.length +
        ' bytes over limit ' + SELF_LIMITS.maxSourceBytes);
    }
    var driver = 'let srcLen = ' + encoded.length + ';\n';
    for (var i = 0; i < encoded.length; i++) {
      driver += 'rodin.ram(' + (SELF_LIMITS.ramBase + i * 4) + ', ' + encoded[i] + ');\n';
    }
    var budget = SELF_LIMITS.stepBudgetBase +
      SELF_LIMITS.stepBudgetPerByte * encoded.length;
    var out = loadRunMaat(opts)(driver + MAAT_SOURCE_COMPILER, { maxSteps: budget });
    if (!out.length || out[0] === -1) {
      var code = out.length > 1 ? out[1] : 2;
      throw new Error('MAAT self-hosted compiler: ' + (ERROR_TEXT[code] || 'error ' + code));
    }
    for (var j = 0; j < out.length; j++) {
      if (!Number.isInteger(out[j]) || out[j] < 0 || out[j] > 255) {
        throw new Error('MAAT self-hosted compiler: bad output byte ' + out[j]);
      }
    }
    var bytes = Uint8Array.from(out);
    return {
      bytes: bytes,
      byteCount: bytes.length,
      hex: Array.from(bytes).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(' '),
      checksum: bytes[bytes.length - 2],
      keeper: bytes[bytes.length - 1]
    };
  }

  /* Compile with MAAT, execute on the maat-binary VM.
     opts: { runMaat, binary, host(name,args), core }.
     Returns { output, bytes, byteCount, hex, keeper, checksum, steps }. */
  function maatRunSelf(program, opts) {
    opts = opts || {};
    var compiled = maatCompileSelf(program, opts);
    var runOpts = {};
    if (opts.host) runOpts.host = opts.host;
    if (opts.core) runOpts.core = opts.core;
    var r = loadBinary(opts).run(compiled.bytes, runOpts);
    return {
      output: r.output, steps: r.steps,
      bytes: compiled.bytes, byteCount: compiled.byteCount, hex: compiled.hex,
      checksum: compiled.checksum, keeper: compiled.keeper
    };
  }

  function compilerStats() {
    var lines = MAAT_SOURCE_COMPILER.split('\n').filter(function (l) { return l.trim().length > 0; });
    return { maatLines: lines.length, maatChars: MAAT_SOURCE_COMPILER.length };
  }

  function maatSelfHostedReport() {
    var s = compilerStats();
    return 'MAAT self-hosted compiler: lexer, parser, code generator, constant pool, ' +
      'serializer and keeper checksum are MAAT code (' + s.maatLines + ' lines, ' +
      s.maatChars + ' chars) running on the MAAT interpreter, emitting maat-binary ' +
      'bytecode; byte-for-byte identical to the JS compiler on the supported subset. ' +
      'Host JS only UTF-8 encodes the input, preloads Rodin RAM, runs the interpreter, ' +
      'collects printed bytes and runs the VM. Glyph form kept: glyph encoding of the ' +
      'example and of the full compiler source (glyph blocks) round-trips exactly, ' +
      'never simplified away. Nested fn, glyph statements, multi-dot host ' +
      'calls and non-canonical number forms compile byte-identical too. ' +
      'Limits: source <= ' + SELF_LIMITS.maxSourceBytes + ' bytes (compiler ' +
      'step budget scales with source size), <= ' + SELF_LIMITS.maxFunctions +
      ' functions counting nested, <= ' + SELF_LIMITS.maxParams +
      ' params each, reserved words cannot be identifiers.';
  }

  /* Builtins for coordinator to merge into lang.js MAAT_CODE_BUILTINS:
       var selfBuiltins = MaatSelf.makeMaatSelfBuiltins({ runMaat: runMaat, binary: binaryLib(), host: hostCall });
       Object.assign(MAAT_CODE_BUILTINS, selfBuiltins);
     Signatures (all return strings for print, except compilerSource):
       maat.compileSelf(program)  -> "NN bytes, keeper K, hex ..."
       maat.runSelf(program)      -> "out, out [MAAT compiled by MAAT, binary VM, keeper K]"
       maat.selfHosted()          -> report string
       maat.compilerSource()      -> MAAT compiler source (glyph-encodable) */
  function makeMaatSelfBuiltins(deps) {
    deps = deps || {};
    return {
      'maat.compileSelf': function (program) {
        var c = maatCompileSelf(String(program), deps);
        var hex = c.hex.length > 59 ? c.hex.slice(0, 59) + '...' : c.hex;
        return c.byteCount + ' bytes, keeper ' + c.keeper + ', hex ' + hex;
      },
      'maat.runSelf': function (program) {
        var r = maatRunSelf(String(program), deps);
        return r.output.join(', ') + ' [MAAT compiled by MAAT, binary VM, ' +
          r.steps + ' steps, keeper ' + r.keeper + ']';
      },
      'maat.selfHosted': function () { return maatSelfHostedReport(); },
      'maat.compilerSource': function () { return MAAT_SOURCE_COMPILER; }
    };
  }

  return {
    MAAT_SOURCE_COMPILER: MAAT_SOURCE_COMPILER,
    SELF_LIMITS: SELF_LIMITS,
    maatCompileSelf: maatCompileSelf,
    maatRunSelf: maatRunSelf,
    maatSelfHostedReport: maatSelfHostedReport,
    compilerStats: compilerStats,
    makeMaatSelfBuiltins: makeMaatSelfBuiltins
  };
});
