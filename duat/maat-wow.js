/* MAAT Wow! Signal test-signal lab module.
   One code: MAAT. Keeper 9. No claim without source + verdict.

   Honest labels: the 1977 Wow! event was recorded as chart-recorder /
   printout data (the 6EQUJ5 intensity sequence), not as an audio
   recording. Every sound produced here is a synthesized recreation /
   sonification for detection testing. It is NOT the original signal.

   UMD: Node module.exports / browser global MaatWow. No eval. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatWow = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FACTS = {
    date: '1977-08-15',
    telescope: 'Big Ear radio telescope, Ohio State University',
    analyst: 'Jerry R. Ehman',
    durationSec: 72,
    freqMHz: 1420.4556, /* reported channel, near 1420.406 MHz hydrogen line */
    hydrogenLineMHz: 1420.406,
    sequence: '6EQUJ5',
    peakSigma: 30,
    repeated: false
  };

  /* 6EQUJ5: printout code, 0-9 then A=10..Z=35, units of background sigma. */
  function decodeSequence(seq) {
    return String(seq).split('').map(function (c) {
      if (c >= '0' && c <= '9') return c.charCodeAt(0) - 48;
      if (c >= 'A' && c <= 'Z') return c.charCodeAt(0) - 55; /* A=10 */
      throw new Error('MAAT wow: bad sequence character ' + c);
    });
  }

  /* Deterministic seeded RNG (mulberry32) so tests and page agree. */
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Beam-transit envelope: a fixed source drifts through a fixed beam,
     so intensity rises then falls. Gaussian, peak at mid-transit. */
  function beamEnvelope(tSec, durationSec) {
    var d = durationSec || FACTS.durationSec;
    var x = (tSec - d / 2) / (d / 4);
    return Math.exp(-0.5 * x * x);
  }

  function rms(xs) {
    var s = 0; for (var i = 0; i < xs.length; i++) s += xs[i] * xs[i];
    return Math.sqrt(s / Math.max(1, xs.length));
  }
  function mean(xs) {
    var s = 0; for (var i = 0; i < xs.length; i++) s += xs[i];
    return s / Math.max(1, xs.length);
  }
  function std(xs) {
    var m = mean(xs), s = 0;
    for (var i = 0; i < xs.length; i++) s += (xs[i] - m) * (xs[i] - m);
    return Math.sqrt(s / Math.max(1, xs.length));
  }
  /* SNR in dB from signal and noise sample arrays (power ratio). */
  function snrDb(signal, noise) {
    var ps = rms(signal), pn = rms(noise);
    if (pn === 0) return Infinity;
    if (ps === 0) return -Infinity;
    return 20 * Math.log10(ps / pn);
  }
  function snrDbFromPowers(pSignal, pNoise) {
    if (pNoise <= 0) return Infinity;
    if (pSignal <= 0) return -Infinity;
    return 10 * Math.log10(pSignal / pNoise);
  }

  /* 1/f^beta noise by spectral shaping (radix-2 FFT, power-of-two length).
     beta 0=white, 1=pink, 2=brown, >2 black-noise region of the lab. */
  function fft(re, im, invert) {
    var n = re.length, j = 0, i, bit, len, ang, wr, wi, ur, ui, vr, vi, tr, ti;
    for (i = 1; i < n; i++) {
      bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { tr = re[i]; re[i] = re[j]; re[j] = tr; ti = im[i]; im[i] = im[j]; im[j] = ti; }
    }
    for (len = 2; len <= n; len <<= 1) {
      ang = (invert ? 2 : -2) * Math.PI / len;
      wr = Math.cos(ang); wi = Math.sin(ang);
      for (i = 0; i < n; i += len) {
        ur = 1; ui = 0;
        for (j = 0; j < len / 2; j++) {
          vr = re[i + j + len / 2] * ur - im[i + j + len / 2] * ui;
          vi = re[i + j + len / 2] * ui + im[i + j + len / 2] * ur;
          re[i + j + len / 2] = re[i + j] - vr; im[i + j + len / 2] = im[i + j] - vi;
          re[i + j] += vr; im[i + j] += vi;
          tr = ur * wr - ui * wi; ui = ur * wi + ui * wr; ur = tr;
        }
      }
    }
    if (invert) for (i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
  function coloredNoise(n, beta, seed) {
    var size = 1; while (size < n) size <<= 1;
    var rand = rng(seed == null ? 19770815 : seed);
    var re = new Float64Array(size), im = new Float64Array(size), k;
    for (k = 1; k < size / 2; k++) {
      var amp = Math.pow(k, -beta / 2), ph = rand() * 2 * Math.PI;
      re[k] = amp * Math.cos(ph); im[k] = amp * Math.sin(ph);
      re[size - k] = re[k]; im[size - k] = -im[k];
    }
    fft(re, im, true);
    var out = Array.prototype.slice.call(re, 0, n);
    var r = rms(out) || 1;
    return out.map(function (v) { return v / r; }); /* unit RMS */
  }

  /* Synthesize a Wow-like narrowband burst in colored noise.
     opts: seconds (display duration, default 12 compressed; use 72 for
     real-time profile), sampleRate, beta, snrDbTarget, toneHz (audio
     sonification mapping, NOT 1420 MHz), seed.
     Returns {mix, signal, noise, envelope, snrDbMeasured, peakSigma}. */
  function synthesize(opts) {
    opts = opts || {};
    var seconds = opts.seconds || 12;
    var sr = opts.sampleRate || 8000;
    var beta = opts.beta == null ? 2.5 : opts.beta;
    var target = opts.snrDbTarget == null ? 12 : opts.snrDbTarget;
    var tone = opts.toneHz || 880;
    var n = Math.floor(seconds * sr);
    var noise = coloredNoise(n, beta, opts.seed);
    var signal = new Array(n), envelope = new Array(n), i, t;
    for (i = 0; i < n; i++) {
      t = i / sr;
      envelope[i] = beamEnvelope(t, seconds);
      signal[i] = envelope[i] * Math.sin(2 * Math.PI * tone * t);
    }
    /* scale signal so measured SNR hits target against this noise */
    var want = Math.pow(10, target / 20) * rms(noise);
    var have = rms(signal) || 1, gain = want / have;
    var mix = new Array(n);
    for (i = 0; i < n; i++) { signal[i] *= gain; mix[i] = signal[i] + noise[i]; }
    /* detection statistic: envelope-weighted matched level vs noise std,
       in the spirit of the printout sigma units. Simulation only. */
    var num = 0, den = 0;
    for (i = 0; i < n; i++) { num += envelope[i] * mix[i] * Math.sin(2 * Math.PI * tone * (i / sr)); den += envelope[i] * envelope[i]; }
    var level = den ? num / den : 0;
    var peakSigma = Math.abs(level) / (std(noise) || 1) * Math.sqrt(Math.max(1, den / n * 12));
    return {
      mix: mix, signal: signal, noise: noise, envelope: envelope,
      seconds: seconds, sampleRate: sr, beta: beta, toneHz: tone,
      snrDbMeasured: snrDb(signal, noise),
      peakSigma: peakSigma,
      label: 'simulation/recreation - not the original 1977 recording (none exists; original was printout data)'
    };
  }

  /* Detection threshold test: does the burst clear a sigma threshold? */
  function detectionTest(result, thresholdSigma) {
    var th = thresholdSigma == null ? 6 : thresholdSigma;
    return {
      detected: result.peakSigma >= th,
      peakSigma: result.peakSigma,
      thresholdSigma: th,
      snrDbMeasured: result.snrDbMeasured,
      verdict: result.peakSigma >= th ? 'documented' : 'unproven',
      note: 'detection in this simulation only; says nothing about the 1977 origin'
    };
  }

  /* MAAT verdict records. Asserting above the verdict is refused. */
  var RANK = { unfalsifiable: 0, contradicted: 0, unproven: 1, probable: 2, documented: 3, proven: 4 };
  var CLAIMS = [
    { text: 'A strong narrowband signal near the hydrogen line was recorded at Big Ear on 1977-08-15 for 72 seconds (6EQUJ5)',
      verdict: 'documented', source: 'Big Ear printout, Ehman annotation', test: 'printout sequence 6EQUJ5, peak about 30 sigma' },
    { text: 'The Wow! signal has an artificial origin',
      verdict: 'unproven', source: 'no repeat detection in follow-up searches', test: 'repeat detection at same sky position/frequency - not obtained' },
    { text: 'The Wow! signal is an alien message',
      verdict: 'unfalsifiable', source: 'no decoded content, no repeat', test: 'none available until a repeat is recorded' },
    { text: 'A comet hydrogen cloud explains the signal',
      verdict: 'unproven', source: 'proposed 2016-2017, disputed by other astronomers', test: 'comet position/beam geometry checks - contested' },
    { text: 'Terrestrial interference explains the signal',
      verdict: 'unproven', source: 'no identified transmitter matched', test: 'identify a source at that frequency/time - not obtained' },
    { text: 'Recreation audio files are the original 1977 recording',
      verdict: 'contradicted', source: 'original record is chart/printout data, not audio', test: 'inspect the 1977 record type' }
  ];
  function checkClaim(claim) {
    if (!claim || !claim.text) return { ok: false, error: 'MAAT verdict: empty claim - refused, keeper 9' };
    if (!claim.source || !claim.verdict)
      return { ok: false, error: 'MAAT verdict: claim "' + claim.text + '" has no source+verdict - refused, keeper 9' };
    if (!(claim.verdict in RANK))
      return { ok: false, error: 'MAAT verdict: unknown verdict "' + claim.verdict + '" - refused, keeper 9' };
    if (claim.verdict === 'proven' && !claim.test)
      return { ok: false, error: 'MAAT verdict: proven without a test - refused, keeper 9' };
    var assert = claim.assert || claim.verdict;
    if ((RANK[assert] || 0) > RANK[claim.verdict])
      return { ok: false, error: 'MAAT verdict: asserting "' + assert + '" above evidence "' +
        claim.verdict + '" for "' + claim.text + '" - refused, keeper 9' };
    return { ok: true, verdict: claim.verdict, keeper: 9 };
  }
  /* The enforcement demo: alien-message claim asserted proven. */
  function refusalDemo() {
    return checkClaim({ text: 'The Wow! signal is an alien message', verdict: 'unfalsifiable',
      source: 'no decoded content, no repeat', assert: 'proven' });
  }

  return {
    FACTS: FACTS, CLAIMS: CLAIMS, RANK: RANK,
    decodeSequence: decodeSequence, beamEnvelope: beamEnvelope,
    coloredNoise: coloredNoise, synthesize: synthesize,
    snrDb: snrDb, snrDbFromPowers: snrDbFromPowers,
    detectionTest: detectionTest, checkClaim: checkClaim, refusalDemo: refusalDemo,
    rms: rms, std: std, keeper: 9
  };
});
