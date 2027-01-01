/* MAAT glyph binary packing (.maatbin) — weakness A fix: glyph storage.
   Original code. UMD: Node module.exports / browser global MaatGlyphBin.

   Problem: a MAAT glyph (U+133FA..U+13402, 9 states, digits 0..8) costs
   4 bytes in UTF-8 text. Its information capacity is log2(9) = 3.1699
   bits. This module packs the nonary digit stream itself into bytes at
   ~3.17 bits/glyph instead of 32 bits/glyph, and unpacks it back to the
   exact glyph text for display. Glyph display is preserved: decode
   returns the same glyphs, byte for byte as text.

   Method (exact, no compression claim): chunked base conversion. A chunk
   of C nonary digits is one base-9 number, stored big-endian in
   ceil(C*log2(9)/8) bytes. With C=512 that is 203 bytes = 3.1719
   bits/glyph (0.06% over the 3.1699 floor). The final partial chunk of
   r digits uses ceil(r*log2(9)/8) bytes; the digit count in the header
   makes leading zero glyphs round-trip exactly. Values >= 9^r in a chunk
   are corruption and are refused, never repaired.

   .maatbin container (all integers little-endian):
     0  magic "MBIN"            4 bytes
     4  version                 u8  (=1)
     5  flags                   u8  (bit0: payload came from maatPack glyphs)
     6  header length           u16 (=20)
     8  digit count             u32
    12  payload length          u32
    16  checksum                u32  FNV-1a over flags..payload-length
                                         fields + payload bytes
    20  payload                 packed digits
     end keeper byte            u8  (=9)
   Corruption (bad magic/version/lengths/checksum/keeper/overflow/
   trailing bytes) -> refused with a MAAT verdict error.

   Honest limits: this is packing, not compression. Random digits pack to
   ~3.17 bits/glyph and no further; gzip of the UTF-8 glyph text can beat
   .maatbin on repetitive glyph streams because gzip exploits repetition
   this format deliberately does not. benchmark() reports both, measured.
   For source code, maatPack (lang.js) already compresses + glyph-encodes;
   sourceToMaatbin() chains pack -> glyphbin so both wins stack. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatGlyphBin = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var GLYPHS = ['\u{133FA}', '\u{133FB}', '\u{133FC}', '\u{133FD}', '\u{133FE}',
    '\u{133FF}', '\u{13400}', '\u{13401}', '\u{13402}'];
  var BITS_PER_GLYPH = Math.log2(9); // 3.169925...
  var CHUNK_DIGITS = 512;
  var HEADER_LEN = 20;
  var VERSION = 1;
  var FLAG_FROM_PACK = 1;

  function fail(msg) { throw new Error('MAAT verdict: ' + msg + ' - refused, keeper 9'); }

  // ---- digits <-> glyph text ----
  function glyphsToDigits(text) {
    var digits = [];
    for (var ch of String(text)) {
      var i = GLYPHS.indexOf(ch);
      if (i >= 0) digits.push(i);
    }
    return digits;
  }
  function digitsToGlyphs(digits, opts) {
    opts = opts || {};
    var glyphs = validateDigits(digits).map(function (d) { return GLYPHS[d]; });
    if (!opts.group) return glyphs.join('');
    // Display form matching lang.js: groups of 3, 12 groups per line.
    var groups = [];
    for (var i = 0; i < glyphs.length; i += 3) groups.push(glyphs.slice(i, i + 3).join(''));
    var lines = [];
    for (var j = 0; j < groups.length; j += 12) lines.push(groups.slice(j, j + 12).join(' '));
    return lines.join('\n');
  }
  function validateDigits(digits) {
    if (!digits || typeof digits.length !== 'number') fail('digits must be an array of 0..8');
    var out = new Array(digits.length);
    for (var i = 0; i < digits.length; i++) {
      var d = digits[i];
      if (!Number.isInteger(d) || d < 0 || d > 8) fail('digit ' + d + ' at ' + i + ' is not nonary 0..8');
      out[i] = d;
    }
    return out;
  }

  // ---- core packing: digits <-> payload bytes ----
  function chunkBytes(r) { return r === 0 ? 0 : Math.ceil(r * BITS_PER_GLYPH / 8); }
  function payloadBytesFor(digitCount) {
    var full = Math.floor(digitCount / CHUNK_DIGITS), rem = digitCount % CHUNK_DIGITS;
    return full * chunkBytes(CHUNK_DIGITS) + chunkBytes(rem);
  }
  // 10-digit groups: 9^10 = 3486784401 < 2^32, so a group fits a Number and
  // BigInt work drops 10x (measured: unpack was the slowest glyphbin path).
  var GROUP = 10;
  var POW9 = [1, 9, 81, 729, 6561, 59049, 531441, 4782969, 43046721, 387420489, 3486784401];
  function packDigits(digitsIn) {
    var digits = validateDigits(digitsIn);
    var out = new Uint8Array(payloadBytesFor(digits.length));
    var pos = 0;
    for (var off = 0; off < digits.length; off += CHUNK_DIGITS) {
      var r = Math.min(CHUNK_DIGITS, digits.length - off);
      var v = 0n, k = 0;
      while (k < r) {
        var g = Math.min(GROUP, r - k), gv = 0;
        for (var j = 0; j < g; j++) gv = gv * 9 + digits[off + k + j];
        v = v * BigInt(POW9[g]) + BigInt(gv);
        k += g;
      }
      var width = chunkBytes(r);
      for (var b = width - 1; b >= 0; b--) { out[pos + b] = Number(v & 255n); v >>= 8n; }
      pos += width;
    }
    return out;
  }
  function unpackDigits(payload, digitCount) {
    if (!Number.isInteger(digitCount) || digitCount < 0) fail('bad digit count ' + digitCount);
    var bytes = payload instanceof Uint8Array ? payload : new Uint8Array(payload || []);
    if (bytes.length !== payloadBytesFor(digitCount))
      fail('payload length ' + bytes.length + ' does not match ' + digitCount + ' glyphs');
    var digits = new Array(digitCount);
    var pos = 0, di = 0;
    while (di < digitCount) {
      var r = Math.min(CHUNK_DIGITS, digitCount - di);
      var width = chunkBytes(r);
      var v = 0n;
      for (var b = 0; b < width; b++) v = (v << 8n) | BigInt(bytes[pos + b]);
      pos += width;
      var limit = 9n ** BigInt(r);
      if (v >= limit) fail('packed chunk value overflow for ' + r + ' glyphs');
      var k = r;
      while (k > 0) {
        var g = Math.min(GROUP, k);
        var gv = Number(v % BigInt(POW9[g]));
        v /= BigInt(POW9[g]);
        for (var j = g - 1; j >= 0; j--) { digits[di + k - g + j] = gv % 9; gv = Math.floor(gv / 9); }
        k -= g;
      }
      di += r;
    }
    return digits;
  }

  // ---- .maatbin container ----
  function fnv1a(bytes, start, end) {
    var h = 2166136261;
    for (var i = start; i < end; i++) { h ^= bytes[i]; h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function encodeDigits(digitsIn, opts) {
    opts = opts || {};
    var digits = validateDigits(digitsIn);
    if (digits.length > 0xFFFFFFFF) fail('too many glyphs for .maatbin v1');
    var payload = packDigits(digits);
    var out = new Uint8Array(HEADER_LEN + payload.length + 1);
    var dv = new DataView(out.buffer);
    out[0] = 0x4D; out[1] = 0x42; out[2] = 0x49; out[3] = 0x4E; // MBIN
    out[4] = VERSION;
    out[5] = opts.fromPack ? FLAG_FROM_PACK : 0;
    dv.setUint16(6, HEADER_LEN, true);
    dv.setUint32(8, digits.length, true);
    dv.setUint32(12, payload.length, true);
    out.set(payload, HEADER_LEN);
    // Checksum covers flags..payload-length (bytes 5..15) + payload.
    var h = fnv1a(out, 5, 16);
    for (var i = 0; i < payload.length; i++) { h ^= payload[i]; h = Math.imul(h, 16777619); }
    dv.setUint32(16, h >>> 0, true);
    out[out.length - 1] = 9; // keeper
    return out;
  }
  function encodeGlyphText(text, opts) { return encodeDigits(glyphsToDigits(text), opts); }

  function decodeMaatbin(bytesIn) {
    var bytes = bytesIn instanceof Uint8Array ? bytesIn : new Uint8Array(bytesIn || []);
    if (bytes.length < HEADER_LEN + 1) fail('.maatbin too short (' + bytes.length + ' bytes)');
    if (bytes[0] !== 0x4D || bytes[1] !== 0x42 || bytes[2] !== 0x49 || bytes[3] !== 0x4E)
      fail('.maatbin magic mismatch (not MBIN)');
    if (bytes[4] !== VERSION) fail('.maatbin version ' + bytes[4] + ' unsupported');
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (dv.getUint16(6, true) !== HEADER_LEN) fail('.maatbin header length mismatch');
    var digitCount = dv.getUint32(8, true);
    var payloadLen = dv.getUint32(12, true);
    if (payloadLen !== payloadBytesFor(digitCount))
      fail('.maatbin payload length ' + payloadLen + ' inconsistent with ' + digitCount + ' glyphs');
    if (bytes.length !== HEADER_LEN + payloadLen + 1)
      fail('.maatbin truncated or trailing bytes (' + bytes.length + ' bytes)');
    if (bytes[bytes.length - 1] !== 9) fail('.maatbin keeper byte is not 9');
    var h = fnv1a(bytes, 5, 16);
    for (var i = 0; i < payloadLen; i++) { h ^= bytes[HEADER_LEN + i]; h = Math.imul(h, 16777619); }
    if ((h >>> 0) !== dv.getUint32(16, true)) fail('.maatbin checksum mismatch - corrupted');
    var digits = unpackDigits(bytes.subarray(HEADER_LEN, HEADER_LEN + payloadLen), digitCount);
    return {
      version: VERSION,
      fromPack: !!(bytes[5] & FLAG_FROM_PACK),
      digitCount: digitCount,
      payloadBytes: payloadLen,
      totalBytes: bytes.length,
      checksum: dv.getUint32(16, true),
      keeper: 9,
      digits: digits,
      glyphText: digitsToGlyphs(digits)
    };
  }
  function decodeToGlyphText(bytes, opts) {
    var d = decodeMaatbin(bytes);
    return opts && opts.group ? digitsToGlyphs(d.digits, opts) : d.glyphText;
  }
  function decodeToDigits(bytes) { return decodeMaatbin(bytes).digits; }

  // Export/import: pure bytes + filename; Node file helpers guarded.
  function exportMaatbin(input, opts) {
    opts = opts || {};
    var bytes = typeof input === 'string' ? encodeGlyphText(input, opts) : encodeDigits(input, opts);
    return { filename: opts.filename || 'program.maatbin', bytes: bytes,
      byteLength: bytes.length, mime: 'application/octet-stream' };
  }
  function importMaatbin(bytes) { return decodeMaatbin(bytes); }
  function writeMaatbinFile(path, input, opts) {
    if (typeof require === 'undefined') fail('writeMaatbinFile needs Node fs');
    var exp = exportMaatbin(input, opts);
    require('fs').writeFileSync(path, Buffer.from(exp.bytes));
    return { path: path, byteLength: exp.byteLength };
  }
  function readMaatbinFile(path) {
    if (typeof require === 'undefined') fail('readMaatbinFile needs Node fs');
    return decodeMaatbin(new Uint8Array(require('fs').readFileSync(path)));
  }

  // ---- source chaining via lang.js (lazy; no circular load) ----
  function langLib() {
    if (typeof module === 'object' && module.exports && typeof require !== 'undefined') {
      try { return require('./lang.js'); } catch (e) { /* fall through */ }
    }
    if (typeof MaatCode !== 'undefined') return { maatPack: MaatCode.pack, maatUnpack: MaatCode.unpack };
    fail('source chaining needs duat/lang.js (MaatCode) loaded');
  }
  function sourceToMaatbin(src) {
    var glyphText = langLib().maatPack(String(src));
    var bytes = encodeGlyphText(glyphText, { fromPack: true });
    return { filename: 'program.maatbin', bytes: bytes, byteLength: bytes.length,
      glyphCount: glyphsToDigits(glyphText).length, glyphText: glyphText };
  }
  function maatbinToSource(bytes) {
    var d = decodeMaatbin(bytes);
    return langLib().maatUnpack(d.glyphText);
  }

  // ---- benchmark vs UTF-8 glyph bytes + gzip (zlib in Node) ----
  function gzipLen(bytes) {
    try {
      if (typeof require !== 'undefined') return require('zlib').gzipSync(Buffer.from(bytes)).length;
    } catch (e) { /* browser: no sync gzip */ }
    return null;
  }
  function benchmarkOne(name, digits) {
    var glyphText = digitsToGlyphs(digits);
    var utf8 = new TextEncoder().encode(glyphText);
    var bin = encodeDigits(digits);
    var payload = bin.length - HEADER_LEN - 1;
    var n = digits.length;
    return {
      name: name,
      glyphs: n,
      utf8GlyphBytes: utf8.length,
      maatbinBytes: bin.length,
      payloadBytes: payload,
      bitsPerGlyphPayload: n ? Math.round(payload * 8 / n * 10000) / 10000 : 0,
      bitsPerGlyphTotal: n ? Math.round(bin.length * 8 / n * 10000) / 10000 : 0,
      floorBitsPerGlyph: Math.round(BITS_PER_GLYPH * 10000) / 10000,
      ratioVsUtf8: utf8.length ? Math.round(bin.length / utf8.length * 10000) / 10000 : 0,
      gzipUtf8Bytes: gzipLen(utf8),
      gzipMaatbinBytes: gzipLen(bin)
    };
  }
  // samples: [{name, text|glyphText|digits|source}] or plain strings (glyph text).
  function benchmark(samples) {
    var rows = (samples || []).map(function (s, i) {
      if (typeof s === 'string') return benchmarkOne('sample-' + i, glyphsToDigits(s));
      if (s.digits) return benchmarkOne(s.name || 'sample-' + i, validateDigits(s.digits));
      if (s.source != null) return benchmarkOne(s.name || 'sample-' + i,
        glyphsToDigits(langLib().maatPack(String(s.source))));
      return benchmarkOne(s.name || 'sample-' + i, glyphsToDigits(s.text || s.glyphText || ''));
    });
    return { rows: rows, note: 'Packing, not compression: ~3.17 bits/glyph floor. ' +
      'gzip of UTF-8 glyph text can win on repetitive streams; gzipMaatbinBytes shows stacking both.' };
  }
  function benchmarkText(samples) {
    var b = benchmark(samples);
    var lines = ['MAAT .maatbin benchmark — packed nonary digits vs UTF-8 glyph text vs gzip'];
    b.rows.forEach(function (r) {
      lines.push(r.name + ': ' + r.glyphs + ' glyphs, UTF-8 ' + r.utf8GlyphBytes + 'B, ' +
        '.maatbin ' + r.maatbinBytes + 'B (payload ' + r.payloadBytes + 'B, ' +
        r.bitsPerGlyphPayload + ' bits/glyph, floor ' + r.floorBitsPerGlyph + '), ratio ' +
        r.ratioVsUtf8 + 'x UTF-8, gzip(UTF-8) ' + r.gzipUtf8Bytes + 'B, gzip(.maatbin) ' +
        r.gzipMaatbinBytes + 'B');
    });
    lines.push(b.note);
    return lines.join('\n');
  }

  function toBase64(bytes) {
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    var s = '';
    bytes.forEach(function (b) { s += String.fromCharCode(b); });
    return btoa(s);
  }
  function fromBase64(b64) {
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(String(b64), 'base64'));
    var s = atob(String(b64)), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  return {
    GLYPHS: GLYPHS, BITS_PER_GLYPH: BITS_PER_GLYPH, CHUNK_DIGITS: CHUNK_DIGITS,
    HEADER_LEN: HEADER_LEN, VERSION: VERSION,
    glyphsToDigits: glyphsToDigits, digitsToGlyphs: digitsToGlyphs,
    packDigits: packDigits, unpackDigits: unpackDigits, payloadBytesFor: payloadBytesFor,
    encodeDigits: encodeDigits, encodeGlyphText: encodeGlyphText,
    decodeMaatbin: decodeMaatbin, decodeToGlyphText: decodeToGlyphText,
    decodeToDigits: decodeToDigits,
    exportMaatbin: exportMaatbin, importMaatbin: importMaatbin,
    writeMaatbinFile: writeMaatbinFile, readMaatbinFile: readMaatbinFile,
    sourceToMaatbin: sourceToMaatbin, maatbinToSource: maatbinToSource,
    benchmark: benchmark, benchmarkText: benchmarkText,
    toBase64: toBase64, fromBase64: fromBase64
  };
});
