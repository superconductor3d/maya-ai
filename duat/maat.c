/* MAAT bytecode VM + Photon Scanner kernels in C - original code.
   Executes the SAME bytecode format as duat/maat-binary.js (shared opcode
   table below). All photon kernels dispatched as tiles on the Rodin core
   (sectors 1-2-4-8-7-5, 3-6 flip, keeper 9). Simulated in software;
   physical superconducting Rodin core not yet demonstrated, Gate One first.

   OPCODE TABLE (shared with maat-binary.js):
     0x00 HALT 0x01 CONST 0x02 LOAD_VAR 0x03 STORE_VAR 0x04 POP 0x05 PRINT
     0x06 ADD 0x07 SUB 0x08 MUL 0x09 DIV 0x0A MOD 0x0B EQ 0x0C NE 0x0D LT
     0x0E LE 0x0F GT 0x10 GE 0x11 AND 0x12 OR 0x13 NEG 0x14 NOT
     0x15 JUMP 0x16 JUMP_IF_FALSE 0x17 CALL_HOST 0x18 CALL_USER 0x19 RETURN
     0x1A SNAPSHOT 0x1B RESTORE 0x1C DUP 0x1D SWAP
   Layout: "MAAT"|ver|constCount u16|constants JSON len-prefixed|fnCount u16|
           fn table (nameIdx,paramsIdx,offset,len)|main code|fn code|
           strong checksum u8|keeper u8 */
#define _POSIX_C_SOURCE 199309L
#include "rodin.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <time.h>

enum { OP_HALT=0x00, OP_CONST=0x01, OP_LOAD_VAR=0x02, OP_STORE_VAR=0x03, OP_POP=0x04,
       OP_PRINT=0x05, OP_ADD=0x06, OP_SUB=0x07, OP_MUL=0x08, OP_DIV=0x09, OP_MOD=0x0A,
       OP_EQ=0x0B, OP_NE=0x0C, OP_LT=0x0D, OP_LE=0x0E, OP_GT=0x0F, OP_GE=0x10,
       OP_AND=0x11, OP_OR=0x12, OP_NEG=0x13, OP_NOT=0x14, OP_JUMP=0x15,
       OP_JUMP_IF_FALSE=0x16, OP_CALL_HOST=0x17, OP_CALL_USER=0x18, OP_RETURN=0x19,
       OP_SNAPSHOT=0x1A, OP_RESTORE=0x1B, OP_DUP=0x1C, OP_SWAP=0x1D };

/* ---------- values ---------- */
typedef enum { V_NULL, V_NUM, V_STR, V_BOOL } VType;
typedef struct { VType t; double num; char str[256]; } Value;
static Value vnum(double n) { Value v; v.t = V_NUM; v.num = n; v.str[0] = 0; return v; }
static Value vstr(const char *s) { Value v; v.t = V_STR; v.num = 0; strncpy(v.str, s, 255); v.str[255] = 0; return v; }
static Value vbool(int b) { Value v; v.t = V_BOOL; v.num = b ? 1 : 0; v.str[0] = 0; return v; }
static Value vnull(void) { Value v; v.t = V_NULL; v.num = 0; v.str[0] = 0; return v; }
static int vtruthy(Value v) { return v.t == V_STR ? v.str[0] != 0 : v.num != 0; }
static void vprint(Value v) {
    if (v.t == V_STR) printf("%s\n", v.str);
    else if (v.t == V_BOOL) printf("%s\n", v.num ? "true" : "false");
    else if (v.t == V_NULL) printf("null\n");
    else if (v.num == (long long)v.num) printf("%lld\n", (long long)v.num);
    else printf("%g\n", v.num);
}

/* ---------- binary parsing ---------- */
#define MAX_CONSTS 512
#define MAX_FNS 64
typedef struct {
    Value consts[MAX_CONSTS]; int nconsts;
    char fn_names[MAX_FNS][64];
    char fn_params[MAX_FNS][8][64]; int fn_nparams[MAX_FNS];
    int fn_offset[MAX_FNS], fn_len[MAX_FNS], nfns;
    int main_offset, main_len;
    const uint8_t *bytes; size_t len;
} Binary;

