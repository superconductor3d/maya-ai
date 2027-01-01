/* GateOne - Gate One Test Bench for the MAAT system.
   Superconductor 3D LLC. One code: MAAT. Circuit 1-2-4-8-7-5, flip 3-6,
   keeper 9.
   PURPOSE: the first falsifiable bench. Real device instruments only:
   precision-clock drift/jitter, microphone spectrum, camera luminance,
   coil resonance calculation, a measurement log, and a Gate One criteria
   checklist with pass/fail thresholds.
   HONEST LABEL: browser measurements are real readings from this device's
   clock, microphone and camera. They are NOT proof of time travel, the
   Black Star, superconductivity, or any physical claim. Those stay
   "not demonstrated" until a controlled bench measurement passes the
   criteria below with controls and repeatability. Gate One first.
   Browser + Node compatible. UMD, same style as rodin-core.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GateOne = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CIRCUIT = [1, 2, 4, 8, 7, 5];
  var FLIP = [3, 6];
  var KEEPER = 9;
  var VERSION = '1.0.0';
  var HONEST = 'Real device instrument reading. Not proof of time travel or Black Star.';

  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function round(x, d) { var p = Math.pow(10, d == null ? 6 : d); return Math.round(x * p) / p; }
  function checksum9(str) { // keeper checksum, same convention as rodin-core
    var s = 0; for (var i = 0; i < str.length; i++) s += str.charCodeAt(i);
    var r = s % 9; return r === 0 ? 9 : r;
  }

  /* ---------------- basic statistics ---------------- */
  function stats(values) {
    var v = (values || []).filter(isNum);
    if (!v.length) return { n: 0, mean: null, std: null, min: null, max: null, median: null, sum: 0 };
    var sum = 0, min = v[0], max = v[0], i;
    for (i = 0; i < v.length; i++) { sum += v[i]; if (v[i] < min) min = v[i]; if (v[i] > max) max = v[i]; }
    var mean = sum / v.length, sq = 0;
    for (i = 0; i < v.length; i++) sq += (v[i] - mean) * (v[i] - mean);
    var sorted = v.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(sorted.length / 2);
    var median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    return {
      n: v.length, mean: mean,
      std: Math.sqrt(sq / v.length),               // population std
      sampleStd: v.length > 1 ? Math.sqrt(sq / (v.length - 1)) : 0,
      min: min, max: max, median: median, sum: sum,
      cvPercent: mean !== 0 ? Math.abs(Math.sqrt(sq / v.length) / mean) * 100 : null
    };
  }

  /* ---------------- precision clock ----------------
     Sample pairs {perf, wall}: perf = performance.now() ms (monotonic,
     high resolution), wall = Date.now() ms (wall clock, 1 ms grain, can
     be adjusted by the OS/NTP). Offset o = wall - perf. If both clocks
     ran at exactly the same rate, o would be constant. A linear fit
     o(t) = a + b*t gives relative drift b; driftPpm = b * 1e6.
     Jitter = residual of o around that fit (mean/std/max reported), plus
     raw offset stats and inter-sample interval stats for both clocks.
     Anomalies flagged, never silently hidden: non-finite samples dropped
     (counted), perf going backwards, wall jumps > jumpThresholdMs
     between consecutive samples (NTP step / manual change). */
  function clockStats(samples, opts) {
    opts = opts || {};
    var jumpMs = isNum(opts.jumpThresholdMs) ? opts.jumpThresholdMs : 50;
    var raw = Array.isArray(samples) ? samples : [];
    var pts = [], dropped = 0, i, s, perf, wall;
    for (i = 0; i < raw.length; i++) {
      s = raw[i] || {};
      perf = isNum(s.perf) ? s.perf : s.perfMs;
      wall = isNum(s.wall) ? s.wall : s.wallMs;
      if (!isNum(perf) || !isNum(wall)) { dropped++; continue; }
      pts.push({ perf: perf, wall: wall, offset: wall - perf });
    }
    var anomalies = [];
    if (dropped) anomalies.push(dropped + ' non-finite sample(s) dropped');
    if (pts.length < 2) {
      return { ok: false, valid: false, n: pts.length, dropped: dropped, anomalies: anomalies,
        reason: 'need at least 2 finite {perf, wall} samples', verdict: 'not demonstrated', note: HONEST };
    }
    var perfSteps = [], wallSteps = [], jumps = 0, backwards = 0;
    for (i = 1; i < pts.length; i++) {
      var dp = pts[i].perf - pts[i - 1].perf, dw = pts[i].wall - pts[i - 1].wall;
      perfSteps.push(dp); wallSteps.push(dw);
      if (dp < 0) backwards++;
      if (Math.abs(dw - dp) > jumpMs) jumps++;
    }
    if (backwards) anomalies.push(backwards + ' perf step(s) went backwards (monotonic clock violated)');
    if (jumps) anomalies.push(jumps + ' wall-clock jump(s) > ' + jumpMs + ' ms vs perf (NTP step or manual change)');

    // Least-squares fit offset = a + b * (perf - perf0), mean-centered:
    // offsets are epoch-scale (~1.7e12 ms), so the uncentered normal
    // equations cancel catastrophically and corrupt the ppm estimate.
    var t0 = pts[0].perf, n = pts.length, sx = 0, sy = 0;
    for (i = 0; i < n; i++) { sx += pts[i].perf - t0; sy += pts[i].offset; }
    var mx = sx / n, my = sy / n, sxx = 0, sxy = 0;
    for (i = 0; i < n; i++) {
      var dx = (pts[i].perf - t0) - mx, dy = pts[i].offset - my;
      sxx += dx * dx; sxy += dx * dy;
    }
    var slope = sxx !== 0 ? sxy / sxx : 0;   // ms offset per ms perf
    var intercept = my - slope * mx;
    var residuals = pts.map(function (p) { return p.offset - (intercept + slope * (p.perf - t0)); });
    var rStats = stats(residuals);
    var maxAbsResid = 0;
    residuals.forEach(function (r) { if (Math.abs(r) > maxAbsResid) maxAbsResid = Math.abs(r); });
    var durationMs = pts[n - 1].perf - t0;
    return {
      ok: true, valid: backwards === 0, n: n, dropped: dropped,
      durationMs: durationMs,
      offsetMs: stats(pts.map(function (p) { return p.offset; })),
      jitterMs: { mean: rStats.mean, std: rStats.std, sampleStd: rStats.sampleStd,
                  min: rStats.min, max: rStats.max, maxAbs: maxAbsResid, median: rStats.median },
      driftPpm: slope * 1e6,
      driftMsPerHour: slope * 3600000,
      perfIntervalMs: stats(perfSteps),
      wallIntervalMs: stats(wallSteps),
      wallJumps: jumps, perfBackwards: backwards, anomalies: anomalies,
      verdict: 'demonstrated', // the clock measurement itself, nothing more
      note: HONEST
    };
  }

  function defaultPerfNow() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  /* Async sampler. opts: samples (default 120), intervalMs (default 10),
     perfNow/wallNow/scheduler injectable for tests. Resolves clockStats
     plus the raw samples. In Node, performance.now exists (perf_hooks
     global), so this runs headless too. */
  function measureClock(opts) {
    opts = opts || {};
    var count = Math.max(2, Math.floor(opts.samples || 120));
    var intervalMs = isNum(opts.intervalMs) ? Math.max(0, opts.intervalMs) : 10;
    var perfNow = opts.perfNow || defaultPerfNow;
    var wallNow = opts.wallNow || function () { return Date.now(); };
    var schedule = opts.scheduler || function (fn, ms) { return setTimeout(fn, ms); };
    var samples = [];
    return new Promise(function (resolve) {
      function take() {
        samples.push({ perf: perfNow(), wall: wallNow() });
        if (samples.length >= count) {
          var result = clockStats(samples, opts);
          result.samples = samples;
          result.requestedSamples = count;
          result.requestedIntervalMs = intervalMs;
          resolve(result);
        } else schedule(take, intervalMs);
      }
      take();
    });
  }

  /* Immediate synchronous burst (no waiting): resolution probe. */
  function sampleClockBurst(count, opts) {
    opts = opts || {};
    var perfNow = opts.perfNow || defaultPerfNow;
    var wallNow = opts.wallNow || function () { return Date.now(); };
    var samples = [], n = Math.max(2, Math.floor(count || 1000));
    for (var i = 0; i < n; i++) samples.push({ perf: perfNow(), wall: wallNow() });
    var result = clockStats(samples, opts);
    result.samples = samples;
    // smallest positive perf step = effective timer resolution
    var minStep = null;
    for (var j = 1; j < samples.length; j++) {
      var d = samples[j].perf - samples[j - 1].perf;
      if (d > 0 && (minStep === null || d < minStep)) minStep = d;
    }
    result.perfResolutionMs = minStep;
    return result;
  }

  /* ---------------- microphone spectrum ----------------
     Pure analysis of an FFT magnitude frame. Input: Float32Array-like of
     dB values (AnalyserNode.getFloatFrequencyData) OR linear magnitudes
     with opts.linear=true. Returns peak frequency, spectral centroid,
     RMS level, and band energies (sub/bass/mid/high/air). */
  var BANDS = [
    { name: 'sub', lo: 20, hi: 60 }, { name: 'bass', lo: 60, hi: 250 },
    { name: 'mid', lo: 250, hi: 4000 }, { name: 'high', lo: 4000, hi: 12000 },
    { name: 'air', lo: 12000, hi: 20000 }
  ];
  function analyzeSpectrum(frame, opts) {
    opts = opts || {};
    var sampleRate = isNum(opts.sampleRate) ? opts.sampleRate : 48000;
    var fftSize = isNum(opts.fftSize) ? opts.fftSize : (frame ? frame.length * 2 : 2048);
    if (!frame || !frame.length) return { ok: false, reason: 'empty spectrum frame', verdict: 'not demonstrated', note: HONEST };
    var binHz = sampleRate / fftSize;
    var power = [], i, v;
    for (i = 0; i < frame.length; i++) {
      v = frame[i];
      if (!isNum(v)) { power.push(0); continue; }
      if (opts.linear) power.push(v * v);
      else { var lin = Math.pow(10, v / 20); power.push(lin * lin); } // dB -> power
    }
    var total = 0, peakBin = 0, weighted = 0;
    for (i = 0; i < power.length; i++) {
      total += power[i]; weighted += power[i] * i * binHz;
      if (power[i] > power[peakBin]) peakBin = i;
    }
    if (total <= 0) return { ok: false, reason: 'silent frame (zero power)', verdict: 'not demonstrated', note: HONEST };
    var bands = BANDS.map(function (b) {
      var e = 0;
      for (var j = 0; j < power.length; j++) { var f = j * binHz; if (f >= b.lo && f < b.hi) e += power[j]; }
      return { name: b.name, loHz: b.lo, hiHz: b.hi, fraction: e / total };
    });
    var sortedPower = power.slice().sort(function (a, b) { return a - b; });
    var medianPower = sortedPower[Math.floor(sortedPower.length / 2)] || 0;
    return {
      ok: true, bins: power.length, binHz: binHz, sampleRate: sampleRate, fftSize: fftSize,
      peakHz: peakBin * binHz, peakBin: peakBin,
      centroidHz: weighted / total,
      peakToMedianDb: medianPower > 0 ? 10 * Math.log10(power[peakBin] / medianPower) : null,
      bands: bands, verdict: 'demonstrated', note: HONEST
    };
  }

  function rmsOf(samples) {
    if (!samples || !samples.length) return null;
    var s = 0, n = 0;
    for (var i = 0; i < samples.length; i++) if (isNum(samples[i])) { s += samples[i] * samples[i]; n++; }
    return n ? Math.sqrt(s / n) : null;
  }
  function dbfs(rms) { return (rms == null || rms <= 0) ? null : 20 * Math.log10(rms); }

  /* Permission-safe mic measurement. Never throws: resolves
     {ok:false, verdict:'not demonstrated', reason} when the API or the
     permission is unavailable. Stops all tracks before resolving. */
  function measureMic(opts) {
    opts = opts || {};
    var durationMs = isNum(opts.durationMs) ? opts.durationMs : 1500;
    var fftSize = opts.fftSize || 4096;
    var md = opts.mediaDevices ||
      (typeof navigator !== 'undefined' ? navigator.mediaDevices : null);
    var AC = opts.AudioContext ||
      (typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null);
    if (!md || !md.getUserMedia) return Promise.resolve({ ok: false, verdict: 'not demonstrated', reason: 'getUserMedia unavailable in this environment', note: HONEST });
    if (!AC) return Promise.resolve({ ok: false, verdict: 'not demonstrated', reason: 'Web Audio unavailable in this environment', note: HONEST });
    return md.getUserMedia({ audio: true }).then(function (stream) {
      var ctx = new AC();
      var analyser = ctx.createAnalyser();
      analyser.fftSize = fftSize;
      ctx.createMediaStreamSource(stream).connect(analyser);
      var freq = new Float32Array(analyser.frequencyBinCount);
      var time = new Float32Array(analyser.fftSize);
      var frames = [], rmsValues = [], started = Date.now();
      return new Promise(function (resolve) {
        (function frame() {
          analyser.getFloatFrequencyData(freq);
          analyser.getFloatTimeDomainData(time);
          frames.push(analyzeSpectrum(freq, { sampleRate: ctx.sampleRate, fftSize: fftSize }));
          rmsValues.push(rmsOf(time));
          if (Date.now() - started < durationMs) setTimeout(frame, 50);
          else {
            stream.getTracks().forEach(function (t) { t.stop(); });
            if (ctx.close) ctx.close();
            var good = frames.filter(function (f) { return f.ok; });
            var rms = stats(rmsValues.filter(isNum));
            resolve({
              ok: good.length > 0, verdict: good.length ? 'demonstrated' : 'not demonstrated',
              reason: good.length ? undefined : 'no non-silent spectrum frame captured',
              frames: frames.length, sampleRate: ctx.sampleRate, fftSize: fftSize,
              peakHz: good.length ? stats(good.map(function (f) { return f.peakHz; })).median : null,
              centroidHz: good.length ? stats(good.map(function (f) { return f.centroidHz; })).median : null,
              peakToMedianDb: good.length ? stats(good.map(function (f) { return f.peakToMedianDb; })).median : null,
              rms: rms.mean, levelDbfs: dbfs(rms.mean),
              bands: good.length ? good[good.length - 1].bands : null,
              note: HONEST
            });
          }
        })();
      });
    }).catch(function (err) {
      return { ok: false, verdict: 'not demonstrated',
        reason: 'microphone permission denied or unavailable: ' + (err && err.name ? err.name : String(err)),
        note: HONEST };
    });
  }

  /* ---------------- camera light ----------------
     Pure luminance analysis of RGBA pixels. Rec. 709 luma
     Y = 0.2126R + 0.7152G + 0.0722B, normalized 0..1. */
  function luminanceStats(rgba, width, height) {
    if (!rgba || !rgba.length || rgba.length % 4 !== 0) {
      return { ok: false, reason: 'RGBA buffer missing or not a multiple of 4', verdict: 'not demonstrated', note: HONEST };
    }
    var lum = [], r = 0, g = 0, b = 0, clippedHi = 0, clippedLo = 0, n = rgba.length / 4;
    for (var i = 0; i < rgba.length; i += 4) {
      var y = (0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]) / 255;
      lum.push(y); r += rgba[i]; g += rgba[i + 1]; b += rgba[i + 2];
      if (y >= 0.99) clippedHi++; if (y <= 0.01) clippedLo++;
    }
    var s = stats(lum);
    return {
      ok: true, pixels: n, width: width || null, height: height || null,
      meanLuminance: s.mean, stdLuminance: s.std, minLuminance: s.min, maxLuminance: s.max,
      medianLuminance: s.median,
      meanRgb: { r: r / n, g: g / n, b: b / n },
      clippedHighFraction: clippedHi / n, clippedLowFraction: clippedLo / n,
      verdict: 'demonstrated', note: HONEST
    };
  }

  /* Permission-safe camera measurement. Same contract as measureMic:
     never throws, stops tracks, graceful no-permission verdict. */
  function measureCamera(opts) {
    opts = opts || {};
    var md = opts.mediaDevices ||
      (typeof navigator !== 'undefined' ? navigator.mediaDevices : null);
    if (!md || !md.getUserMedia || typeof document === 'undefined') {
      return Promise.resolve({ ok: false, verdict: 'not demonstrated', reason: 'camera unavailable in this environment', note: HONEST });
    }
    return md.getUserMedia({ video: true }).then(function (stream) {
      return new Promise(function (resolve) {
        var video = document.createElement('video');
        video.muted = true; video.playsInline = true; video.srcObject = stream;
        var done = function (result) {
          stream.getTracks().forEach(function (t) { t.stop(); });
          video.srcObject = null;
          resolve(result);
        };
        video.onloadedmetadata = function () {
          video.play().then(function () {
            setTimeout(function () {
              try {
                var w = Math.min(video.videoWidth || 320, 320);
                var h = Math.max(1, Math.round(w * (video.videoHeight || 240) / (video.videoWidth || 320)));
                var canvas = document.createElement('canvas');
                canvas.width = w; canvas.height = h;
                var c2d = canvas.getContext('2d');
                c2d.drawImage(video, 0, 0, w, h);
                var img = c2d.getImageData(0, 0, w, h);
                var result = luminanceStats(img.data, w, h);
                result.sourceWidth = video.videoWidth; result.sourceHeight = video.videoHeight;
                done(result);
              } catch (e) {
                done({ ok: false, verdict: 'not demonstrated', reason: 'frame capture failed: ' + e.message, note: HONEST });
              }
            }, isNum(opts.settleMs) ? opts.settleMs : 400);
          }).catch(function (e) {
            done({ ok: false, verdict: 'not demonstrated', reason: 'video play failed: ' + e.message, note: HONEST });
          });
        };
        video.onerror = function () {
          done({ ok: false, verdict: 'not demonstrated', reason: 'video element error', note: HONEST });
        };
      });
    }).catch(function (err) {
      return { ok: false, verdict: 'not demonstrated',
        reason: 'camera permission denied or unavailable: ' + (err && err.name ? err.name : String(err)),
        note: HONEST };
    });
  }

  /* ---------------- coil resonance calculator ----------------
     Single-layer air-core solenoid, Wheeler formula (inches):
       L(uH) = r^2 * N^2 / (9r + 10l)
     r = coil radius, l = winding length, N = turns. Accurate to a few
     percent for l/r in roughly 0.4..3; outside that it is an estimate
     and the result says so.
     Resonance: f0 = 1 / (2*pi*sqrt(L*C));  Z0 = sqrt(L/C).
     DC resistance: R = rho * wireLength / wireArea, copper rho =
     1.68e-8 ohm*m at 20 C unless overridden.
     AC resistance estimate: skin depth delta = sqrt(rho/(pi*f*mu0));
     for wire radius a >> delta, Rac/Rdc ~ a/(2*delta) (round wire,
     proximity effect ignored, so Q is an upper-bound estimate).
     Q = 2*pi*f0*L / Rac;  bandwidth = f0 / Q.
     Inputs (SI, with convenience units): turns, radiusM|radiusMm,
     wireDiameterM|wireDiameterMm, lengthM|lengthMm (default close-wound
     N*wireDiameter), capacitanceF|capacitancePf|capacitanceNf|
     capacitanceUf, resistivityOhmM optional. */
  var COPPER_RHO = 1.68e-8, MU0 = 4 * Math.PI * 1e-7;
  function pick(opts, names) {
    for (var i = 0; i < names.length; i++) if (isNum(opts[names[i]])) return opts[names[i]];
    return null;
  }
  function coilResonance(opts) {
    opts = opts || {};
    var turns = opts.turns;
    var radiusM = pick(opts, ['radiusM']) != null ? opts.radiusM
      : (isNum(opts.radiusMm) ? opts.radiusMm / 1000 : null);
    var wireM = isNum(opts.wireDiameterM) ? opts.wireDiameterM
      : (isNum(opts.wireDiameterMm) ? opts.wireDiameterMm / 1000 : null);
    var lengthM = isNum(opts.lengthM) ? opts.lengthM
      : (isNum(opts.lengthMm) ? opts.lengthMm / 1000 : null);
    var capF = isNum(opts.capacitanceF) ? opts.capacitanceF
      : isNum(opts.capacitancePf) ? opts.capacitancePf * 1e-12
      : isNum(opts.capacitanceNf) ? opts.capacitanceNf * 1e-9
      : isNum(opts.capacitanceUf) ? opts.capacitanceUf * 1e-6 : null;
    if (!isNum(turns) || turns <= 0) throw new RangeError('coilResonance: turns must be > 0');
    if (!isNum(radiusM) || radiusM <= 0) throw new RangeError('coilResonance: radiusM or radiusMm must be > 0');
    if (!isNum(capF) || capF <= 0) throw new RangeError('coilResonance: capacitance (F/pF/nF/uF) must be > 0');
    if (wireM != null && wireM <= 0) throw new RangeError('coilResonance: wire diameter must be > 0');
    if (lengthM == null) {
      if (wireM == null) throw new RangeError('coilResonance: give lengthM/lengthMm or wire diameter for close-wound length');
      lengthM = turns * wireM;
    }
    if (lengthM <= 0) throw new RangeError('coilResonance: length must be > 0');

    var rIn = radiusM / 0.0254, lIn = lengthM / 0.0254;
    var inductanceH = (rIn * rIn * turns * turns) / (9 * rIn + 10 * lIn) * 1e-6;
    var f0 = 1 / (2 * Math.PI * Math.sqrt(inductanceH * capF));
    var z0 = Math.sqrt(inductanceH / capF);
    var wireLengthM = turns * 2 * Math.PI * radiusM;
    var rho = isNum(opts.resistivityOhmM) ? opts.resistivityOhmM : COPPER_RHO;
    var rdc = null, rac = null, q = null, skinDepthM = null;
    if (wireM != null) {
      var area = Math.PI * Math.pow(wireM / 2, 2);
      rdc = rho * wireLengthM / area;
      skinDepthM = Math.sqrt(rho / (Math.PI * f0 * MU0));
      var a = wireM / 2;
      rac = a > skinDepthM ? rdc * (a / (2 * skinDepthM)) : rdc;
      q = 2 * Math.PI * f0 * inductanceH / rac;
    }
    var aspect = lengthM / radiusM;
    var warnings = [];
    if (aspect < 0.4 || aspect > 3) warnings.push('length/radius ' + round(aspect, 2) + ' outside Wheeler accurate range ~0.4..3: inductance is a rough estimate');
    if (wireM == null) warnings.push('no wire diameter: resistance and Q not estimated');
    else warnings.push('Q ignores proximity effect and capacitor loss: upper-bound estimate');
    return {
      ok: true, turns: turns, radiusM: radiusM, lengthM: lengthM,
      wireDiameterM: wireM, capacitanceF: capF,
      inductanceH: inductanceH, inductanceUh: inductanceH * 1e6,
      resonantHz: f0, characteristicOhms: z0,
      wireLengthM: wireLengthM, dcResistanceOhms: rdc,
      acResistanceOhms: rac, skinDepthM: skinDepthM,
      qEstimate: q, bandwidthHz: q ? f0 / q : null,
      formulas: 'Wheeler L(uH)=r^2 N^2/(9r+10l) [inches]; f0=1/(2 pi sqrt(LC)); Q=2 pi f0 L/Rac',
      warnings: warnings,
      verdict: 'testable next', // a calculation, until a measured resonance confirms it
      note: 'Calculated prediction. ' + HONEST
    };
  }

  /* Capacitance needed to resonate a given inductance at a target Hz. */
  function capacitanceFor(inductanceH, targetHz) {
    if (!isNum(inductanceH) || inductanceH <= 0) throw new RangeError('capacitanceFor: inductanceH must be > 0');
    if (!isNum(targetHz) || targetHz <= 0) throw new RangeError('capacitanceFor: targetHz must be > 0');
    var w = 2 * Math.PI * targetHz;
    return 1 / (w * w * inductanceH);
  }

  /* ---------------- measurement log ---------------- */
  function csvCell(x) {
    if (x == null) return '';
    var s = typeof x === 'object' ? JSON.stringify(x) : String(x);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function createLog(opts) {
    opts = opts || {};
    var entries = [], nextId = 1;
    var nowIso = opts.nowIso || function () { return new Date().toISOString(); };
    var log = {
      add: function (entry) {
        if (!entry || typeof entry !== 'object') throw new TypeError('log.add: entry object required');
        if (!entry.kind || typeof entry.kind !== 'string') throw new TypeError('log.add: entry.kind (string) required');
        var clean = {};
        Object.keys(entry).forEach(function (k) {
          var v = entry[k];
          if (typeof v === 'number' && !isFinite(v)) clean[k] = null; // no NaN/Infinity in the record
          else clean[k] = v;
        });
        clean.id = nextId++;
        clean.at = entry.at || nowIso();
        clean.checksum = checksum9(JSON.stringify(clean));
        entries.push(clean);
        return clean;
      },
      list: function (kind) {
        var out = kind ? entries.filter(function (e) { return e.kind === kind; }) : entries.slice();
        return out.map(function (e) { return Object.assign({}, e); });
      },
      count: function (kind) { return log.list(kind).length; },
      clear: function () { entries = []; nextId = 1; },
      exportJSON: function () {
        return JSON.stringify({
          bench: 'Gate One Test Bench', system: 'MAAT', version: VERSION,
          exportedAt: nowIso(), keeper: KEEPER, circuit: CIRCUIT, flip: FLIP,
          note: HONEST, entries: entries
        }, null, 2);
      },
      exportCSV: function () {
        var cols = ['id', 'at', 'kind', 'verdict', 'value', 'unit', 'note', 'checksum'];
        var lines = [cols.join(',')];
        entries.forEach(function (e) {
          lines.push(cols.map(function (c) { return csvCell(e[c]); }).join(','));
        });
        return lines.join('\n') + '\n';
      },
      verify: function () { // keeper checksums intact?
        return entries.every(function (e) {
          var copy = Object.assign({}, e), sum = copy.checksum;
          delete copy.checksum;
          return checksum9(JSON.stringify(copy)) === sum;
        });
      }
    };
    return log;
  }
  var sharedLog = createLog();

  /* ---------------- Gate One criteria ----------------
     Thresholds are bench-instrument thresholds: they certify that the
     measurement chain is trustworthy, not that any physical claim is
     true. Verdicts per criterion: demonstrated (measured, threshold
     met), testable next (measurable, not yet met / not yet measured),
     not demonstrated (claims no bench reading here can establish). */
  var CRITERIA = [
    { id: 'clock-jitter', name: 'Clock jitter (residual std)', metric: 'clockJitterStdMs', unit: 'ms',
      op: '<=', threshold: 2, required: true,
      how: 'measureClock, >=120 samples over >=1 s' },
    { id: 'clock-drift', name: 'Clock drift |ppm| vs wall clock', metric: 'clockDriftPpmAbs', unit: 'ppm',
      op: '<=', threshold: 100, required: true,
      how: 'measureClock linear fit; longer run = tighter estimate' },
    { id: 'clock-samples', name: 'Clock sample count', metric: 'clockSamples', unit: 'samples',
      op: '>=', threshold: 120, required: true, how: 'measureClock samples option' },
    { id: 'mic-spectrum', name: 'Microphone spectrum captured (peak prominence)', metric: 'micPeakToMedianDb', unit: 'dB',
      op: '>=', threshold: 6, required: false, how: 'measureMic with a known tone or voice' },
    { id: 'camera-light', name: 'Camera mean luminance in usable range', metric: 'cameraMeanLuminance', unit: '0..1',
      op: 'between', threshold: [0.05, 0.95], required: false, how: 'measureCamera, scene lit, not clipped' },
    { id: 'coil-q', name: 'Coil Q estimate', metric: 'coilQ', unit: 'Q',
      op: '>=', threshold: 10, required: true, how: 'coilResonance from measured geometry' },
    { id: 'coil-measured', name: 'Measured resonance within 10% of prediction', metric: 'coilResonanceErrorPercent', unit: '%',
      op: '<=', threshold: 10, required: true,
      how: 'sweep/scope the built coil, compare f0 to coilResonance prediction' },
    { id: 'repeatability', name: 'Repeatability across >=3 runs (CV)', metric: 'repeatCvPercent', unit: '%',
      op: '<=', threshold: 5, required: true, how: 'same measurement 3+ times, stats().cvPercent' },
    { id: 'control', name: 'Control / baseline recorded', metric: 'controlRecorded', unit: 'bool',
      op: '==', threshold: true, required: true,
      how: 'log a baseline run with the device under test absent/off' }
  ];
  var CLAIMS = [
    { id: 'time-displacement', claim: 'Time displacement / time travel', verdict: 'not demonstrated',
      needs: 'Gate One bench pass, then a controlled experiment with independent clocks and pre-registered thresholds' },
    { id: 'black-star-output', claim: 'Black Star net energy output', verdict: 'not demonstrated',
      needs: 'Built device, calorimetry / electrical load measurement, controls, repeatability' },
    { id: 'superconductivity', claim: 'Room-temperature superconductivity of Rodin PCB Coil', verdict: 'not demonstrated',
      needs: 'Four-point resistance vs temperature and magnetic levitation/Meissner measurement in a qualified lab' },
    { id: 'instrument-readings', claim: 'This device clock/mic/camera readings', verdict: 'demonstrated',
      needs: 'Nothing further: they are ordinary instrument readings, labeled as such' }
  ];

  function checkThreshold(criterion, value) {
    if (criterion.op === 'between') return isNum(value) && value >= criterion.threshold[0] && value <= criterion.threshold[1];
    if (criterion.op === '==') return value === criterion.threshold;
    if (!isNum(value)) return false;
    if (criterion.op === '<=') return value <= criterion.threshold;
    if (criterion.op === '>=') return value >= criterion.threshold;
    if (criterion.op === '<') return value < criterion.threshold;
    if (criterion.op === '>') return value > criterion.threshold;
    return false;
  }

  /* measurements: flat object keyed by criterion.metric, e.g.
     {clockJitterStdMs:0.4, clockDriftPpmAbs:12, clockSamples:240,
      coilQ:38, coilResonanceErrorPercent:4, repeatCvPercent:2,
      controlRecorded:true}
     Missing/non-finite metric = pending (testable next), never a pass.
     Corrupt values (NaN, strings) cannot pass. */
  function evaluateCriteria(measurements) {
    measurements = measurements || {};
    var items = CRITERIA.map(function (c) {
      var value = measurements[c.metric];
      var present = c.op === '==' ? typeof value === 'boolean' : isNum(value);
      var pass = present && checkThreshold(c, value);
      return {
        id: c.id, name: c.name, metric: c.metric, unit: c.unit,
        op: c.op, threshold: c.threshold, required: c.required, how: c.how,
        value: present ? value : null,
        status: !present ? 'pending' : (pass ? 'pass' : 'fail'),
        verdict: pass ? 'demonstrated' : 'testable next'
      };
    });
    var required = items.filter(function (i) { return i.required; });
    var gatePass = required.every(function (i) { return i.status === 'pass'; });
    return {
      items: items,
      claims: CLAIMS.map(function (c) { return Object.assign({}, c); }),
      requiredPass: required.filter(function (i) { return i.status === 'pass'; }).length,
      requiredTotal: required.length,
      gate: gatePass ? 'GATE ONE PASS' : 'GATE ONE NOT YET',
      verdict: gatePass ? 'demonstrated' : 'testable next',
      meaning: gatePass
        ? 'Measurement chain meets Gate One thresholds. Physical claims above remain not demonstrated until their own controlled tests pass.'
        : 'One or more required bench criteria pending or failing. Physical claims remain not demonstrated.',
      note: HONEST
    };
  }

  /* Convenience: pull criterion metrics out of bench result objects. */
  function metricsFrom(results) {
    results = results || {};
    var m = {};
    if (results.clock && results.clock.ok) {
      m.clockJitterStdMs = results.clock.jitterMs.std;
      m.clockDriftPpmAbs = Math.abs(results.clock.driftPpm);
      m.clockSamples = results.clock.n;
    }
    if (results.mic && results.mic.ok && isNum(results.mic.peakToMedianDb)) m.micPeakToMedianDb = results.mic.peakToMedianDb;
    if (results.camera && results.camera.ok) m.cameraMeanLuminance = results.camera.meanLuminance;
    if (results.coil && results.coil.ok && isNum(results.coil.qEstimate)) m.coilQ = results.coil.qEstimate;
    if (isNum(results.coilMeasuredHz) && results.coil && results.coil.ok) {
      m.coilResonanceErrorPercent = Math.abs(results.coilMeasuredHz - results.coil.resonantHz) / results.coil.resonantHz * 100;
    }
    if (Array.isArray(results.repeats) && results.repeats.length >= 3) {
      m.repeatCvPercent = stats(results.repeats).cvPercent;
    }
    if (typeof results.controlRecorded === 'boolean') m.controlRecorded = results.controlRecorded;
    return m;
  }

  function report(measurements) {
    var ev = evaluateCriteria(measurements);
    var lines = ['GATE ONE TEST BENCH - MAAT - Superconductor 3D LLC',
      'Circuit 1-2-4-8-7-5, flip 3-6, keeper 9', ''];
    ev.items.forEach(function (i) {
      lines.push('[' + i.status.toUpperCase() + '] ' + i.name + ': ' +
        (i.value == null ? 'not measured' : round(i.value, 4) + ' ' + i.unit) +
        ' (threshold ' + i.op + ' ' + JSON.stringify(i.threshold) + ' ' + i.unit +
        (i.required ? ', required' : ', optional') + ') - ' + i.verdict);
    });
    lines.push('', ev.gate + ' (' + ev.requiredPass + '/' + ev.requiredTotal + ' required)');
    ev.claims.forEach(function (c) { lines.push('CLAIM: ' + c.claim + ' - ' + c.verdict); });
    lines.push('', ev.meaning, HONEST);
    return lines.join('\n');
  }

  return {
    VERSION: VERSION, CIRCUIT: CIRCUIT, FLIP: FLIP, KEEPER: KEEPER, HONEST: HONEST,
    stats: stats, checksum9: checksum9,
    clockStats: clockStats, measureClock: measureClock, sampleClockBurst: sampleClockBurst,
    analyzeSpectrum: analyzeSpectrum, measureMic: measureMic, rmsOf: rmsOf, dbfs: dbfs, BANDS: BANDS,
    luminanceStats: luminanceStats, measureCamera: measureCamera,
    coilResonance: coilResonance, capacitanceFor: capacitanceFor,
    createLog: createLog, log: sharedLog,
    CRITERIA: CRITERIA, CLAIMS: CLAIMS,
    evaluateCriteria: evaluateCriteria, metricsFrom: metricsFrom, report: report
  };
});
