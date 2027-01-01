/* MAAT FFI interop — C bridge implementation. See maat-ffi.h.
   Allowlist-only dispatch, dlopen/dlsym for libm sqrt/pow/sin and for the
   custom symbols (main program), tagged-value marshalling for
   int/float/string/array/struct, verdict errors instead of crashes.
   No shell: no system(), popen() or exec anywhere in this file. */
#define _POSIX_C_SOURCE 200809L

#include "maat-ffi.h"

#include <dlfcn.h>
#include <math.h>
#include <stdarg.h>
#include <stdio.h>
#include <string.h>

/* ------------------------------------------------------------------ */
/* Custom C functions (the "your own library" side of the bridge).     */
/* ------------------------------------------------------------------ */

int64_t maat_custom_add_int(int64_t a, int64_t b) { return a + b; }

const char *maat_custom_greet(const char *name) {
    static _Thread_local char buf[160];
    snprintf(buf, sizeof buf, "maat:%s:%d", name, MAAT_FFI_KEEPER);
    return buf;
}

double maat_custom_sum_array(const double *items, size_t len) {
    double total = 0.0;
    for (size_t i = 0; i < len; i++) total += items[i];
    return total;
}

double maat_custom_point_score(MaatPoint p) {
    return sqrt(p.x * p.x + p.y * p.y) + (double)p.keeper;
}

MaatPoint maat_custom_make_point(double x, double y) {
    MaatPoint p;
    p.x = x;
    p.y = y;
    p.keeper = MAAT_FFI_KEEPER;
    return p;
}

/* ------------------------------------------------------------------ */
/* Constructors and names.                                             */
/* ------------------------------------------------------------------ */

MaatValue maat_void(void) { MaatValue v; v.type = MAAT_TYPE_VOID; v.as.i = 0; return v; }
MaatValue maat_int(int64_t x) { MaatValue v; v.type = MAAT_TYPE_INT; v.as.i = x; return v; }
MaatValue maat_float(double x) { MaatValue v; v.type = MAAT_TYPE_FLOAT; v.as.f = x; return v; }
MaatValue maat_string(const char *x) { MaatValue v; v.type = MAAT_TYPE_STRING; v.as.s = x; return v; }
MaatValue maat_array(const MaatValue *items, size_t len) {
    MaatValue v; v.type = MAAT_TYPE_ARRAY; v.as.array.items = items; v.as.array.len = len; return v;
}
MaatValue maat_struct(const MaatField *fields, size_t len) {
    MaatValue v; v.type = MAAT_TYPE_STRUCT; v.as.record.fields = fields; v.as.record.len = len; return v;
}

const char *maat_type_name(MaatType t) {
    switch (t) {
        case MAAT_TYPE_VOID: return "void";
        case MAAT_TYPE_INT: return "int";
        case MAAT_TYPE_FLOAT: return "float";
        case MAAT_TYPE_STRING: return "string";
        case MAAT_TYPE_ARRAY: return "array";
        case MAAT_TYPE_STRUCT: return "struct";
    }
    return "unknown";
}

const char *maat_verdict_name(MaatVerdict v) {
    switch (v) {
        case MAAT_VERDICT_PROVEN: return "proven";
        case MAAT_VERDICT_DOCUMENTED: return "documented";
        case MAAT_VERDICT_PROBABLE: return "probable";
        case MAAT_VERDICT_UNPROVEN: return "unproven";
        case MAAT_VERDICT_CONTRADICTED: return "contradicted";
        case MAAT_VERDICT_UNFALSIFIABLE: return "unfalsifiable";
    }
    return "unknown";
}