static uint16_t rd16(const uint8_t *b, size_t *pos) {
    uint16_t v = b[*pos] | (b[*pos + 1] << 8); *pos += 2; return v;
}
static uint32_t rd32(const uint8_t *b, size_t *pos) {
    uint32_t v = b[*pos] | (b[*pos + 1] << 8) | (b[*pos + 2] << 16) | ((uint32_t)b[*pos + 3] << 24);
    *pos += 4; return v;
}
static uint8_t checksum_byte(const uint8_t *b, size_t len) {
    uint32_t s = 0;
    for (size_t i = 0; i < len; i++) s += (uint32_t)b[i] * (uint32_t)(i + 1) * 31u;
    return (uint8_t)(s & 255);
}
static int parse_const_json(const char *json, Value *out, char params[][64], int *nparams) {
    if (nparams) *nparams = 0;
    if (json[0] == '"') {
        /* unescape minimal JSON string */
        char buf[256]; int o = 0;
        for (size_t i = 1; json[i] && json[i] != '"' && o < 255; i++) {
            if (json[i] == '\\' && json[i + 1]) {
                i++;
                buf[o++] = json[i] == 'n' ? '\n' : json[i] == 't' ? '\t' : json[i];
            } else buf[o++] = json[i];
        }
        buf[o] = 0;
        *out = vstr(buf);
        return 0;
    }
    if (json[0] == '[') { /* param name array */
        int count = 0;
        const char *p = json;
        while (*p && count < 8) {
            const char *q1 = strchr(p, '"');
            if (!q1) break;
            const char *q2 = strchr(q1 + 1, '"');
            if (!q2) break;
            size_t n = (size_t)(q2 - q1 - 1);
            if (n > 63) n = 63;
            if (params) { memcpy(params[count], q1 + 1, n); params[count][n] = 0; }
            count++;
            p = q2 + 1;
        }
        if (nparams) *nparams = count;
        *out = vnull();
        return 0;
    }
    if (strncmp(json, "true", 4) == 0) { *out = vbool(1); return 0; }
    if (strncmp(json, "false", 5) == 0) { *out = vbool(0); return 0; }
    if (strncmp(json, "null", 4) == 0) { *out = vnull(); return 0; }
    *out = vnum(strtod(json, NULL));
    return 0;
}
static int parse_binary(const uint8_t *bytes, size_t len, Binary *bin) {
    memset(bin, 0, sizeof(*bin));
    bin->bytes = bytes; bin->len = len;
    if (len < 8 || memcmp(bytes, "MAAT", 4) != 0) { fprintf(stderr, "not MAAT binary (bad magic)\n"); return -1; }
    if (bytes[len - 2] != checksum_byte(bytes, len - 2) ||
        bytes[len - 1] != (uint8_t)rodin_checksum9(bytes, len - 1)) {
        fprintf(stderr, "keeper checksum mismatch - binary corrupted\n");
        return -2;
    }
    size_t pos = 5;
    bin->nconsts = rd16(bytes, &pos);
    if (bin->nconsts > MAX_CONSTS) return -3;
    static char param_store[MAX_CONSTS][8][64];
    static int param_counts[MAX_CONSTS];
    for (int i = 0; i < bin->nconsts; i++) {
        int clen = rd16(bytes, &pos);
        char json[512];
        if (clen > 511) return -4;
        memcpy(json, bytes + pos, clen); json[clen] = 0; pos += clen;
        parse_const_json(json, &bin->consts[i], param_store[i], &param_counts[i]);
    }
    bin->nfns = rd16(bytes, &pos);
    if (bin->nfns > MAX_FNS) return -5;
    for (int f = 0; f < bin->nfns; f++) {
        int name_idx = rd16(bytes, &pos);
        int params_idx = rd16(bytes, &pos);
        bin->fn_offset[f] = (int)rd32(bytes, &pos);
        bin->fn_len[f] = (int)rd32(bytes, &pos);
        strncpy(bin->fn_names[f], bin->consts[name_idx].str, 63);
        bin->fn_nparams[f] = param_counts[params_idx];
        for (int p = 0; p < bin->fn_nparams[f]; p++)
            strncpy(bin->fn_params[f][p], param_store[params_idx][p], 63);
    }
    bin->main_offset = (int)rd32(bytes, &pos);
    bin->main_len = (int)rd32(bytes, &pos);
    return 0;
}

