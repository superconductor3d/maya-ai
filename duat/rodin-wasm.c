/* Rodin core kernels in C compiled to WebAssembly (clang --target=wasm32).
   Freestanding: math functions imported from JS Math. Original code.
   Simulated in software; physical superconducting core not yet demonstrated. */
extern double exp(double);
extern double log(double);
extern double cos(double);
extern double sin(double);
extern double fabs(double);

static unsigned rng_state = 99;
static double frand(void) {
    rng_state = rng_state * 1664525u + 1013904223u;
    return (rng_state >> 8) / 16777216.0;
}
static double gauss(void) {
    double u = frand(); if (u < 1e-12) u = 1e-12;
    return __builtin_sqrt(-2 * log(u)) * cos(2 * 3.141592653589793 * frand());
}

/* keeper invariant: qudit d=9 norm check returns 9 */
__attribute__((export_name("wasm_keeper")))
int wasm_keeper(void) {
    double q[9];
    for (int i = 0; i < 9; i++) q[i] = 1.0 / 3.0;
    /* rotate sectors 1-2-4-8-7-5 */
    int circuit[6] = {1, 2, 4, 8, 7, 5};
    int phases[10] = {0,0,60,0,120,300,0,240,180,0};
    for (int t = 0; t < 6; t++) {
        int sector = circuit[t];
        double phase = phases[sector] * 3.141592653589793 / 180.0;
        int a = sector % 9, b = (sector * 2) % 9;
        double va = q[a], vb = q[b];
        double c = cos(phase / 6), s = sin(phase / 6);
        q[a] = va * c - vb * s;
        q[b] = va * s + vb * c;
        double norm = 0;
        for (int i = 0; i < 9; i++) norm += q[i] * q[i];
        norm = __builtin_sqrt(norm);
        for (int i = 0; i < 9; i++) q[i] /= norm;
    }
    double norm = 0;
    for (int i = 0; i < 9; i++) norm += q[i] * q[i];
    return (int)(9 * norm + 0.5);
}

#define IMG 96
static float phantom[IMG * IMG], noisy[IMG * IMG], denoised[IMG * IMG];
/* bilateral denoise x2 on synthetic phantom; returns PSNR*100 */
__attribute__((export_name("wasm_denoise_psnr100")))
int wasm_denoise_psnr100(void) {
    for (int y = 0; y < IMG; y++) for (int x = 0; x < IMG; x++) {
        double nx = (double)x / IMG - 0.5, ny = (double)y / IMG - 0.5, v = 0.12;
        if (nx * nx / 0.16 + ny * ny / 0.10 < 1) v = 0.45;
        if ((nx + 0.18) * (nx + 0.18) + (ny - 0.05) * (ny - 0.05) < 0.012) v = 0.85;
        if (fabs(nx) < 0.012 && fabs(ny) < 0.30) v = 0.95;
        phantom[y * IMG + x] = (float)v;
    }
    rng_state = 99;
    for (int i = 0; i < IMG * IMG; i++) noisy[i] = phantom[i] + (float)(0.09 * gauss());
    for (int pass = 0; pass < 2; pass++) {
        for (int y = 0; y < IMG; y++) for (int x = 0; x < IMG; x++) {
            float center = noisy[y * IMG + x];
            double sum = 0, wsum = 0;
            for (int dy = -2; dy <= 2; dy++) for (int dx = -2; dx <= 2; dx++) {
                int xx = x + dx < 0 ? 0 : x + dx >= IMG ? IMG - 1 : x + dx;
                int yy = y + dy < 0 ? 0 : y + dy >= IMG ? IMG - 1 : y + dy;
                float v = noisy[yy * IMG + xx];
                double w = exp(-(dx * dx + dy * dy) / (2 * 1.6 * 1.6) -
                               ((v - center) * (v - center)) / (2 * 0.12 * 0.12));
                sum += w * v; wsum += w;
            }
            denoised[y * IMG + x] = (float)(sum / wsum);
        }
        for (int i = 0; i < IMG * IMG; i++) noisy[i] = denoised[i];
    }
    double mse = 0;
    for (int i = 0; i < IMG * IMG; i++) { double d = phantom[i] - denoised[i]; mse += d * d; }
    mse /= IMG * IMG;
    double psnr = 10 * log(1 / mse) / log(10);
    return (int)(psnr * 100 + 0.5);
}