const char *maat_ffi_code_name(MaatFfiCode c) {
    switch (c) {
        case MAAT_FFI_OK: return "OK";
        case MAAT_FFI_MISSING_SYMBOL: return "MISSING_SYMBOL";
        case MAAT_FFI_BAD_TYPE: return "BAD_TYPE";
        case MAAT_FFI_BAD_ARITY: return "BAD_ARITY";
        case MAAT_FFI_NOT_ALLOWLISTED: return "NOT_ALLOWLISTED";
        case MAAT_FFI_DOMAIN: return "DOMAIN";
        case MAAT_FFI_LIMIT: return "LIMIT";
        case MAAT_FFI_LIB_NOT_FOUND: return "LIB_NOT_FOUND";
    }
    return "UNKNOWN";
}

/* ------------------------------------------------------------------ */
/* Result helpers.                                                     */
/* ------------------------------------------------------------------ */

static MaatVerdict verdict_for(MaatFfiCode code) {
    if (code == MAAT_FFI_OK) return MAAT_VERDICT_PROVEN;
    if (code == MAAT_FFI_LIB_NOT_FOUND) return MAAT_VERDICT_UNFALSIFIABLE;
    return MAAT_VERDICT_CONTRADICTED;
}

static MaatFfiResult make_result(const char *symbol, MaatFfiCode code,
                                 const char *source, const char *fmt, ...) {
    MaatFfiResult r;
    memset(&r, 0, sizeof r);
    r.ok = (code == MAAT_FFI_OK);
    r.code = code;
    r.verdict = verdict_for(code);
    r.value = maat_void();
    snprintf(r.symbol, sizeof r.symbol, "%s", symbol ? symbol : "(null)");
    snprintf(r.source, sizeof r.source, "%s", source ? source : "none");
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(r.message, sizeof r.message, fmt, ap);
    va_end(ap);
    return r;
}

/* ------------------------------------------------------------------ */
/* Marshalling: MaatValue -> C, with strict type checks.               */
/* An INT promotes to FLOAT; nothing else converts implicitly.         */
/* ------------------------------------------------------------------ */

static int as_double(const MaatValue *v, double *out) {
    if (v->type == MAAT_TYPE_FLOAT && isfinite(v->as.f)) { *out = v->as.f; return 1; }
    if (v->type == MAAT_TYPE_INT) { *out = (double)v->as.i; return 1; }
    return 0;
}

static int as_int(const MaatValue *v, int64_t *out) {
    if (v->type == MAAT_TYPE_INT) { *out = v->as.i; return 1; }
    return 0;
}

static int as_string(const MaatValue *v, const char **out) {
    if (v->type == MAAT_TYPE_STRING && v->as.s) { *out = v->as.s; return 1; }
    return 0;
}

/* struct { x: float, y: float, keeper: int } -> MaatPoint.
   Missing field, extra field, wrong field type, or keeper != 9 refuses. */
static int as_point(const MaatValue *v, MaatPoint *out, char *why, size_t why_len) {
    if (v->type != MAAT_TYPE_STRUCT) {
        snprintf(why, why_len, "expected struct, got %s", maat_type_name(v->type));
        return 0;
    }
    if (v->as.record.len > MAAT_FFI_MAX_FIELDS) {
        snprintf(why, why_len, "struct has %zu fields, limit is %d",
                 v->as.record.len, MAAT_FFI_MAX_FIELDS);
        return 0;
    }
    int have_x = 0, have_y = 0, have_keeper = 0;
    for (size_t i = 0; i < v->as.record.len; i++) {
        const MaatField *f = &v->as.record.fields[i];
        if (!f->name) { snprintf(why, why_len, "struct field %zu has no name", i); return 0; }
        if (strcmp(f->name, "x") == 0 && as_double(&f->value, &out->x)) have_x = 1;
        else if (strcmp(f->name, "y") == 0 && as_double(&f->value, &out->y)) have_y = 1;
        else if (strcmp(f->name, "keeper") == 0 && as_int(&f->value, &out->keeper)) have_keeper = 1;
        else {
            snprintf(why, why_len, "struct field \"%s\" is not x:float, y:float or keeper:int (got %s)",
                     f->name, maat_type_name(f->value.type));
            return 0;
        }
    }
    if (!have_x || !have_y || !have_keeper) {
        snprintf(why, why_len, "struct needs x, y and keeper fields (have x=%d y=%d keeper=%d)",
                 have_x, have_y, have_keeper);
        return 0;
    }
    if (out->keeper != MAAT_FFI_KEEPER) {
        snprintf(why, why_len, "keeper field is %lld, must be %d",
                 (long long)out->keeper, MAAT_FFI_KEEPER);
        return 0;
    }
    return 1;
}