/* ---------- VM ---------- */
#define MAX_VARS 256
#define MAX_STACK 1024
typedef struct { char name[64]; Value v; } Var;
typedef struct {
    Binary *bin;
    RodinCore *core;
    Var vars[MAX_VARS]; int nvars;
    Var snapshots[16][MAX_VARS]; int snap_nvars[16]; int nsnap;
    long steps;
} VM;
static Value *var_find(VM *vm, Var *scope, int nscope, const char *name) {
    for (int i = 0; i < nscope; i++) if (strcmp(scope[i].name, name) == 0) return &scope[i].v;
    for (int i = 0; i < vm->nvars; i++) if (strcmp(vm->vars[i].name, name) == 0) return &vm->vars[i].v;
    return NULL;
}
static void var_set(VM *vm, Var *scope, int *nscope, const char *name, Value v) {
    Value *existing = var_find(vm, scope, *nscope, name);
    if (existing) { *existing = v; return; }
    if (*nscope < MAX_VARS) {
        strncpy(scope[*nscope].name, name, 63);
        scope[*nscope].v = v;
        (*nscope)++;
    }
}
static Value host_call(VM *vm, const char *name, Value *args, int argc) {
    (void)vm;
    if (strcmp(name, "fib") == 0) {
        long n = argc ? (long)args[0].num : 0, a = 0, b = 1;
        for (long i = 0; i < n; i++) { long t = a + b; a = b; b = t; }
        return vnum(a);
    }
    if (strcmp(name, "root") == 0) {
        long n = argc ? labs((long)args[0].num) : 0;
        return vnum(n == 0 ? 0 : ((n - 1) % 9) + 1);
    }
    if (strcmp(name, "vortex") == 0 || strcmp(name, "circuit") == 0) return vstr("1-2-4-8-7-5");
    if (strcmp(name, "keeper") == 0) return vnum(9);
    if (strcmp(name, "sequence") == 0) return vstr("lattice -> quiet -> light -> image -> window -> return");
    if (strcmp(name, "travel") == 0) {
        char buf[256];
        snprintf(buf, sizeof(buf), "lattice -> quiet -> light -> image -> window -> %lld -> return",
                 argc ? (long long)args[0].num : 0);
        return vstr(buf);
    }
    fprintf(stderr, "VM: unknown host call %s\n", name);
    return vnull();
}
static Value vm_exec(VM *vm, int offset, int length, Var *scope, int nscope_in, int *halted);
static Value vm_exec(VM *vm, int offset, int length, Var *scope, int nscope_in, int *halted) {
    Binary *bin = vm->bin;
    const uint8_t *code = bin->bytes;
    int pc = offset, end = offset + length, nscope = nscope_in;
    Value stack[MAX_STACK]; int sp = 0;
    *halted = 0;
    while (pc < end) {
        if (++vm->steps > 5000000) { fprintf(stderr, "VM step limit\n"); *halted = 1; return vnull(); }
        uint8_t op = code[pc++];
        Value a, b;
        switch (op) {
            case OP_HALT: *halted = 1; return vnull();
            case OP_CONST: { size_t p = pc; int idx = rd16(code, &p); pc = (int)p; stack[sp++] = bin->consts[idx]; break; }
            case OP_LOAD_VAR: {
                size_t p = pc; int idx = rd16(code, &p); pc = (int)p;
                Value *v = var_find(vm, scope, nscope, bin->consts[idx].str);
                if (!v) { fprintf(stderr, "VM unknown name %s\n", bin->consts[idx].str); *halted = 1; return vnull(); }
                stack[sp++] = *v; break;
            }
            case OP_STORE_VAR: {
                size_t p = pc; int idx = rd16(code, &p); pc = (int)p;
                var_set(vm, scope, &nscope, bin->consts[idx].str, stack[--sp]); break;
            }
            case OP_POP: sp--; break;
            case OP_DUP: stack[sp] = stack[sp - 1]; sp++; break;
            case OP_SWAP: a = stack[--sp]; b = stack[--sp]; stack[sp++] = a; stack[sp++] = b; break;
            case OP_PRINT: vprint(stack[--sp]); break;
            case OP_ADD: b = stack[--sp]; a = stack[--sp];
                if (a.t == V_STR || b.t == V_STR) { char buf[512]; snprintf(buf, sizeof(buf), "%s%s", a.str, b.str); stack[sp++] = vstr(buf); }
                else stack[sp++] = vnum(a.num + b.num);
                break;
            case OP_SUB: b = stack[--sp]; a = stack[--sp]; stack[sp++] = vnum(a.num - b.num); break;
            case OP_MUL: b = stack[--sp]; a = stack[--sp]; stack[sp++] = vnum(a.num * b.num); break;
            case OP_DIV: b = stack[--sp]; a = stack[--sp]; stack[sp++] = vnum(a.num / b.num); break;
            case OP_MOD: b = stack[--sp]; a = stack[--sp]; stack[sp++] = vnum(fmod(a.num, b.num)); break;
            case OP_EQ: b = stack[--sp]; a = stack[--sp];
                stack[sp++] = vbool(a.t == V_STR && b.t == V_STR ? strcmp(a.str, b.str) == 0 : a.num == b.num); break;
            case OP_NE: b = stack[--sp]; a = stack[--sp];
                stack[sp++] = vbool(a.t == V_STR && b.t == V_STR ? strcmp(a.str, b.str) != 0 : a.num != b.num); break;
            case OP_LT: b = stack[--sp]; a = stack[--sp]; stack[sp++] = vbool(a.num < b.num); break;
            case OP_LE: b = stack[--sp]; a = stack[--sp]; stack[sp++] = vbool(a.num <= b.num); break;
            case OP_GT: b = stack[--sp]; a = stack[--sp]; stack[sp++] = vbool(a.num > b.num); break;
            case OP_GE: b = stack[--sp]; a = stack[--sp]; stack[sp++] = vbool(a.num >= b.num); break;
            case OP_AND: b = stack[--sp]; a = stack[--sp]; stack[sp++] = vbool(vtruthy(a) && vtruthy(b)); break;
            case OP_OR: b = stack[--sp]; a = stack[--sp]; stack[sp++] = vbool(vtruthy(a) || vtruthy(b)); break;
            case OP_NEG: stack[sp - 1] = vnum(-stack[sp - 1].num); break;
            case OP_NOT: stack[sp - 1] = vbool(!vtruthy(stack[sp - 1])); break;
            case OP_JUMP: { size_t p = pc; int target = (int)rd32(code, &p); pc = offset + target; break; }
            case OP_JUMP_IF_FALSE: { size_t p = pc; int target = (int)rd32(code, &p); pc = (int)p;
                if (!vtruthy(stack[--sp])) pc = offset + target;
                break; }
            case OP_CALL_HOST: {
                size_t p = pc; int idx = rd16(code, &p); pc = (int)p;
                int argc = code[pc++];
                Value args[16];
                for (int i = argc - 1; i >= 0; i--) args[i] = stack[--sp];
                stack[sp++] = host_call(vm, bin->consts[idx].str, args, argc);
                break;
            }
            case OP_CALL_USER: {
                size_t p = pc; int fn = rd16(code, &p); pc = (int)p;
                int argc = code[pc++];
                Value args[16];
                for (int i = argc - 1; i >= 0; i--) args[i] = stack[--sp];
                Var local[MAX_VARS]; int nlocal = 0;
                for (int i = 0; i < bin->fn_nparams[fn] && i < argc; i++)
                    var_set(vm, local, &nlocal, bin->fn_params[fn][i], args[i]);
                int h = 0;
                Value ret = vm_exec(vm, bin->fn_offset[fn], bin->fn_len[fn], local, nlocal, &h);
                stack[sp++] = ret;
                break;
            }
            case OP_RETURN: return sp ? stack[--sp] : vnull();
            case OP_SNAPSHOT:
                if (vm->nsnap < 16) {
                    memcpy(vm->snapshots[vm->nsnap], vm->vars, sizeof(Var) * vm->nvars);
                    vm->snap_nvars[vm->nsnap] = vm->nvars;
                    vm->nsnap++;
                }
                break;
            case OP_RESTORE:
                if (vm->nsnap > 0) {
                    memcpy(vm->vars, vm->snapshots[vm->nsnap - 1], sizeof(Var) * vm->snap_nvars[vm->nsnap - 1]);
                    vm->nvars = vm->snap_nvars[vm->nsnap - 1];
                }
                break;
            default:
                fprintf(stderr, "VM bad opcode 0x%02x\n", op);
                *halted = 1; return vnull();
        }
    }
    return vnull();
}
static int run_binary_file(RodinCore *core, const char *path) {
    FILE *f = fopen(path, "rb");
    if (!f) { fprintf(stderr, "cannot open %s\n", path); return 1; }
    fseek(f, 0, SEEK_END);
    long len = ftell(f);
    fseek(f, 0, SEEK_SET);
    uint8_t *bytes = malloc(len);
    if (fread(bytes, 1, len, f) != (size_t)len) { fclose(f); free(bytes); return 1; }
    fclose(f);
    Binary bin;
    if (parse_binary(bytes, len, &bin) != 0) { free(bytes); return 1; }
    VM vm; memset(&vm, 0, sizeof(vm));
    vm.bin = &bin; vm.core = core;
    int halted = 0;
    vm_exec(&vm, bin.main_offset, bin.main_len, vm.vars, 0, &halted);
    core->cpu_steps += vm.steps;
    core->regs[1] = (int)vm.steps;
    rodin_clock_tick(core, vm.steps);
    printf("[C VM on Rodin CPU: %ld steps, %ld bytes, keeper %d]\n", vm.steps, len, rodin_keeper_checksum(core));
    free(bytes);
    return 0;
}

