/* Rodin PCB/GPU one core in C - original code.
   ONE component: CPU + GPU + hard-drive storage + RAM/cache + bus + clock +
   power/thermal model + I/O + qudit d=9 + keeper 9.
   Circuit 1-2-4-8-7-5 dispatch, phases 0/60/120/180/240/300, 3-6 flip branch.
   Simulated in software; physical superconducting core not yet demonstrated. */
#ifndef RODIN_H
#define RODIN_H
#include <stdint.h>
#include <stddef.h>

#define RODIN_RAM_BYTES 65536
#define RODIN_CACHE_LINES 64
#define RODIN_CACHE_LINE 64
#define RODIN_BLOCK_BYTES 128
#define RODIN_BLOCKS 512
#define RODIN_MAX_FILES 64

typedef struct RodinCore RodinCore;
typedef void (*RodinTileFn)(RodinCore *core, int tile, int sector, int flip, void *ctx);

struct RodinCore {
    int flip;                 /* 3 or 6 */
    int keeper;               /* invariant, must be 9 */
    double qudit[9];          /* d=9 register amplitudes (real part) */
    /* CPU */
    int32_t regs[8];
    int pc;
    int zero;
    int halted;
    long cpu_steps;
    /* GPU */
    long gpu_ops;
    long gpu_tiles;
    long gpu_kernels;
    int sector_activity[10];
    int last_order[64];
    int last_order_len;
    char last_kernel[64];
    /* RAM/cache */
    uint8_t ram[RODIN_RAM_BYTES];
    struct { int tag; int dirty; uint8_t data[RODIN_CACHE_LINE]; } cache[RODIN_CACHE_LINES];
    long cache_hits, cache_misses, ram_reads, ram_writes;
    /* storage */
    uint8_t disk[RODIN_BLOCK_BYTES * RODIN_BLOCKS];
    struct { char name[64]; int blocks[128]; int nblocks; int size; int checksum; int used; } files[RODIN_MAX_FILES];
    char disk_path[256];
    /* bus/clock/power/io */
    long bus_messages;
    int last_route[6]; int last_route_len;
    long clock_cycles;
    double power_watts, temp_c, energy_j; /* model estimate, not measurement */
    int in_ports[8], out_ports[8];
    double sensor_buffer[1024]; int sensor_count;
    int online;
};

void rodin_init(RodinCore *core, const char *disk_path);
int rodin_keeper_checksum(RodinCore *core);
void rodin_rotate_qudit(RodinCore *core, int sector);
long rodin_clock_tick(RodinCore *core, long n);
int rodin_clock_sector(RodinCore *core);
void rodin_power_update(RodinCore *core, double activity_watts, double seconds);
/* GPU: dispatch tiles in circuit order 1-2-4-8-7-5 */
void rodin_gpu_dispatch(RodinCore *core, const char *kernel, int tiles, RodinTileFn fn, void *ctx);
/* CPU mini-ISA: op codes for rodin_cpu_exec */
enum { RCPU_NOP=0, RCPU_LOAD, RCPU_MOV, RCPU_ADD, RCPU_SUB, RCPU_MUL, RCPU_DIV, RCPU_MOD,
       RCPU_CMP, RCPU_JMP, RCPU_JNZ, RCPU_FLIP, RCPU_OUT, RCPU_HALT };
typedef struct { int op, a, b, c; } RodinInsn;
int rodin_cpu_exec(RodinCore *core, const RodinInsn *prog, int len);
/* RAM/cache */
uint8_t rodin_ram_read(RodinCore *core, int addr);
void rodin_ram_write(RodinCore *core, int addr, uint8_t v);
int32_t rodin_ram_read_word(RodinCore *core, int addr);
void rodin_ram_write_word(RodinCore *core, int addr, int32_t v);
/* storage: block files, keeper-9 checksum, file-backed persistence */
int rodin_checksum9(const uint8_t *data, size_t len);
int rodin_store(RodinCore *core, const char *name, const uint8_t *data, size_t len);
int rodin_load(RodinCore *core, const char *name, uint8_t *out, size_t cap, int *checksum_ok);
int rodin_storage_used_blocks(RodinCore *core);
void rodin_storage_persist(RodinCore *core);
int rodin_storage_restore(RodinCore *core);
/* bus routed through circuit */
int rodin_bus_send(RodinCore *core, int from, int to);
/* boot self-test: prints report, returns 1 if all online */
int rodin_boot(RodinCore *core);

#endif