/* ------------------------------------------------------------------ */
/* Allowlist: the only symbols maat_ffi_call will ever dispatch.       */
/* ------------------------------------------------------------------ */

typedef enum {
    SIG_FLOAT1,        /* double f(double)              sqrt, sin */
    SIG_FLOAT2,        /* double f(double, double)      pow */
    SIG_ADD_INT,       /* int64_t f(int64_t, int64_t) */
    SIG_GREET,         /* const char *f(const char *) */
    SIG_SUM_ARRAY,     /* double f(const double *, size_t) */
    SIG_POINT_SCORE,   /* double f(MaatPoint) */
    SIG_MAKE_POINT,    /* MaatPoint f(double, double) */
    SIG_CIRCUIT        /* no args -> array [1 2 4 8 7 5] */
} SigKind;

typedef struct {
    const char *name;
    const char *signature;
    const char *origin; /* "libm" or "custom" */
    SigKind kind;
    size_t arity;
} SymbolSpec;

static const SymbolSpec SYMBOLS[] = {
    { "sqrt",                   "float -> float",              "libm",   SIG_FLOAT1,      1 },
    { "pow",                    "float, float -> float",       "libm",   SIG_FLOAT2,      2 },
    { "sin",                    "float -> float",              "libm",   SIG_FLOAT1,      1 },
    { "maat_custom_add_int",    "int, int -> int",             "custom", SIG_ADD_INT,     2 },
    { "maat_custom_greet",      "string -> string",            "custom", SIG_GREET,       1 },
    { "maat_custom_sum_array",  "float[] -> float",            "custom", SIG_SUM_ARRAY,   1 },
    { "maat_custom_point_score","struct{x,y,keeper} -> float", "custom", SIG_POINT_SCORE, 1 },
    { "maat_custom_make_point", "float, float -> struct{x,y,keeper}", "custom", SIG_MAKE_POINT, 2 },
    { "maat_custom_circuit",    "void -> int[]",               "custom", SIG_CIRCUIT,     0 },
};
static const size_t SYMBOL_COUNT = sizeof SYMBOLS / sizeof SYMBOLS[0];

size_t maat_ffi_symbol_count(void) { return SYMBOL_COUNT; }
const char *maat_ffi_symbol_name(size_t i) { return i < SYMBOL_COUNT ? SYMBOLS[i].name : NULL; }
const char *maat_ffi_symbol_signature(size_t i) { return i < SYMBOL_COUNT ? SYMBOLS[i].signature : NULL; }
const char *maat_ffi_symbol_origin(size_t i) { return i < SYMBOL_COUNT ? SYMBOLS[i].origin : NULL; }

static const SymbolSpec *find_symbol(const char *name) {
    for (size_t i = 0; i < SYMBOL_COUNT; i++)
        if (strcmp(SYMBOLS[i].name, name) == 0) return &SYMBOLS[i];
    return NULL;
}

/* ------------------------------------------------------------------ */
/* dlopen/dlsym, allowlisted libraries only.                           */
/* ------------------------------------------------------------------ */

static int valid_symbol_name(const char *s) {
    if (!s || !*s) return 0;
    size_t n = strlen(s);
    if (n > 63) return 0;
    for (size_t i = 0; i < n; i++) {
        char c = s[i];
        int alpha = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || c == '_';
        int digit = (c >= '0' && c <= '9');
        if (!(alpha || (digit && i > 0))) return 0;
    }
    return 1;
}