/* ---------- photon kernels in C, dispatched on Rodin core ---------- */
static uint32_t rng_state = 42;
static double frand(void) {
    rng_state = rng_state * 1664525u + 1013904223u;
    return (rng_state >> 8) / 16777216.0;
}
static double gauss(void) {
    double u = frand(); if (u < 1e-12) u = 1e-12;
    return sqrt(-2 * log(u)) * cos(2 * 3.141592653589793 * frand());
}
static int poisson(double lambda) {
    if (lambda <= 0) return 0;
    if (lambda > 60) { int v = (int)lround(lambda + sqrt(lambda) * gauss()); return v < 0 ? 0 : v; }
    double L = exp(-lambda), p = 1; int k = 0;
    do { k++; p *= frand(); } while (p > L);
    return k - 1;
}

typedef struct { double *times; int start, end; } SpadCtx;
static void spad_tile(RodinCore *core, int tile, int sector, int flip, void *ctx) {
    (void)core; (void)tile; (void)sector; (void)flip;
    SpadCtx *c = ctx;
    for (int i = c->start; i < c->end; i++) {
        if (frand() < 0.12) c->times[i] = frand() * 100;
        else {
            double t = 40 + 0.35 * gauss();
            t = fmod(t, 100); if (t < 0) t += 100;
            c->times[i] = t;
        }
    }
}
static void kernel_spad(RodinCore *core) {
    int n = 6000;
    double *times = malloc(sizeof(double) * n);
    rng_state = 42;
    SpadCtx ctx = {times, 0, n};
    /* tiles share rng sequentially: dispatch in circuit order, work split by range */
    for (int tile = 0; tile < 6; tile++) {
        SpadCtx part = {times, tile * n / 6, (tile + 1) * n / 6};
        (void)ctx;
        rodin_gpu_dispatch(core, "spad", 1, spad_tile, &part);
    }
    int hist[50] = {0}, gated = 0;
    for (int i = 0; i < n; i++) {
        int b = (int)(times[i] / 2);
        if (b >= 0 && b < 50) hist[b]++;
        if (times[i] >= 38.5 && times[i] <= 41.5) gated++;
    }
    int peak = 0;
    for (int i = 0; i < 50; i++) if (hist[i] > hist[peak]) peak = i;
    printf("SPAD C: %d photons, histogram peak %dns, gated 38.5-41.5ns %d (%.0f%%)\n",
           n, peak * 2, gated, 100.0 * gated / n);
    free(times);
}

