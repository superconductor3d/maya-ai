/* PhotonCore - original clean-room algorithms for Jawanza's Photon Scanner.
   Recreates FUNCTIONS of imaging systems (denoise, photon counting, SPAD timing,
   micro-CT reconstruction, photometry, gamma analysis, q-space mapping,
   photon mapping, volume viewing, deep-space optical comm, tiny NN).
   No proprietary code, text, or assets. Simulation / education only.
   UMD: browser global PhotonCore + Node module.exports. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PhotonCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- RNG / stats ----------
  function rng(seed) {
    var a = (seed >>> 0) || 123456789;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { // Box-Muller
    var u = Math.max(r(), 1e-12), v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function poisson(r, lambda) {
    if (lambda <= 0) return 0;
    if (lambda > 60) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * gauss(r)));
    var L = Math.exp(-lambda), k = 0, p = 1;
    do { k++; p *= r(); } while (p > L);
    return k - 1;
  }
  function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0; }
  function std(a) { var m = mean(a), s = 0; for (var i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return a.length ? Math.sqrt(s / a.length) : 0; }
  function histogram(values, bins, lo, hi) {
    var h = new Array(bins).fill(0), w = (hi - lo) / bins;
    for (var i = 0; i < values.length; i++) {
      var b = Math.floor((values[i] - lo) / w);
      if (b === bins && values[i] <= hi) b = bins - 1; // right edge belongs to last bin
      if (b >= 0 && b < bins) h[b]++;
    }
    return { counts: h, lo: lo, hi: hi, width: w };
  }
  function findPeaks(counts, minProm) {
    var peaks = [], mx = Math.max.apply(null, counts.concat([1]));
    for (var i = 1; i < counts.length - 1; i++) {
      if (counts[i] >= counts[i - 1] && counts[i] >= counts[i + 1] && counts[i] > mx * (minProm || 0.15)) {
        if (peaks.length && i - peaks[peaks.length - 1].index < 3) {
          if (counts[i] > peaks[peaks.length - 1].count) peaks[peaks.length - 1] = { index: i, count: counts[i] };
        } else peaks.push({ index: i, count: counts[i] });
      }
    }
    return peaks;
  }

  // ---------- Rodin GPU processing layer (Jawanza's one-core concept) ----------
  // All computation runs on the Rodin PCB/GPU one core (duat/rodin-core.js):
  // CPU + GPU + hard-drive storage + RAM/cache + bus + clock + power model +
  // I/O + qudit d=9, one component. Tiles dispatch in vortex-circuit order
  // 1-2-4-8-7-5, 3-6 flip is the branch path, 9 keeper is the invariant.
  // HONEST: simulated in software on browser/Node CPU. Physical
  // superconducting Rodin core: not yet demonstrated, Gate One first.
  var RodinCoreLib = null;
  if (typeof module === 'object' && module.exports) { try { RodinCoreLib = require('./rodin-core.js'); } catch (e) {} }
  if (!RodinCoreLib && typeof self !== 'undefined' && self.RodinCore) RodinCoreLib = self.RodinCore;
  if (!RodinCoreLib) throw new Error('PhotonCore needs duat/rodin-core.js loaded first');
  var rodinCore = RodinCoreLib.core();
  if (!rodinCore.online) rodinCore.boot();
  var RodinGPU = rodinCore.gpu;
  RodinGPU.keeperChecksum = function () { return rodinCore.keeperChecksum(); };
  // Kernel registry: every module is a Rodin kernel.
  ['spad', 'photon-counting', 'denoise', 'photometry', 'gamma', 'micro-ct-radon', 'micro-ct-fbp',
   'reciprocal-map', 'photon-mapping', 'volume', 'deep-space-ppm', 'beam-track', 'tiny-nn', 'workspace'
  ].forEach(function (n) { RodinGPU.register(n, 'photon scanner kernel'); });
  // Split helper: chunk [0,total) into tile ranges.
  function tileRange(tile, tiles, total) {
    var per = Math.ceil(total / tiles);
    return { start: tile * per, end: Math.min(total, (tile + 1) * per) };
  }

  // ---------- SPAD single-photon timing (Pi Imaging function) ----------
  // Simulate photon arrival times (ns) in a repetition period: signal pulse
  // (gaussian jitter around t0) + uniform dark counts.
  function spadSimulate(opts) {
    opts = opts || {};
    var n = opts.photons || 4000, period = opts.periodNs || 100;
    var t0 = opts.t0Ns != null ? opts.t0Ns : 40, jitter = opts.jitterNs || 0.35;
    var darkFrac = opts.darkFrac != null ? opts.darkFrac : 0.12;
    var times = [], signal = 0;
    RodinGPU.run('spad', 6, function (tile, tiles) {
      var r = rng((opts.seed || 42) + tile * 7919), range = tileRange(tile, tiles, n);
      for (var i = range.start; i < range.end; i++) {
        if (r() < darkFrac) times.push(r() * period);
        else { signal++; var t = t0 + jitter * gauss(r); times.push(((t % period) + period) % period); }
      }
    });
    times.sort(function (a, b) { return a - b; });
    return { times: times, periodNs: period, signalCount: signal, darkCount: n - signal };
  }
  function spadGate(times, gateLo, gateHi) {
    var inside = 0;
    for (var i = 0; i < times.length; i++) if (times[i] >= gateLo && times[i] <= gateHi) inside++;
    return { inside: inside, outside: times.length - inside, fraction: times.length ? inside / times.length : 0 };
  }
  function spadStats(times) {
    if (!times.length) return { count: 0, mean: 0, std: 0, median: 0 };
    var s = times.slice().sort(function (a, b) { return a - b; });
    return { count: s.length, mean: mean(s), std: std(s), median: s[Math.floor(s.length / 2)] };
  }

  // ---------- Photon-counting energy bins (GE function) ----------
  var MATERIALS = { // synthetic attenuation-ish signatures across 4 energy bins
    soft: [0.30, 0.28, 0.25, 0.22], bone: [0.85, 0.62, 0.45, 0.34],
    iodine: [0.95, 0.88, 0.40, 0.30], metal: [1.0, 0.95, 0.90, 0.85]
  };
  function photonCounting(opts) {
    opts = opts || {};
    var total = opts.photons || 20000;
    var edges = opts.edgesKeV || [20, 40, 60, 80, 110];
    var mix = opts.mix || { soft: 0.55, bone: 0.25, iodine: 0.15, metal: 0.05 };
    var bins = [0, 0, 0, 0], energies = [];
    var names = Object.keys(mix), cum = [], acc = 0;
    names.forEach(function (k) { acc += mix[k]; cum.push(acc); });
    RodinGPU.run('photon-counting', 6, function (tile, tiles) {
      var r = rng((opts.seed || 7) + tile * 104729), range = tileRange(tile, tiles, total);
      for (var i = range.start; i < range.end; i++) {
        var u = r(), mi = 0; while (mi < cum.length - 1 && u > cum[mi]) mi++;
        var sig = MATERIALS[names[mi]], tot = sig.reduce(function (a, b) { return a + b; }, 0);
        var v = r() * tot, b = 0; while (b < 3 && v > sig[b]) { v -= sig[b]; b++; }
        bins[b]++;
        energies.push(edges[b] + r() * (edges[b + 1] - edges[b]));
      }
    });
    // material-ish separation: nearest signature by normalized bin ratios
    var ratios = bins.map(function (c) { return c / total; });
    var scores = {};
    names.forEach(function (k) {
      var sig = MATERIALS[k], tot = sig.reduce(function (a, b) { return a + b; }, 0), d = 0;
      for (var b = 0; b < 4; b++) { var e = ratios[b] - sig[b] / tot; d += e * e; }
      scores[k] = Math.sqrt(d);
    });
    return { bins: bins, edgesKeV: edges, ratios: ratios, energies: energies, separationScores: scores, total: total };
  }

  // ---------- Image denoise + sharpen (Subtle function) ----------
  function phantomImage(w, h) {
    var img = new Float32Array(w * h);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var nx = x / w - 0.5, ny = y / h - 0.5, v = 0.12;
      if (nx * nx / 0.16 + ny * ny / 0.10 < 1) v = 0.45;                    // body ellipse
      if ((nx + 0.18) * (nx + 0.18) + (ny - 0.05) * (ny - 0.05) < 0.012) v = 0.85; // bright lesion
      if ((nx - 0.20) * (nx - 0.20) + (ny + 0.10) * (ny + 0.10) < 0.02) v = 0.25;  // dark region
      if (Math.abs(nx) < 0.012 && Math.abs(ny) < 0.30) v = 0.95;            // spine line
      if (Math.abs(ny - 0.28) < 0.008) v = 0.7;
      img[y * w + x] = v;
    }
    return img;
  }
  function addNoise(img, sigma, seed) {
    var r = rng(seed || 99), out = new Float32Array(img.length);
    for (var i = 0; i < img.length; i++) out[i] = img[i] + sigma * gauss(r);
    return out;
  }
  function bilateral(img, w, h, sigmaS, sigmaR) {
    var out = new Float32Array(img.length), rad = 2;
    RodinGPU.run('denoise', 6, function (tile, tiles) {
    var range = tileRange(tile, tiles, h);
    for (var y = range.start; y < range.end; y++) for (var x = 0; x < w; x++) {
      var c = img[y * w + x], sum = 0, wsum = 0;
      for (var dy = -rad; dy <= rad; dy++) for (var dx = -rad; dx <= rad; dx++) {
        var xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy));
        var v = img[yy * w + xx];
        var weight = Math.exp(-(dx * dx + dy * dy) / (2 * sigmaS * sigmaS) - ((v - c) * (v - c)) / (2 * sigmaR * sigmaR));
        sum += weight * v; wsum += weight;
      }
      out[y * w + x] = sum / wsum;
    }
    });
    return out;
  }
  function boxBlur(img, w, h) {
    var out = new Float32Array(img.length);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var s = 0;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        var xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy));
        s += img[yy * w + xx];
      }
      out[y * w + x] = s / 9;
    }
    return out;
  }
  function unsharp(img, w, h, amount) {
    var blur = boxBlur(img, w, h), out = new Float32Array(img.length);
    for (var i = 0; i < img.length; i++) out[i] = img[i] + (amount || 0.6) * (img[i] - blur[i]);
    return out;
  }
  function psnr(a, b) {
    var mse = 0; for (var i = 0; i < a.length; i++) { var d = a[i] - b[i]; mse += d * d; }
    mse /= a.length; return mse === 0 ? 99 : 10 * Math.log10(1 / mse);
  }
  function denoisePipeline(clean, w, h, opts) {
    opts = opts || {};
    var noisy = addNoise(clean, opts.sigma || 0.09, opts.seed || 99);
    var den = bilateral(noisy, w, h, 1.6, 0.12);
    den = bilateral(den, w, h, 1.6, 0.10);
    var sharp = unsharp(den, w, h, opts.sharpen != null ? opts.sharpen : 0.7);
    return { noisy: noisy, denoised: den, sharpened: sharp,
      psnrNoisy: psnr(clean, noisy), psnrDenoised: psnr(clean, den), psnrSharpened: psnr(clean, sharp) };
  }

  // ---------- Source detection + aperture photometry (photutils function) ----------
  function starField(w, h, seed, nStars) {
    var r = rng(seed || 5), img = new Float32Array(w * h), truth = [];
    for (var i = 0; i < img.length; i++) img[i] = 0.05 + 0.015 * gauss(r);
    for (var s = 0; s < (nStars || 14); s++) {
      var cx = 6 + r() * (w - 12), cy = 6 + r() * (h - 12), amp = 0.35 + r() * 0.6, sig = 1.1 + r() * 0.9;
      truth.push({ x: cx, y: cy, amp: amp, sigma: sig });
      for (var y = Math.max(0, cy - 8 | 0); y < Math.min(h, cy + 9); y++)
        for (var x = Math.max(0, cx - 8 | 0); x < Math.min(w, cx + 9); x++) {
          var dx = x - cx, dy = y - cy;
          img[y * w + x] += amp * Math.exp(-(dx * dx + dy * dy) / (2 * sig * sig));
        }
    }
    return { image: img, truth: truth };
  }
  function detectSources(img, w, h, thresholdSigma) {
    var vals = Array.prototype.slice.call(img);
    var sorted = vals.slice().sort(function (a, b) { return a - b; });
    var bg = sorted[Math.floor(sorted.length / 2)];
    var mad = sorted[Math.floor(sorted.length * 0.75)] - bg;
    var thresh = bg + (thresholdSigma || 6) * Math.max(mad, 0.005);
    var cand = [];
    RodinGPU.run('photometry', 6, function (tile, tiles) {
    var range = tileRange(tile, tiles, h - 4);
    for (var y = 2 + range.start; y < 2 + range.end; y++) for (var x = 2; x < w - 2; x++) {
      var v = img[y * w + x]; if (v < thresh) continue;
      var isMax = true;
      for (var dy = -2; dy <= 2 && isMax; dy++) for (var dx = -2; dx <= 2; dx++) {
        if (!dx && !dy) continue;
        if (img[(y + dy) * w + x + dx] > v) { isMax = false; break; }
      }
      if (isMax) cand.push({ x: x, y: y, peak: v });
    }
    });
    cand.sort(function (a, b) { return b.peak - a.peak; });
    var kept = [];
    cand.forEach(function (c) {
      if (!kept.some(function (k) { return Math.abs(k.x - c.x) < 5 && Math.abs(k.y - c.y) < 5; })) kept.push(c);
    });
    // aperture photometry r=4, annulus background 6..8
    kept.forEach(function (c) {
      var sum = 0, n = 0, bgSum = 0, bgN = 0;
      for (var dy = -8; dy <= 8; dy++) for (var dx = -8; dx <= 8; dx++) {
        var x = c.x + dx, y = c.y + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d <= 4) { sum += img[y * w + x]; n++; }
        else if (d >= 6 && d <= 8) { bgSum += img[y * w + x]; bgN++; }
      }
      c.background = bgN ? bgSum / bgN : bg;
      c.flux = sum - c.background * n;
      c.snr = c.flux / Math.sqrt(Math.max(Math.abs(sum), 1));
    });
    return { sources: kept, background: bg, threshold: thresh };
  }

  // ---------- Gamma event analysis (Fermitools function) ----------
  function gammaEvents(opts) {
    opts = opts || {};
    var n = opts.events || 6000, dur = opts.durationS || 3600;
    var lines = opts.linesKeV || [511, 1275, 2223];
    var events = [];
    RodinGPU.run('gamma', 6, function (tile, tiles) {
    var r = rng((opts.seed || 11) + tile * 15485863), range = tileRange(tile, tiles, n);
    for (var i = range.start; i < range.end; i++) {
      var t = r() * dur, e;
      if (r() < 0.45) { var L = lines[Math.floor(r() * lines.length)]; e = L + 18 * gauss(r); }
      else e = 100 + Math.pow(r(), 2.2) * 2900; // continuum
      if (e > 0) events.push({ t: t, energyKeV: e });
    }
    });
    events.sort(function (a, b) { return a.t - b.t; });
    return events;
  }
  function gammaAnalysis(events, bins, timeBins) {
    var energies = events.map(function (e) { return e.energyKeV; });
    var times = events.map(function (e) { return e.t; });
    var spec = histogram(energies, bins || 60, 0, 3000);
    var peaks = findPeaks(spec.counts, 0.2).map(function (p) {
      return { energyKeV: Math.round(spec.lo + (p.index + 0.5) * spec.width), count: p.count };
    });
    var dur = Math.max.apply(null, times.concat([1]));
    var lc = histogram(times, timeBins || 36, 0, dur);
    return { spectrum: spec, peaks: peaks, lightCurve: lc, count: events.length, durationS: dur };
  }

  // ---------- Micro-CT: Radon sinogram + FBP (Bruker function) ----------
  function ctPhantom(n) {
    var img = new Float32Array(n * n);
    var blobs = [[0, 0, 0.42, 0.35], [-0.18, 0.08, 0.13, 0.85], [0.20, -0.12, 0.10, 0.05], [0.05, 0.24, 0.07, 0.95], [-0.28, -0.25, 0.06, 0.65]];
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var nx = x / n * 2 - 1, ny = y / n * 2 - 1, v = 0;
      blobs.forEach(function (b) {
        var dx = nx - b[0], dy = ny - b[1];
        if (dx * dx + dy * dy < b[2] * b[2]) v = Math.max(v, b[3]);
      });
      img[y * n + x] = v;
    }
    return img;
  }
  function radon(img, n, angles) {
    var sino = new Array(angles), half = n / 2;
    RodinGPU.run('micro-ct-radon', 6, function (tile, tiles) {
    var range = tileRange(tile, tiles, angles);
    for (var a = range.start; a < range.end; a++) {
      var th = Math.PI * a / angles, cos = Math.cos(th), sin = Math.sin(th);
      var row = new Float32Array(n);
      for (var s = 0; s < n; s++) {
        var t = s - half, sum = 0, steps = n;
        for (var k = 0; k < steps; k++) {
          var u = k - half;
          var x = Math.round(t * cos - u * sin + half), y = Math.round(t * sin + u * cos + half);
          if (x >= 0 && x < n && y >= 0 && y < n) sum += img[y * n + x];
        }
        row[s] = sum / n;
      }
      sino[a] = row;
    }
    });
    return sino;
  }
  function rampFilter(row) { // simple spatial ramp via derivative-of-hilbert approx: [-1,2,-1] sharpening kernel scaled
    var n = row.length, out = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var l = row[Math.max(0, i - 1)], c = row[i], rr = row[Math.min(n - 1, i + 1)];
      out[i] = 2 * c - l - rr + 0.25 * c;
    }
    return out;
  }
  function fbp(sino, n) {
    var angles = sino.length, img = new Float32Array(n * n), half = n / 2;
    var filtered = sino.map(rampFilter);
    var partials = RodinGPU.run('micro-ct-fbp', 6, function (tile, tiles) {
    var part = new Float32Array(n * n), range = tileRange(tile, tiles, angles);
    for (var a = range.start; a < range.end; a++) {
      var th = Math.PI * a / angles, cos = Math.cos(th), sin = Math.sin(th);
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
        var nx = x - half, ny = y - half;
        var s = Math.round(nx * cos + ny * sin + half);
        if (s >= 0 && s < n) part[y * n + x] += filtered[a][s];
      }
    }
    return part;
    });
    partials.forEach(function (part) { for (var q = 0; q < img.length; q++) img[q] += part[q]; });
    var scale = Math.PI / angles;
    var mn = Infinity, mx = -Infinity;
    for (var i = 0; i < img.length; i++) { img[i] *= scale; if (img[i] < mn) mn = img[i]; if (img[i] > mx) mx = img[i]; }
    var norm = new Float32Array(img.length);
    for (var j = 0; j < img.length; j++) norm[j] = (img[j] - mn) / Math.max(mx - mn, 1e-9);
    return { image: norm, rawMin: mn, rawMax: mx };
  }
  function microCT(n, angles) {
    n = n || 64; angles = angles || 60;
    var phantom = ctPhantom(n), sino = radon(phantom, n, angles), rec = fbp(sino, n);
    // correlation phantom vs reconstruction as honest quality number
    var mp = mean(Array.prototype.slice.call(phantom)), mr = mean(Array.prototype.slice.call(rec.image));
    var cov = 0, vp = 0, vr = 0;
    for (var i = 0; i < phantom.length; i++) {
      var dp = phantom[i] - mp, dr = rec.image[i] - mr;
      cov += dp * dr; vp += dp * dp; vr += dr * dr;
    }
    return { phantom: phantom, sinogram: sino, reconstruction: rec.image, size: n, angles: angles,
      correlation: cov / Math.sqrt(Math.max(vp * vr, 1e-12)) };
  }

  // ---------- Reciprocal-space mapping (rsMap3D function) ----------
  // Detector pixel (px,py) at distance L, wavelength lambda -> q vector (1/angstrom-ish units)
  function pixelToQ(px, py, opts) {
    opts = opts || {};
    var L = opts.distanceMm || 200, pitch = opts.pitchMm || 0.172;
    var lambda = opts.wavelengthA || 1.0, cx = opts.cx || 0, cy = opts.cy || 0;
    var x = (px - cx) * pitch, y = (py - cy) * pitch;
    var r = Math.sqrt(x * x + y * y + L * L);
    var k = 2 * Math.PI / lambda;
    // scattering vector q = kf - ki, ki along +z
    return { qx: k * x / r, qy: k * y / r, qz: k * (L / r - 1),
      qMag: 0, twoThetaDeg: Math.atan2(Math.sqrt(x * x + y * y), L) * 180 / Math.PI };
  }
  function qMap(opts) {
    opts = opts || {};
    var n = opts.points || 900, pts = [];
    var rings = opts.ringsPx || [38, 66, 95];
    RodinGPU.run('reciprocal-map', 6, function (tile, tiles) {
    var r = rng((opts.seed || 3) + tile * 32452843), range = tileRange(tile, tiles, n);
    for (var i = range.start; i < range.end; i++) {
      var ring = rings[Math.floor(r() * rings.length)];
      var ang = r() * 2 * Math.PI, rad = ring + 2.2 * gauss(r);
      var px = rad * Math.cos(ang), py = rad * Math.sin(ang);
      var q = pixelToQ(px, py, opts);
      q.qMag = Math.sqrt(q.qx * q.qx + q.qy * q.qy + q.qz * q.qz);
      q.intensity = Math.exp(-Math.pow(rad - ring, 2) / 18) * (0.5 + r());
      pts.push(q);
    }
    });
    return pts;
  }

  // ---------- Photon mapping light transport (photon_mapping function) ----------
  // 2D scene: point light, glass circle (refract approx), floor. Photons accumulate
  // into a density grid -> caustic-ish bright band. Original simplified tracer.
  function photonMap(opts) {
    opts = opts || {};
    var w = opts.w || 128, h = opts.h || 96, n = opts.photons || 30000;
    var grid = new Float32Array(w * h);
    var lx = w * 0.5, ly = h * 0.12, cx = w * 0.5, cy = h * 0.42, cr = w * 0.16;
    var floorY = h * 0.92;
    var partials = RodinGPU.run('photon-mapping', 6, function (tile, tiles) {
    var r = rng((opts.seed || 21) + tile * 49979693), range = tileRange(tile, tiles, n);
    var grid = new Float32Array(w * h);
    for (var i = range.start; i < range.end; i++) {
      var ang = Math.PI * (0.15 + 0.7 * r()); // downward fan
      var dx = Math.cos(ang), dy = Math.sin(ang);
      // intersect circle
      var ox = lx - cx, oy = ly - cy;
      var b = 2 * (ox * dx + oy * dy), c = ox * ox + oy * oy - cr * cr;
      var disc = b * b - 4 * c, hit = false, hx = 0, hy = 0;
      if (disc > 0) {
        var t = (-b - Math.sqrt(disc)) / 2;
        if (t > 0) { hit = true; hx = lx + dx * t; hy = ly + dy * t; }
      }
      var fx, fy = floorY;
      if (hit) {
        // bend toward center axis (lens focus approx) + scatter
        var bend = (cx - hx) / cr * 0.55;
        dx += bend; var len = Math.sqrt(dx * dx + dy * dy); dx /= len; dy /= len;
        var t2 = (floorY - hy) / Math.max(dy, 0.05);
        fx = hx + dx * t2 + 1.5 * gauss(r);
      } else {
        var t3 = (floorY - ly) / Math.max(dy, 0.05);
        fx = lx + dx * t3;
      }
      var gx = Math.round(fx), gy = Math.round(fy + 2 * gauss(r));
      if (gx >= 0 && gx < w && gy >= 0 && gy < h) grid[gy * w + gx] += hit ? 2.2 : 0.55;
      // soft glow deposit along path midpoint
      var mx = Math.round((lx + fx) / 2), my = Math.round((ly + fy) / 2);
      if (mx >= 0 && mx < w && my >= 0 && my < h) grid[my * w + mx] += 0.12;
    }
    return grid;
    });
    partials.forEach(function (part) { for (var q = 0; q < grid.length; q++) grid[q] += part[q]; });
    var mxv = 0; for (var j = 0; j < grid.length; j++) if (grid[j] > mxv) mxv = grid[j];
    var norm = new Float32Array(grid.length);
    for (var k = 0; k < grid.length; k++) norm[k] = Math.log1p(grid[k]) / Math.log1p(mxv || 1);
    return { grid: norm, raw: grid, w: w, h: h, photons: n, maxDensity: mxv };
  }

  // ---------- Volume viewer data (TeraRecon function) ----------
  function syntheticVolume(n) {
    n = n || 40;
    var vol = new Float32Array(n * n * n);
    RodinGPU.run('volume', 6, function (tile, tiles) {
    var range = tileRange(tile, tiles, n);
    for (var z = range.start; z < range.end; z++) for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var nx = x / n * 2 - 1, ny = y / n * 2 - 1, nz = z / n * 2 - 1;
      var v = 0;
      if (nx * nx / 0.55 + ny * ny / 0.38 + nz * nz / 0.45 < 1) v = 0.35;         // organ body
      var d1 = (nx + 0.25) * (nx + 0.25) + ny * ny + (nz - 0.1) * (nz - 0.1);
      if (d1 < 0.05) v = 0.9;                                                       // bright sphere
      var d2 = (nx - 0.3) * (nx - 0.3) + (ny - 0.2) * (ny - 0.2) + (nz + 0.2) * (nz + 0.2);
      if (d2 < 0.03) v = 0.08;                                                      // dark sphere
      if (Math.abs(nx) < 0.05 && Math.abs(ny) < 0.05) v = 0.75;                     // vessel rod
      vol[(z * n + y) * n + x] = v;
    }
    });
    return { data: vol, size: n };
  }
  function volumeSlice(vol, axis, index) {
    var n = vol.size, out = new Float32Array(n * n), i = Math.max(0, Math.min(n - 1, index | 0));
    for (var a = 0; a < n; a++) for (var b = 0; b < n; b++) {
      var x, y, z;
      if (axis === 'xy') { x = b; y = a; z = i; }
      else if (axis === 'xz') { x = b; y = i; z = a; }
      else { x = i; y = b; z = a; }
      out[a * n + b] = vol.data[(z * n + y) * n + x];
    }
    return out;
  }
  function volumeMIP(vol, axis) {
    var n = vol.size, out = new Float32Array(n * n);
    for (var a = 0; a < n; a++) for (var b = 0; b < n; b++) {
      var mx = 0;
      for (var i = 0; i < n; i++) {
        var x, y, z;
        if (axis === 'xy') { x = b; y = a; z = i; }
        else if (axis === 'xz') { x = b; y = i; z = a; }
        else { x = i; y = b; z = a; }
        var v = vol.data[(z * n + y) * n + x]; if (v > mx) mx = v;
      }
      out[a * n + b] = mx;
    }
    return out;
  }
  function measureDistance(p1, p2, mmPerPixel) {
    var dx = p2.x - p1.x, dy = p2.y - p1.y;
    return Math.sqrt(dx * dx + dy * dy) * (mmPerPixel || 1);
  }
  function segmentThreshold(slice, thresh) {
    var count = 0, sum = 0;
    for (var i = 0; i < slice.length; i++) if (slice[i] >= thresh) { count++; sum += slice[i]; }
    return { pixels: count, fraction: slice.length ? count / slice.length : 0, meanIntensity: count ? sum / count : 0 };
  }

  // ---------- Deep-space optical comm (MIT Lincoln Lab function) ----------
  // M-ary pulse-position modulation over photon-starved Poisson channel.
  function ppmEncode(bits, M) {
    var per = Math.log2(M), symbols = [];
    for (var i = 0; i + per <= bits.length; i += per) {
      var v = 0; for (var k = 0; k < per; k++) v = v * 2 + bits[i + k];
      symbols.push(v);
    }
    return symbols;
  }
  function ppmChannel(symbols, M, photonsPerPulse, bgPerSlot, seed) {
    var decoded = new Array(symbols.length), slotCounts = new Array(symbols.length);
    RodinGPU.run('deep-space-ppm', 6, function (tile, tiles) {
    var r = rng((seed || 17) + tile * 67867967), range = tileRange(tile, tiles, symbols.length);
    for (var si = range.start; si < range.end; si++) { var s = symbols[si];
      var counts = [], best = 0, bestVal = -1;
      for (var slot = 0; slot < M; slot++) {
        var lam = bgPerSlot + (slot === s ? photonsPerPulse : 0);
        var c = poisson(r, lam); counts.push(c);
        if (c > bestVal) { bestVal = c; best = slot; }
      }
      slotCounts[si] = counts; decoded[si] = best;
    }
    });
    return { decoded: decoded, slotCounts: slotCounts };
  }
  function ppmLink(opts) {
    opts = opts || {};
    var M = opts.M || 16, r = rng(opts.seed || 23);
    var text = opts.text || 'BLACK STAR';
    var bits = [];
    for (var i = 0; i < text.length; i++) {
      var code = text.charCodeAt(i);
      for (var b = 7; b >= 0; b--) bits.push((code >> b) & 1);
    }
    var symbols = ppmEncode(bits, M);
    var ch = ppmChannel(symbols, M, opts.photonsPerPulse || 6, opts.bgPerSlot != null ? opts.bgPerSlot : 0.15, (opts.seed || 23) + 1);
    var per = Math.log2(M), outBits = [], symErrors = 0;
    ch.decoded.forEach(function (s, idx) {
      if (s !== symbols[idx]) symErrors++;
      for (var b = per - 1; b >= 0; b--) outBits.push((s >> b) & 1);
    });
    var bitErrors = 0;
    for (var j = 0; j < bits.length; j++) if (outBits[j] !== bits[j]) bitErrors++;
    var outText = '';
    for (var c = 0; c + 8 <= outBits.length; c += 8) {
      var v = 0; for (var k = 0; k < 8; k++) v = v * 2 + outBits[c + k];
      outText += (v >= 32 && v < 127) ? String.fromCharCode(v) : '·';
    }
    return { sentText: text, receivedText: outText, M: M, symbols: symbols.length,
      symbolErrors: symErrors, bitErrors: bitErrors, ber: bits.length ? bitErrors / bits.length : 0,
      photonsPerPulse: opts.photonsPerPulse || 6 };
  }
  function beamCentroid(w, h, cx, cy, sigma, photons, seed) {
    var grid = new Float32Array(w * h), sx = 0, sy = 0, tot = 0;
    RodinGPU.run('beam-track', 6, function (tile, tiles) {
    var r = rng((seed || 31) + tile * 86028157), range = tileRange(tile, tiles, photons);
    for (var i = range.start; i < range.end; i++) {
      var x = Math.round(cx + sigma * gauss(r)), y = Math.round(cy + sigma * gauss(r));
      if (x >= 0 && x < w && y >= 0 && y < h) { grid[y * w + x]++; sx += x; sy += y; tot++; }
    }
    });
    // background photons
    var r = rng((seed || 31) + 99991);
    for (var j = 0; j < photons * 0.08; j++) {
      var bx = Math.floor(r() * w), by = Math.floor(r() * h);
      grid[by * w + bx]++; sx += bx; sy += by; tot++;
    }
    return { grid: grid, w: w, h: h, centroidX: sx / tot, centroidY: sy / tot, detected: tot };
  }

  // ---------- Tiny single-photon NN (McMahon-lab function) ----------
  // MLP 16 -> 12 -> 4 classifying 4x4 low-light photon patterns (4 classes).
  function patternSample(r, cls, photons) {
    var templates = [
      [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0], // vertical bar
      [0,0,0,0, 1,1,1,1, 0,0,0,0, 0,0,0,0], // horizontal bar
      [1,0,0,1, 0,1,1,0, 0,1,1,0, 1,0,0,1], // X-ish
      [0,1,1,0, 1,0,0,1, 1,0,0,1, 0,1,1,0]  // ring
    ];
    var t = templates[cls], x = new Array(16).fill(0);
    for (var i = 0; i < photons; i++) {
      var pick;
      if (r() < 0.82) { // photon lands on a lit pixel
        var lit = []; t.forEach(function (v, idx) { if (v) lit.push(idx); });
        pick = lit[Math.floor(r() * lit.length)];
      } else pick = Math.floor(r() * 16); // dark/noise photon
      x[pick]++;
    }
    return x.map(function (v) { return v / Math.max(photons, 1); });
  }
  function trainTinyNN(opts) {
    opts = opts || {};
    var r = rng(opts.seed || 41), H = 12, photons = opts.photonsPerSample || 24;
    var W1 = [], b1 = new Array(H).fill(0), W2 = [], b2 = new Array(4).fill(0);
    for (var i = 0; i < H; i++) { W1.push([]); for (var j = 0; j < 16; j++) W1[i].push((r() - 0.5) * 0.8); }
    for (var o = 0; o < 4; o++) { W2.push([]); for (var k = 0; k < H; k++) W2[o].push((r() - 0.5) * 0.8); }
    function forward(x) {
      var h = [], pre = [];
      for (var i2 = 0; i2 < H; i2++) {
        var s = b1[i2]; for (var j2 = 0; j2 < 16; j2++) s += W1[i2][j2] * x[j2];
        pre.push(s); h.push(Math.tanh(s));
      }
      var logits = [], mx = -Infinity;
      for (var o2 = 0; o2 < 4; o2++) {
        var s2 = b2[o2]; for (var k2 = 0; k2 < H; k2++) s2 += W2[o2][k2] * h[k2];
        logits.push(s2); if (s2 > mx) mx = s2;
      }
      var exps = logits.map(function (v) { return Math.exp(v - mx); });
      var tot = exps.reduce(function (a, b) { return a + b; }, 0);
      return { h: h, probs: exps.map(function (v) { return v / tot; }) };
    }
    var epochs = opts.epochs || 260, lr = 0.35, loss = 0;
    RodinGPU.run('tiny-nn', 6, function (tile, tiles) {
    var range = tileRange(tile, tiles, epochs);
    for (var ep = range.start; ep < range.end; ep++) {
      loss = 0;
      for (var s3 = 0; s3 < 40; s3++) {
        var cls = Math.floor(r() * 4), x = patternSample(r, cls, photons);
        var f = forward(x);
        loss += -Math.log(Math.max(f.probs[cls], 1e-9));
        var dlogits = f.probs.slice(); dlogits[cls] -= 1;
        var dh = new Array(H).fill(0);
        for (var o3 = 0; o3 < 4; o3++) {
          for (var k3 = 0; k3 < H; k3++) { dh[k3] += dlogits[o3] * W2[o3][k3]; W2[o3][k3] -= lr * dlogits[o3] * f.h[k3]; }
          b2[o3] -= lr * dlogits[o3];
        }
        for (var i3 = 0; i3 < H; i3++) {
          var dpre = dh[i3] * (1 - f.h[i3] * f.h[i3]);
          for (var j3 = 0; j3 < 16; j3++) W1[i3][j3] -= lr * dpre * x[j3];
          b1[i3] -= lr * dpre;
        }
      }
      loss /= 40;
    }
    });
    // honest held-out test, fresh samples
    var rt = rng((opts.seed || 41) + 1000), correct = 0, total = 200, confusion = [0, 0, 0, 0];
    for (var t = 0; t < total; t++) {
      var c2 = t % 4, xt = patternSample(rt, c2, photons), ft = forward(xt);
      var pred = ft.probs.indexOf(Math.max.apply(null, ft.probs));
      if (pred === c2) correct++; else confusion[c2]++;
    }
    return { accuracy: correct / total, correct: correct, total: total, finalLoss: loss,
      photonsPerSample: photons, errorsByClass: confusion,
      predict: function (x) { var f = forward(x); return f.probs.indexOf(Math.max.apply(null, f.probs)); } };
  }

  return {
    rng: rng, gauss: gauss, poisson: poisson, mean: mean, std: std,
    histogram: histogram, findPeaks: findPeaks,
    spadSimulate: spadSimulate, spadGate: spadGate, spadStats: spadStats,
    photonCounting: photonCounting, MATERIALS: MATERIALS,
    phantomImage: phantomImage, addNoise: addNoise, bilateral: bilateral,
    boxBlur: boxBlur, unsharp: unsharp, psnr: psnr, denoisePipeline: denoisePipeline,
    starField: starField, detectSources: detectSources,
    gammaEvents: gammaEvents, gammaAnalysis: gammaAnalysis,
    ctPhantom: ctPhantom, radon: radon, fbp: fbp, microCT: microCT,
    pixelToQ: pixelToQ, qMap: qMap,
    photonMap: photonMap,
    syntheticVolume: syntheticVolume, volumeSlice: volumeSlice, volumeMIP: volumeMIP,
    measureDistance: measureDistance, segmentThreshold: segmentThreshold,
    ppmEncode: ppmEncode, ppmChannel: ppmChannel, ppmLink: ppmLink, beamCentroid: beamCentroid,
    patternSample: patternSample, trainTinyNN: trainTinyNN,
    RodinGPU: RodinGPU, RodinCore: rodinCore, RodinCoreLib: RodinCoreLib
  };
});