/* SPAD gating: returns gated count of 6000 photons in 38.5-41.5ns */
__attribute__((export_name("wasm_spad_gated")))
int wasm_spad_gated(void) {
    rng_state = 42;
    int gated = 0;
    for (int i = 0; i < 6000; i++) {
        double t;
        if (frand() < 0.12) t = frand() * 100;
        else {
            t = 40 + 0.35 * gauss();
            while (t >= 100) t -= 100;
            while (t < 0) t += 100;
        }
        if (t >= 38.5 && t <= 41.5) gated++;
    }
    return gated;
}

#define CTN 48
static float ct_ph[CTN * CTN], ct_sino[48][CTN], ct_rec[CTN * CTN];
/* micro-CT Radon+FBP correlation*1000 */
__attribute__((export_name("wasm_ct_corr1000")))
int wasm_ct_corr1000(void) {
    double blobs[4][4] = {{0,0,0.42,0.35},{-0.18,0.08,0.13,0.85},{0.20,-0.12,0.10,0.05},{0.05,0.24,0.07,0.95}};
    for (int y = 0; y < CTN; y++) for (int x = 0; x < CTN; x++) {
        double nx = (double)x / CTN * 2 - 1, ny = (double)y / CTN * 2 - 1, v = 0;
        for (int b = 0; b < 4; b++) {
            double dx = nx - blobs[b][0], dy = ny - blobs[b][1];
            if (dx * dx + dy * dy < blobs[b][2] * blobs[b][2] && blobs[b][3] > v) v = blobs[b][3];
        }
        ct_ph[y * CTN + x] = (float)v;
    }
    int half = CTN / 2, angles = 48;
    for (int a = 0; a < angles; a++) {
        double th = 3.141592653589793 * a / angles, co = cos(th), si = sin(th);
        for (int s = 0; s < CTN; s++) {
            double t = s - half, sum = 0;
            for (int k = 0; k < CTN; k++) {
                double u = k - half;
                int x = (int)(t * co - u * si + half + 0.5);
                int y = (int)(t * si + u * co + half + 0.5);
                if (x >= 0 && x < CTN && y >= 0 && y < CTN) sum += ct_ph[y * CTN + x];
            }
            ct_sino[a][s] = (float)(sum / CTN);
        }
    }
    static float filt[48][CTN];
    for (int a = 0; a < angles; a++) for (int s = 0; s < CTN; s++) {
        float l = ct_sino[a][s > 0 ? s - 1 : 0], c = ct_sino[a][s], r = ct_sino[a][s < CTN - 1 ? s + 1 : CTN - 1];
        filt[a][s] = 2 * c - l - r + 0.25f * c;
    }
    double mn = 1e30, mx = -1e30;
    for (int y = 0; y < CTN; y++) for (int x = 0; x < CTN; x++) {
        double sum = 0;
        for (int a = 0; a < angles; a++) {
            double th = 3.141592653589793 * a / angles;
            int s = (int)((x - half) * cos(th) + (y - half) * sin(th) + half + 0.5);
            if (s >= 0 && s < CTN) sum += filt[a][s];
        }
        ct_rec[y * CTN + x] = (float)(sum * 3.141592653589793 / angles);
        if (ct_rec[y * CTN + x] < mn) mn = ct_rec[y * CTN + x];
        if (ct_rec[y * CTN + x] > mx) mx = ct_rec[y * CTN + x];
    }
    for (int i = 0; i < CTN * CTN; i++) ct_rec[i] = (float)((ct_rec[i] - mn) / (mx - mn));
    double mp = 0, mr = 0;
    for (int i = 0; i < CTN * CTN; i++) { mp += ct_ph[i]; mr += ct_rec[i]; }
    mp /= CTN * CTN; mr /= CTN * CTN;
    double cov = 0, vp = 0, vr = 0;
    for (int i = 0; i < CTN * CTN; i++) {
        double dp = ct_ph[i] - mp, dr = ct_rec[i] - mr;
        cov += dp * dr; vp += dp * dp; vr += dr * dr;
    }
    return (int)(cov / __builtin_sqrt(vp * vr) * 1000 + 0.5);
}