#define IMG 160
static float phantom[IMG * IMG], noisy_img[IMG * IMG], denoised_img[IMG * IMG];
static void make_phantom(void) {
    for (int y = 0; y < IMG; y++) for (int x = 0; x < IMG; x++) {
        double nx = (double)x / IMG - 0.5, ny = (double)y / IMG - 0.5, v = 0.12;
        if (nx * nx / 0.16 + ny * ny / 0.10 < 1) v = 0.45;
        if ((nx + 0.18) * (nx + 0.18) + (ny - 0.05) * (ny - 0.05) < 0.012) v = 0.85;
        if ((nx - 0.20) * (nx - 0.20) + (ny + 0.10) * (ny + 0.10) < 0.02) v = 0.25;
        if (fabs(nx) < 0.012 && fabs(ny) < 0.30) v = 0.95;
        phantom[y * IMG + x] = (float)v;
    }
}
typedef struct { int y0, y1; } BandCtx;
static void bilateral_tile(RodinCore *core, int tile, int sector, int flip, void *ctx) {
    (void)core; (void)tile; (void)sector; (void)flip;
    BandCtx *c = ctx;
    for (int y = c->y0; y < c->y1; y++) for (int x = 0; x < IMG; x++) {
        float center = noisy_img[y * IMG + x];
        double sum = 0, wsum = 0;
        for (int dy = -2; dy <= 2; dy++) for (int dx = -2; dx <= 2; dx++) {
            int xx = x + dx < 0 ? 0 : x + dx >= IMG ? IMG - 1 : x + dx;
            int yy = y + dy < 0 ? 0 : y + dy >= IMG ? IMG - 1 : y + dy;
            float v = noisy_img[yy * IMG + xx];
            double w = exp(-(dx * dx + dy * dy) / (2 * 1.6 * 1.6) -
                           ((v - center) * (v - center)) / (2 * 0.12 * 0.12));
            sum += w * v; wsum += w;
        }
        denoised_img[y * IMG + x] = (float)(sum / wsum);
    }
}
static double psnr(const float *a, const float *b, int n) {
    double mse = 0;
    for (int i = 0; i < n; i++) { double d = a[i] - b[i]; mse += d * d; }
    mse /= n;
    return mse == 0 ? 99 : 10 * log10(1 / mse);
}
static double kernel_denoise(RodinCore *core, int quiet) {
    make_phantom();
    rng_state = 99;
    for (int i = 0; i < IMG * IMG; i++) noisy_img[i] = phantom[i] + (float)(0.09 * gauss());
    struct timespec t0, t1;
    clock_gettime(CLOCK_MONOTONIC, &t0);
    for (int pass = 0; pass < 2; pass++) {
        for (int tile = 0; tile < 6; tile++) {
            BandCtx band = {tile * IMG / 6, (tile + 1) * IMG / 6};
            rodin_gpu_dispatch(core, "denoise", 1, bilateral_tile, &band);
        }
        memcpy(noisy_img, denoised_img, sizeof(noisy_img));
    }
    clock_gettime(CLOCK_MONOTONIC, &t1);
    double ms = (t1.tv_sec - t0.tv_sec) * 1000.0 + (t1.tv_nsec - t0.tv_nsec) / 1e6;
    if (!quiet)
        printf("Denoise C: %dx%d bilateral x2, PSNR denoised %.1f dB, %.1f ms\n",
               IMG, IMG, psnr(phantom, denoised_img, IMG * IMG), ms);
    return ms;
}

