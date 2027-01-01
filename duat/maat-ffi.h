/* MAAT FFI interop — C bridge. Jawanza Charles, Superconductor 3D LLC.
   One code: MAAT. Keeper 9.
 *
 * What this is: a small, allowlist-only foreign-function bridge. MAAT code
 * (or any host) hands the bridge a symbol name plus tagged MaatValue
 * arguments; the bridge validates types against the symbol's declared
 * signature, marshals int / float / string / array / struct values into
 * real C types, calls the function, and marshals the result back.
 *
 * Symbols reachable through maat_ffi_call() — and ONLY these:
 *   libm (resolved at run time with dlopen/dlsym):  sqrt, pow, sin
 *   custom C functions defined in maat-ffi.c:       maat_custom_add_int,
 *     maat_custom_greet, maat_custom_sum_array, maat_custom_point_score,
 *     maat_custom_make_point, maat_custom_circuit
 * Any other name — including real libc symbols such as "system" — is
 * refused with code NOT_ALLOWLISTED before any lookup happens. There is
 * no shell anywhere in this bridge: no system(), no popen(), no exec.
 *
 * maat_ffi_lookup() resolves a symbol inside an allowlisted library
 * ("libm" or "main") so a missing symbol reports MISSING_SYMBOL with a
 * verdict instead of crashing. Lookup alone never calls anything; calls
 * go only through the signature table in maat_ffi_call().
 *
 * Errors are MAAT verdicts, not crashes:
 *   success            verdict "proven"       code OK
 *   missing symbol     verdict "contradicted" code MISSING_SYMBOL
 *   wrong argument     verdict "contradicted" code BAD_TYPE / BAD_ARITY
 *   not allowlisted    verdict "contradicted" code NOT_ALLOWLISTED
 *   domain error       verdict "contradicted" code DOMAIN   (sqrt(-1))
 *   limit exceeded     verdict "contradicted" code LIMIT
 *   library not found  verdict "unfalsifiable" code LIB_NOT_FOUND
 *
 * Ownership: argument strings/arrays/structs are borrowed (caller keeps
 * them alive for the call). Returned strings and structs point into
 * bridge-owned storage valid until the next maat_ffi_call() on the same
 * thread. Returned arrays point to static storage.
 *
 * Compile the demo (real dlopen/dlsym of libm + custom symbols):
 *   gcc -O2 -std=c11 -Wall -Wextra -rdynamic -o maat-ffi-demo maat-ffi.c -lm -ldl
 *   ./maat-ffi-demo
 * (-rdynamic exports the custom symbols so dlsym on the main program
 * finds them; without it the bridge falls back to direct function
 * pointers and says so in result.source. -ldl is a no-op on glibc >= 2.34
 * and required on older glibc.)
 * Use as a library: compile maat-ffi.c with -DMAAT_FFI_NO_MAIN and link
 * it with your host; include this header.
 *
 * Makefile target the coordinator may add (not added here):
 *   maat-ffi-demo: maat-ffi.c maat-ffi.h
 *       $(CC) $(CFLAGS) -rdynamic -o maat-ffi-demo maat-ffi.c -lm -ldl
 */
#ifndef MAAT_FFI_H
#define MAAT_FFI_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define MAAT_FFI_MAX_ARGS 8
#define MAAT_FFI_MAX_STRING 1024
#define MAAT_FFI_MAX_ARRAY 1024
#define MAAT_FFI_MAX_FIELDS 16
#define MAAT_FFI_KEEPER 9

typedef enum {
    MAAT_TYPE_VOID = 0,
    MAAT_TYPE_INT,     /* int64_t */
    MAAT_TYPE_FLOAT,   /* double; an INT argument promotes to FLOAT */
    MAAT_TYPE_STRING,  /* const char *, NUL-terminated, borrowed */
    MAAT_TYPE_ARRAY,   /* borrowed array of MaatValue (numeric for sum) */
    MAAT_TYPE_STRUCT   /* borrowed named fields (record) */
} MaatType;

typedef enum {
    MAAT_VERDICT_PROVEN = 0,
    MAAT_VERDICT_DOCUMENTED,
    MAAT_VERDICT_PROBABLE,
    MAAT_VERDICT_UNPROVEN,
    MAAT_VERDICT_CONTRADICTED,
    MAAT_VERDICT_UNFALSIFIABLE
} MaatVerdict;

typedef enum {
    MAAT_FFI_OK = 0,
    MAAT_FFI_MISSING_SYMBOL,
    MAAT_FFI_BAD_TYPE,
    MAAT_FFI_BAD_ARITY,
    MAAT_FFI_NOT_ALLOWLISTED,
    MAAT_FFI_DOMAIN,
    MAAT_FFI_LIMIT,
    MAAT_FFI_LIB_NOT_FOUND
} MaatFfiCode;

typedef struct MaatValue MaatValue;
typedef struct MaatField MaatField;

struct MaatValue {
    MaatType type;
    union {
        int64_t i;
        double f;
        const char *s;
        struct { const MaatValue *items; size_t len; } array;
        struct { const MaatField *fields; size_t len; } record;
    } as;
};

struct MaatField {
    const char *name;
    MaatValue value;
};

typedef struct {
    int ok;                    /* 1 on success, 0 on refusal/error */
    MaatFfiCode code;
    MaatVerdict verdict;
    MaatValue value;           /* valid when ok; see ownership note above */
    char symbol[64];           /* symbol that was requested */
    char source[32];           /* "libm:dlsym" | "custom:dlsym" | "custom:direct" | "none" */
    char message[192];         /* human-readable detail, always set */
} MaatFfiResult;

/* The custom C struct marshalled across the bridge. */
typedef struct {
    double x;
    double y;
    int64_t keeper;            /* must be 9 for point_score to accept it */
} MaatPoint;

/* Custom C functions exposed through the bridge (also directly callable). */
int64_t maat_custom_add_int(int64_t a, int64_t b);
const char *maat_custom_greet(const char *name);
double maat_custom_sum_array(const double *items, size_t len);
double maat_custom_point_score(MaatPoint p);
MaatPoint maat_custom_make_point(double x, double y);

/* Value constructors (borrowed storage, no allocation). */
MaatValue maat_void(void);
MaatValue maat_int(int64_t v);
MaatValue maat_float(double v);
MaatValue maat_string(const char *v);
MaatValue maat_array(const MaatValue *items, size_t len);
MaatValue maat_struct(const MaatField *fields, size_t len);

/* Names for reporting. */
const char *maat_type_name(MaatType t);
const char *maat_verdict_name(MaatVerdict v);
const char *maat_ffi_code_name(MaatFfiCode c);

/* Allowlist introspection: count, then per-index name/signature/origin. */
size_t maat_ffi_symbol_count(void);
const char *maat_ffi_symbol_name(size_t index);
const char *maat_ffi_symbol_signature(size_t index);
const char *maat_ffi_symbol_origin(size_t index); /* "libm" or "custom" */

/* Resolve (never call) a symbol in an allowlisted library: "libm" or
 * "main" (NULL means "main"). Returns the address or NULL; when out is
 * non-NULL it receives the verdict result either way. */
void *maat_ffi_lookup(const char *library, const char *symbol, MaatFfiResult *out);

/* The bridge call. Only allowlisted symbols with declared signatures. */
MaatFfiResult maat_ffi_call(const char *symbol, const MaatValue *args, size_t argc);

#ifdef __cplusplus
}
#endif

#endif /* MAAT_FFI_H */