static void *open_library(const char *library) {
    if (!library || strcmp(library, "main") == 0) return dlopen(NULL, RTLD_NOW);
    if (strcmp(library, "libm") == 0) {
        void *h = dlopen("libm.so.6", RTLD_NOW);
        if (!h) h = dlopen("libm.so", RTLD_NOW);
        return h;
    }
    return NULL;
}

void *maat_ffi_lookup(const char *library, const char *symbol, MaatFfiResult *out) {
    const char *lib = library ? library : "main";
    if (strcmp(lib, "libm") != 0 && strcmp(lib, "main") != 0) {
        if (out) *out = make_result(symbol, MAAT_FFI_NOT_ALLOWLISTED, "none",
            "library \"%s\" is not allowlisted (only \"libm\" and \"main\"); refused, nothing loaded", lib);
        return NULL;
    }
    if (!valid_symbol_name(symbol)) {
        if (out) *out = make_result(symbol, MAAT_FFI_BAD_TYPE, "none",
            "symbol name is not a plain C identifier; refused before lookup");
        return NULL;
    }
    void *handle = open_library(lib);
    if (!handle) {
        if (out) *out = make_result(symbol, MAAT_FFI_LIB_NOT_FOUND, "none",
            "dlopen(\"%s\") failed: %s", lib, dlerror() ? dlerror() : "unknown error");
        return NULL;
    }
    (void)dlerror(); /* clear stale error */
    void *addr = dlsym(handle, symbol);
    const char *err = dlerror();
    if (!addr || err) {
        if (out) *out = make_result(symbol, MAAT_FFI_MISSING_SYMBOL, "none",
            "dlsym(\"%s\", \"%s\") found no such symbol: %s",
            lib, symbol, err ? err : "null address");
        return NULL;
    }
    if (out) *out = make_result(symbol, MAAT_FFI_OK,
        strcmp(lib, "libm") == 0 ? "libm:dlsym" : "custom:dlsym",
        "resolved %s in %s via dlopen/dlsym at %p (lookup only, not called)",
        symbol, lib, addr);
    return addr;
}

/* Direct fallbacks for custom symbols when the host was not linked with
   -rdynamic (dlsym on the main program then cannot see them). The result
   source says "custom:direct" so the evidence is never overstated. */
static void *custom_direct(const char *name) {
    if (strcmp(name, "maat_custom_add_int") == 0) return (void *)maat_custom_add_int;
    if (strcmp(name, "maat_custom_greet") == 0) return (void *)maat_custom_greet;
    if (strcmp(name, "maat_custom_sum_array") == 0) return (void *)maat_custom_sum_array;
    if (strcmp(name, "maat_custom_point_score") == 0) return (void *)maat_custom_point_score;
    if (strcmp(name, "maat_custom_make_point") == 0) return (void *)maat_custom_make_point;
    return NULL; /* maat_custom_circuit is bridge-built, no C symbol needed */
}

/* ------------------------------------------------------------------ */
/* The bridge call.                                                    */
/* ------------------------------------------------------------------ */

typedef double (*FnFloat1)(double);
typedef double (*FnFloat2)(double, double);
typedef int64_t (*FnAddInt)(int64_t, int64_t);
typedef const char *(*FnGreet)(const char *);
typedef double (*FnSumArray)(const double *, size_t);
typedef double (*FnPointScore)(MaatPoint);
typedef MaatPoint (*FnMakePoint)(double, double);