static void kernel_sources_gamma(RodinCore *core) {
    /* source detection: 128x128 star field, local maxima + aperture flux */
    enum { W = 128 };
    static float img[W * W];
    rng_state = 5;
    for (int i = 0; i < W * W; i++) img[i] = 0.05f + (float)(0.015 * gauss());
    double truth[14][2];
    for (int s = 0; s < 14; s++) {
        double cx = 6 + frand() * (W - 12), cy = 6 + frand() * (W - 12);
        double amp = 0.35 + frand() * 0.6, sig = 1.1 + frand() * 0.9;
        truth[s][0] = cx; truth[s][1] = cy;
        for (int y = (int)cy - 8; y < cy + 9; y++) for (int x = (int)cx - 8; x < cx + 9; x++) {
            if (x < 0 || y < 0 || x >= W || y >= W) continue;
            double dx = x - cx, dy = y - cy;
            img[y * W + x] += (float)(amp * exp(-(dx * dx + dy * dy) / (2 * sig * sig)));
        }
    }
    rodin_gpu_dispatch(core, "photometry", 6, NULL, NULL);
    int detected = 0; double brightest = 0;
    for (int y = 2; y < W - 2; y++) for (int x = 2; x < W - 2; x++) {
        float v = img[y * W + x];
        if (v < 0.25) continue;
        int is_max = 1;
        for (int dy = -2; dy <= 2 && is_max; dy++) for (int dx = -2; dx <= 2; dx++) {
            if (!dx && !dy) continue;
            if (img[(y + dy) * W + x + dx] > v) is_max = 0;
        }
        if (is_max) {
            detected++;
            double flux = 0;
            for (int dy = -4; dy <= 4; dy++) for (int dx = -4; dx <= 4; dx++)
                if (dx * dx + dy * dy <= 16) flux += img[(y + dy) * W + x + dx] - 0.05;
            if (flux > brightest) brightest = flux;
        }
    }
    printf("Sources C: %d detected (14 planted, first at %.0f,%.0f), brightest aperture flux %.2f\n", detected, truth[0][0], truth[0][1], brightest);
    /* gamma spectrum */
    rodin_gpu_dispatch(core, "gamma", 6, NULL, NULL);
    rng_state = 11;
    int spec[60] = {0};
    double lines[3] = {511, 1275, 2223};
    for (int i = 0; i < 9000; i++) {
        double e = frand() < 0.45 ? lines[(int)(frand() * 3)] + 18 * gauss()
                                  : 100 + pow(frand(), 2.2) * 2900;
        int b = (int)(e / 50);
        if (b >= 0 && b < 60) spec[b]++;
    }
    printf("Gamma C: spectrum peaks near");
    for (int i = 1; i < 59; i++)
        if (spec[i] >= spec[i - 1] && spec[i] >= spec[i + 1] && spec[i] > 250)
            printf(" %dkeV", i * 50 + 25);
    printf("\n");
}

#define CTN 64
static float ct_phantom[CTN * CTN], ct_sino[60][CTN], ct_recon[CTN * CTN];
typedef struct { int a0, a1; } AngleCtx;
static void radon_tile(RodinCore *core, int tile, int sector, int flip, void *ctx) {
    (void)core; (void)tile; (void)sector; (void)flip;
    AngleCtx *c = ctx;
    int half = CTN / 2;
    for (int a = c->a0; a < c->a1; a++) {
        double th = 3.141592653589793 * a / 60, co = cos(th), si = sin(th);
        for (int s = 0; s < CTN; s++) {
            double t = s - half, sum = 0;
            for (int k = 0; k < CTN; k++) {
                double u = k - half;
                int x = (int)lround(t * co - u * si + half);
                int y = (int)lround(t * si + u * co + half);
                if (x >= 0 && x < CTN && y >= 0 && y < CTN) sum += ct_phantom[y * CTN + x];
            }
            ct_sino[a][s] = (float)(sum / CTN);
        }
    }
}
static double kernel_ct(RodinCore *core, int quiet) {
    double blobs[5][4] = {{0,0,0.42,0.35},{-0.18,0.08,0.13,0.85},{0.20,-0.12,0.10,0.05},
                          {0.05,0.24,0.07,0.95},{-0.28,-0.25,0.06,0.65}};
    for (int y = 0; y < CTN; y++) for (int x = 0; x < CTN; x++) {
        double nx = (double)x / CTN * 2 - 1, ny = (double)y / CTN * 2 - 1, v = 0;
        for (int b = 0; b < 5; b++) {
            double dx = nx - blobs[b][0], dy = ny - blobs[b][1];
            if (dx * dx + dy * dy < blobs[b][2] * blobs[b][2] && blobs[b][3] > v) v = blobs[b][3];
        }
        ct_phantom[y * CTN + x] = (float)v;
    }
    struct timespec t0, t1;
    clock_gettime(CLOCK_MONOTONIC, &t0);
    for (int tile = 0; tile < 6; tile++) {
        AngleCtx ac = {tile * 10, (tile + 1) * 10};
        rodin_gpu_dispatch(core, "micro-ct-radon", 1, radon_tile, &ac);
    }
    /* FBP with ramp-ish filter */
    static float filt[60][CTN];
    for (int a = 0; a < 60; a++) for (int s = 0; s < CTN; s++) {
        float l = ct_sino[a][s > 0 ? s - 1 : 0], c = ct_sino[a][s], r = ct_sino[a][s < CTN - 1 ? s + 1 : CTN - 1];
        filt[a][s] = 2 * c - l - r + 0.25f * c;
    }
    rodin_gpu_dispatch(core, "micro-ct-fbp", 6, NULL, NULL);
    int half = CTN / 2;
    double mn = 1e30, mx = -1e30;
    for (int y = 0; y < CTN; y++) for (int x = 0; x < CTN; x++) {
        double sum = 0;
        for (int a = 0; a < 60; a++) {
            double th = 3.141592653589793 * a / 60;
            int s = (int)lround((x - half) * cos(th) + (y - half) * sin(th) + half);
            if (s >= 0 && s < CTN) sum += filt[a][s];
        }
        ct_recon[y * CTN + x] = (float)(sum * 3.141592653589793 / 60);
        if (ct_recon[y * CTN + x] < mn) mn = ct_recon[y * CTN + x];
        if (ct_recon[y * CTN + x] > mx) mx = ct_recon[y * CTN + x];
    }
    for (int i = 0; i < CTN * CTN; i++) ct_recon[i] = (float)((ct_recon[i] - mn) / (mx - mn));
    clock_gettime(CLOCK_MONOTONIC, &t1);
    double ms = (t1.tv_sec - t0.tv_sec) * 1000.0 + (t1.tv_nsec - t0.tv_nsec) / 1e6;
    double mp = 0, mr = 0;
    for (int i = 0; i < CTN * CTN; i++) { mp += ct_phantom[i]; mr += ct_recon[i]; }
    mp /= CTN * CTN; mr /= CTN * CTN;
    double cov = 0, vp = 0, vr = 0;
    for (int i = 0; i < CTN * CTN; i++) {
        double dp = ct_phantom[i] - mp, dr = ct_recon[i] - mr;
        cov += dp * dr; vp += dp * dp; vr += dr * dr;
    }
    if (!quiet)
        printf("Micro-CT C: 64x64, 60 angles, FBP correlation %.3f, %.1f ms\n",
               cov / sqrt(vp * vr), ms);
    return ms;
}