MaatFfiResult maat_ffi_call(const char *symbol, const MaatValue *args, size_t argc) {
    if (!valid_symbol_name(symbol))
        return make_result(symbol, MAAT_FFI_BAD_TYPE, "none",
            "symbol name is not a plain C identifier; refused before lookup");
    const SymbolSpec *spec = find_symbol(symbol);
    if (!spec)
        return make_result(symbol, MAAT_FFI_NOT_ALLOWLISTED, "none",
            "\"%s\" is not on the FFI allowlist; refused, nothing looked up or called", symbol);
    if (argc > MAAT_FFI_MAX_ARGS)
        return make_result(symbol, MAAT_FFI_LIMIT, "none",
            "%zu arguments exceeds the limit of %d", argc, MAAT_FFI_MAX_ARGS);
    if (argc != spec->arity)
        return make_result(symbol, MAAT_FFI_BAD_ARITY, "none",
            "%s takes %zu argument(s) (%s), got %zu",
            symbol, spec->arity, spec->signature, argc);
    if (argc > 0 && !args)
        return make_result(symbol, MAAT_FFI_BAD_TYPE, "none", "args is NULL but argc is %zu", argc);

    /* Resolve the real function address. */
    void *addr = NULL;
    const char *source = "none";
    if (spec->kind != SIG_CIRCUIT) {
        MaatFfiResult look;
        addr = maat_ffi_lookup(spec->origin[0] == 'l' ? "libm" : "main", symbol, &look);
        if (addr) {
            source = spec->origin[0] == 'l' ? "libm:dlsym" : "custom:dlsym";
        } else if (spec->origin[0] == 'c' && (addr = custom_direct(symbol)) != NULL) {
            source = "custom:direct"; /* host not linked -rdynamic */
        } else {
            return look; /* MISSING_SYMBOL / LIB_NOT_FOUND verdict */
        }
    } else {
        source = "custom:direct";
    }

    MaatFfiResult r;
    double a = 0.0, b = 0.0;
    switch (spec->kind) {
        case SIG_FLOAT1:
            if (!as_double(&args[0], &a))
                return make_result(symbol, MAAT_FFI_BAD_TYPE, source,
                    "%s wants float, got %s", symbol, maat_type_name(args[0].type));
            r = make_result(symbol, MAAT_FFI_OK, source, "%s(%g) via %s", symbol, a, source);
            r.value = maat_float(((FnFloat1)addr)(a));
            break;
        case SIG_FLOAT2:
            if (!as_double(&args[0], &a) || !as_double(&args[1], &b))
                return make_result(symbol, MAAT_FFI_BAD_TYPE, source,
                    "%s wants float, float; got %s, %s", symbol,
                    maat_type_name(args[0].type), maat_type_name(args[1].type));
            r = make_result(symbol, MAAT_FFI_OK, source, "%s(%g, %g) via %s", symbol, a, b, source);
            r.value = maat_float(((FnFloat2)addr)(a, b));
            break;
        case SIG_ADD_INT: {
            int64_t x = 0, y = 0;
            if (!as_int(&args[0], &x) || !as_int(&args[1], &y))
                return make_result(symbol, MAAT_FFI_BAD_TYPE, source,
                    "%s wants int, int; got %s, %s (float does not narrow to int)",
                    symbol, maat_type_name(args[0].type), maat_type_name(args[1].type));
            r = make_result(symbol, MAAT_FFI_OK, source, "%s(%lld, %lld) via %s",
                            symbol, (long long)x, (long long)y, source);
            r.value = maat_int(((FnAddInt)addr)(x, y));
            break;
        }
        case SIG_GREET: {
            const char *s = NULL;
            if (!as_string(&args[0], &s))
                return make_result(symbol, MAAT_FFI_BAD_TYPE, source,
                    "%s wants string, got %s", symbol, maat_type_name(args[0].type));
            if (strlen(s) > MAAT_FFI_MAX_STRING)
                return make_result(symbol, MAAT_FFI_LIMIT, source,
                    "string argument is %zu bytes, limit is %d", strlen(s), MAAT_FFI_MAX_STRING);
            r = make_result(symbol, MAAT_FFI_OK, source, "%s(\"%s\") via %s", symbol, s, source);
            r.value = maat_string(((FnGreet)addr)(s));
            break;
        }
        case SIG_SUM_ARRAY: {
            if (args[0].type != MAAT_TYPE_ARRAY)
                return make_result(symbol, MAAT_FFI_BAD_TYPE, source,
                    "%s wants float[], got %s", symbol, maat_type_name(args[0].type));
            if (args[0].as.array.len > MAAT_FFI_MAX_ARRAY)
                return make_result(symbol, MAAT_FFI_LIMIT, source,
                    "array has %zu items, limit is %d", args[0].as.array.len, MAAT_FFI_MAX_ARRAY);
            static _Thread_local double items[MAAT_FFI_MAX_ARRAY];
            for (size_t i = 0; i < args[0].as.array.len; i++) {
                if (!as_double(&args[0].as.array.items[i], &items[i]))
                    return make_result(symbol, MAAT_FFI_BAD_TYPE, source,
                        "array item %zu is %s, want float/int", i,
                        maat_type_name(args[0].as.array.items[i].type));
            }
            r = make_result(symbol, MAAT_FFI_OK, source, "%s(float[%zu]) via %s",
                            symbol, args[0].as.array.len, source);
            r.value = maat_float(((FnSumArray)addr)(items, args[0].as.array.len));
            break;
        }
        case SIG_POINT_SCORE: {
            MaatPoint p;
            char why[128];
            if (!as_point(&args[0], &p, why, sizeof why))
                return make_result(symbol, MAAT_FFI_BAD_TYPE, source, "%s: %s", symbol, why);
            r = make_result(symbol, MAAT_FFI_OK, source,
                            "%s(struct{x:%g, y:%g, keeper:%lld}) via %s",
                            symbol, p.x, p.y, (long long)p.keeper, source);
            r.value = maat_float(((FnPointScore)addr)(p));
            break;
        }
        case SIG_MAKE_POINT: {
            if (!as_double(&args[0], &a) || !as_double(&args[1], &b))
                return make_result(symbol, MAAT_FFI_BAD_TYPE, source,
                    "%s wants float, float; got %s, %s", symbol,
                    maat_type_name(args[0].type), maat_type_name(args[1].type));
            MaatPoint p = ((FnMakePoint)addr)(a, b);
            static _Thread_local MaatField fields[3];
            fields[0] = (MaatField){ "x", maat_float(p.x) };
            fields[1] = (MaatField){ "y", maat_float(p.y) };
            fields[2] = (MaatField){ "keeper", maat_int(p.keeper) };
            r = make_result(symbol, MAAT_FFI_OK, source, "%s(%g, %g) via %s", symbol, a, b, source);
            r.value = maat_struct(fields, 3);
            break;
        }
        case SIG_CIRCUIT: {
            static const MaatValue circuit[] = {
                { MAAT_TYPE_INT, { .i = 1 } }, { MAAT_TYPE_INT, { .i = 2 } },
                { MAAT_TYPE_INT, { .i = 4 } }, { MAAT_TYPE_INT, { .i = 8 } },
                { MAAT_TYPE_INT, { .i = 7 } }, { MAAT_TYPE_INT, { .i = 5 } },
            };
            r = make_result(symbol, MAAT_FFI_OK, source,
                            "vortex circuit 1-2-4-8-7-5, keeper %d", MAAT_FFI_KEEPER);
            r.value = maat_array(circuit, 6);
            break;
        }
        default:
            return make_result(symbol, MAAT_FFI_BAD_TYPE, source, "unknown signature kind");
    }

    /* A NaN float result is a domain error verdict, never a silent value. */
    if (r.value.type == MAAT_TYPE_FLOAT && isnan(r.value.as.f)) {
        MaatFfiResult e = make_result(symbol, MAAT_FFI_DOMAIN, source,
            "%s returned NaN (argument outside its domain); refused as a value", symbol);
        return e;
    }
    return r;
}