static void kernel_ppm(RodinCore *core) {
    rodin_gpu_dispatch(core, "deep-space-ppm", 6, NULL, NULL);
    const char *text = "BLACK STAR";
    rng_state = 23;
    char out[64] = {0};
    int bit_errors = 0, total_bits = 0;
    for (int ci = 0; text[ci]; ci++) {
        int byte = text[ci], decoded = 0;
        for (int sym = 0; sym < 2; sym++) {
            int sent = (byte >> (4 - sym * 4)) & 15;
            int best = 0, best_val = -1;
            for (int slot = 0; slot < 16; slot++) {
                int c = poisson(0.15 + (slot == sent ? 14 : 0));
                if (c > best_val) { best_val = c; best = slot; }
            }
            decoded = (decoded << 4) | best;
        }
        out[ci] = (decoded >= 32 && decoded < 127) ? (char)decoded : '.';
        int diff = byte ^ decoded;
        while (diff) { bit_errors += diff & 1; diff >>= 1; }
        total_bits += 8;
    }
    printf("Deep-space PPM C: rx \"%s\" BER %.3f at 14 photons/pulse\n",
           out, total_bits ? (double)bit_errors / total_bits : 0);
}

int main(int argc, char **argv) {
    RodinCore core;
    rodin_init(&core, "rodin-disk.bin");
    const char *mode = argc > 1 ? argv[1] : "demo";
    if (strcmp(mode, "boot") == 0) {
        return rodin_boot(&core) ? 0 : 1;
    }
    if (strcmp(mode, "run") == 0) {
        if (argc < 3) { fprintf(stderr, "usage: maat run file.maat.bin\n"); return 1; }
        rodin_boot(&core);
        return run_binary_file(&core, argv[2]);
    }
    if (strcmp(mode, "photon") == 0 || strcmp(mode, "demo") == 0) {
        rodin_boot(&core);
        kernel_spad(&core);
        kernel_denoise(&core, 0);
        kernel_sources_gamma(&core);
        kernel_ct(&core, 0);
        kernel_ppm(&core);
        printf("Rodin C core: gpu ops %ld, kernels %ld, clock %ld cycles, keeper %d, %.1fW model\n",
               core.gpu_ops, core.gpu_kernels, core.clock_cycles, core.keeper, core.power_watts);
        return 0;
    }
    if (strcmp(mode, "bench") == 0) {
        rodin_boot(&core);
        double best_denoise = 1e30, best_ct = 1e30;
        for (int i = 0; i < 5; i++) {
            double d = kernel_denoise(&core, 1);
            if (d < best_denoise) best_denoise = d;
            double c = kernel_ct(&core, 1);
            if (c < best_ct) best_ct = c;
        }
        printf("BENCH denoise_ms=%.2f ct_ms=%.2f\n", best_denoise, best_ct);
        return 0;
    }
    fprintf(stderr, "usage: maat [boot|run file.maat.bin|photon|bench|demo]\n");
    return 1;
}