/* ------------------------------------------------------------------ */
/* Demo: real calls, real output, self-checked.                        */
/*   gcc -O2 -std=c11 -Wall -Wextra -rdynamic -o maat-ffi-demo \
 *       maat-ffi.c -lm -ldl && ./maat-ffi-demo                       */
/* ------------------------------------------------------------------ */

#ifndef MAAT_FFI_NO_MAIN
static int failures = 0;

static void show(const char *label, MaatFfiResult r) {
    printf("%-46s -> ", label);
    if (r.ok) {
        switch (r.value.type) {
            case MAAT_TYPE_INT: printf("%lld", (long long)r.value.as.i); break;
            case MAAT_TYPE_FLOAT: printf("%.6f", r.value.as.f); break;
            case MAAT_TYPE_STRING: printf("\"%s\"", r.value.as.s); break;
            case MAAT_TYPE_ARRAY: {
                printf("[");
                for (size_t i = 0; i < r.value.as.array.len; i++)
                    printf("%s%lld", i ? " " : "", (long long)r.value.as.array.items[i].as.i);
                printf("]");
                break;
            }
            case MAAT_TYPE_STRUCT: {
                printf("{");
                for (size_t i = 0; i < r.value.as.record.len; i++) {
                    const MaatField *f = &r.value.as.record.fields[i];
                    if (f->value.type == MAAT_TYPE_INT)
                        printf("%s%s:%lld", i ? ", " : "", f->name, (long long)f->value.as.i);
                    else
                        printf("%s%s:%g", i ? ", " : "", f->name, f->value.as.f);
                }
                printf("}");
                break;
            }
            default: printf("void"); break;
        }
    } else {
        printf("REFUSED %s", maat_ffi_code_name(r.code));
    }
    printf("  verdict=%s source=%s\n", maat_verdict_name(r.verdict), r.source);
    if (!r.ok) printf("    %s\n", r.message);
}

static void expect(const char *what, int cond) {
    if (!cond) { printf("DEMO CHECK FAILED: %s\n", what); failures++; }
}

int main(void) {
    printf("MAAT FFI C DEMO — allowlist bridge, dlopen/dlsym, keeper %d\n", MAAT_FFI_KEEPER);
    printf("allowlist (%zu symbols):\n", maat_ffi_symbol_count());
    for (size_t i = 0; i < maat_ffi_symbol_count(); i++)
        printf("  %-26s %-38s [%s]\n", maat_ffi_symbol_name(i),
               maat_ffi_symbol_signature(i), maat_ffi_symbol_origin(i));

    MaatValue a1[] = { maat_float(144.0) };
    MaatFfiResult r = maat_ffi_call("sqrt", a1, 1);
    show("sqrt(144) [libm]", r);
    expect("sqrt(144)==12", r.ok && r.value.as.f == 12.0);

    MaatValue a2[] = { maat_float(2.0), maat_int(10) }; /* int promotes to float */
    r = maat_ffi_call("pow", a2, 2);
    show("pow(2, 10) [libm, int promotes]", r);
    expect("pow(2,10)==1024", r.ok && r.value.as.f == 1024.0);

    MaatValue a3[] = { maat_float(1.5707963267948966) };
    r = maat_ffi_call("sin", a3, 1);
    show("sin(pi/2) [libm]", r);
    expect("sin(pi/2)==1", r.ok && fabs(r.value.as.f - 1.0) < 1e-12);

    MaatValue a4[] = { maat_int(40), maat_int(2) };
    r = maat_ffi_call("maat_custom_add_int", a4, 2);
    show("maat_custom_add_int(40, 2) [custom]", r);
    expect("add_int==42", r.ok && r.value.as.i == 42);

    MaatValue a5[] = { maat_string("keeper") };
    r = maat_ffi_call("maat_custom_greet", a5, 1);
    show("maat_custom_greet(\"keeper\") [custom]", r);
    expect("greet", r.ok && strcmp(r.value.as.s, "maat:keeper:9") == 0);

    MaatValue items[] = { maat_float(1.5), maat_int(2), maat_float(3.5), maat_int(3) };
    MaatValue a6[] = { maat_array(items, 4) };
    r = maat_ffi_call("maat_custom_sum_array", a6, 1);
    show("maat_custom_sum_array([1.5 2 3.5 3]) [custom]", r);
    expect("sum==10", r.ok && r.value.as.f == 10.0);

    MaatField pf[] = {
        { "x", maat_float(3.0) }, { "y", maat_float(4.0) }, { "keeper", maat_int(9) },
    };
    MaatValue a7[] = { maat_struct(pf, 3) };
    r = maat_ffi_call("maat_custom_point_score", a7, 1);
    show("maat_custom_point_score({x:3,y:4,keeper:9})", r);
    expect("point_score==14", r.ok && r.value.as.f == 14.0);

    MaatValue a8[] = { maat_float(3.0), maat_float(4.0) };
    r = maat_ffi_call("maat_custom_make_point", a8, 2);
    show("maat_custom_make_point(3, 4) [custom]", r);
    expect("make_point keeper", r.ok && r.value.as.record.len == 3 &&
           r.value.as.record.fields[2].value.as.i == 9);

    r = maat_ffi_call("maat_custom_circuit", NULL, 0);
    show("maat_custom_circuit() [custom]", r);
    expect("circuit", r.ok && r.value.as.array.len == 6 &&
           r.value.as.array.items[0].as.i == 1 && r.value.as.array.items[5].as.i == 5);

    /* Error verdicts — refused, never a crash, never a shell. */
    MaatFfiResult look;
    void *addr = maat_ffi_lookup("libm", "maat_no_such_symbol_xyz", &look);
    show("lookup libm maat_no_such_symbol_xyz", look);
    expect("missing symbol", addr == NULL && look.code == MAAT_FFI_MISSING_SYMBOL &&
           look.verdict == MAAT_VERDICT_CONTRADICTED);

    MaatValue bad1[] = { maat_string("144") };
    r = maat_ffi_call("sqrt", bad1, 1);
    show("sqrt(\"144\") [bad type]", r);
    expect("bad type", !r.ok && r.code == MAAT_FFI_BAD_TYPE);

    MaatValue bad2[] = { maat_float(2.0) };
    r = maat_ffi_call("pow", bad2, 1);
    show("pow(2) [bad arity]", r);
    expect("bad arity", !r.ok && r.code == MAAT_FFI_BAD_ARITY);

    MaatValue bad3[] = { maat_string("echo pwned") };
    r = maat_ffi_call("system", bad3, 1);
    show("system(\"echo pwned\") [not allowlisted]", r);
    expect("system refused", !r.ok && r.code == MAAT_FFI_NOT_ALLOWLISTED);

    MaatValue bad4[] = { maat_float(-1.0) };
    r = maat_ffi_call("sqrt", bad4, 1);
    show("sqrt(-1) [domain]", r);
    expect("domain", !r.ok && r.code == MAAT_FFI_DOMAIN);

    MaatField badf[] = {
        { "x", maat_float(3.0) }, { "y", maat_float(4.0) }, { "keeper", maat_int(8) },
    };
    MaatValue bad5[] = { maat_struct(badf, 3) };
    r = maat_ffi_call("maat_custom_point_score", bad5, 1);
    show("point_score keeper=8 [bad struct]", r);
    expect("keeper refused", !r.ok && r.code == MAAT_FFI_BAD_TYPE);

    printf(failures ? "MAAT FFI C DEMO: %d CHECK(S) FAILED\n"
                    : "MAAT FFI C DEMO: ALL CHECKS PASSED\n", failures);
    return failures ? 1 : 0;
}
#endif /* MAAT_FFI_NO_MAIN */
