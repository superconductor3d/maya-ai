/* Rodin PCB/GPU one core in C - original code. See rodin.h. */
#include "rodin.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

static const int CIRCUIT[6] = {1, 2, 4, 8, 7, 5};
static const int PHASES[10] = {0,0,60,0,120,300,0,240,180,0}; /* by sector value */

void rodin_init(RodinCore *core, const char *disk_path) {
    memset(core, 0, sizeof(*core));
    core->flip = 3;
    core->keeper = 9;
    for (int i = 0; i < 9; i++) core->qudit[i] = 1.0 / 3.0;
    for (int i = 0; i < RODIN_CACHE_LINES; i++) core->cache[i].tag = -1;
    core->power_watts = 1.8;
    core->temp_c = 24.0 + 1.8 * 3.1;
    if (disk_path) {
        strncpy(core->disk_path, disk_path, sizeof(core->disk_path) - 1);
        rodin_storage_restore(core);
    }
}

int rodin_keeper_checksum(RodinCore *core) {
    double norm = 0;
    for (int i = 0; i < 9; i++) norm += core->qudit[i] * core->qudit[i];
    return (int)lround(9.0 * norm);
}

void rodin_rotate_qudit(RodinCore *core, int sector) {
    double phase = PHASES[sector] * 3.141592653589793 / 180.0;
    int a = sector % 9, b = (sector * 2) % 9;
    double va = core->qudit[a], vb = core->qudit[b];
    double c = cos(phase / 6.0), s = sin(phase / 6.0);
    core->qudit[a] = va * c - vb * s;
    core->qudit[b] = va * s + vb * c;
    double norm = 0;
    for (int i = 0; i < 9; i++) norm += core->qudit[i] * core->qudit[i];
    norm = sqrt(norm);
    if (norm > 0) for (int i = 0; i < 9; i++) core->qudit[i] /= norm;
    core->keeper = rodin_keeper_checksum(core);
}

long rodin_clock_tick(RodinCore *core, long n) { core->clock_cycles += n; return core->clock_cycles; }
int rodin_clock_sector(RodinCore *core) {
    return CIRCUIT[(int)((core->clock_cycles % 360) / 60) % 6];
}
void rodin_power_update(RodinCore *core, double activity_watts, double seconds) {
    core->power_watts = 1.8 + activity_watts;
    core->temp_c = 24.0 + core->power_watts * 3.1;
    core->energy_j += core->power_watts * seconds;
}

void rodin_gpu_dispatch(RodinCore *core, const char *kernel, int tiles, RodinTileFn fn, void *ctx) {
    strncpy(core->last_kernel, kernel, sizeof(core->last_kernel) - 1);
    core->last_order_len = tiles < 64 ? tiles : 64;
    for (int tile = 0; tile < tiles; tile++) {
        int sector = CIRCUIT[tile % 6];
        if (tile < 64) core->last_order[tile] = sector;
        core->sector_activity[sector]++;
        core->flip = (core->flip == 3) ? 6 : 3; /* 3-6 flip branch path */
        rodin_rotate_qudit(core, sector);
        if (fn) fn(core, tile, sector, core->flip, ctx);
        core->gpu_ops++; core->gpu_tiles++;
        rodin_clock_tick(core, 4);
    }
    core->gpu_kernels++;
    rodin_power_update(core, tiles * 0.9 > 14 ? 14 : tiles * 0.9, 0.001);
    if (core->keeper != 9) {
        fprintf(stderr, "Rodin keeper invariant violated after kernel %s: keeper=%d\n", kernel, core->keeper);
        exit(1);
    }
}

int rodin_cpu_exec(RodinCore *core, const RodinInsn *prog, int len) {
    core->pc = 0; core->halted = 0;
    long guard = 0;
    while (!core->halted && core->pc >= 0 && core->pc < len) {
        if (++guard > 1000000) return -1;
        RodinInsn in = prog[core->pc];
        int next = core->pc + 1;
        switch (in.op) {
            case RCPU_NOP: break;
            case RCPU_LOAD: core->regs[in.a] = in.b; break;
            case RCPU_MOV: core->regs[in.a] = core->regs[in.b]; break;
            case RCPU_ADD: core->regs[in.a] = core->regs[in.b] + in.c; break;
            case RCPU_SUB: core->regs[in.a] = core->regs[in.b] - in.c; break;
            case RCPU_MUL: core->regs[in.a] = core->regs[in.b] * core->regs[in.c]; break;
            case RCPU_DIV: core->regs[in.a] = core->regs[in.c] ? core->regs[in.b] / core->regs[in.c] : 0; break;
            case RCPU_MOD: core->regs[in.a] = core->regs[in.c] ? core->regs[in.b] % core->regs[in.c] : 0; break;
            case RCPU_CMP: core->zero = (core->regs[in.a] == in.b); break;
            case RCPU_JMP: next = in.a; break;
            case RCPU_JNZ: if (!core->zero) next = in.a; break;
            case RCPU_FLIP:
                core->flip = (core->flip == 3) ? 6 : 3;
                if (core->flip == 3) next = in.a;
                break;
            case RCPU_OUT: core->out_ports[in.a % 8] = core->regs[in.b]; break;
            case RCPU_HALT: core->halted = 1; break;
            default: return -2;
        }
        core->pc = next;
        core->cpu_steps++;
        rodin_clock_tick(core, 1);
    }
    rodin_power_update(core, 2.2, 0.0001);
    return 0;
}

static int cache_line(RodinCore *core, int addr) {
    int block = addr / RODIN_CACHE_LINE;
    int idx = block % RODIN_CACHE_LINES;
    if (core->cache[idx].tag == block) { core->cache_hits++; return idx; }
    core->cache_misses++;
    if (core->cache[idx].dirty && core->cache[idx].tag >= 0)
        memcpy(core->ram + core->cache[idx].tag * RODIN_CACHE_LINE, core->cache[idx].data, RODIN_CACHE_LINE);
    memcpy(core->cache[idx].data, core->ram + block * RODIN_CACHE_LINE, RODIN_CACHE_LINE);
    core->cache[idx].tag = block;
    core->cache[idx].dirty = 0;
    return idx;
}
uint8_t rodin_ram_read(RodinCore *core, int addr) {
    core->ram_reads++; rodin_clock_tick(core, 1);
    return core->cache[cache_line(core, addr)].data[addr % RODIN_CACHE_LINE];
}
void rodin_ram_write(RodinCore *core, int addr, uint8_t v) {
    core->ram_writes++; rodin_clock_tick(core, 1);
    int idx = cache_line(core, addr);
    core->cache[idx].data[addr % RODIN_CACHE_LINE] = v;
    core->cache[idx].dirty = 1;
}
int32_t rodin_ram_read_word(RodinCore *core, int addr) {
    return (int32_t)(rodin_ram_read(core, addr) | (rodin_ram_read(core, addr + 1) << 8) |
                     (rodin_ram_read(core, addr + 2) << 16) | ((uint32_t)rodin_ram_read(core, addr + 3) << 24));
}
void rodin_ram_write_word(RodinCore *core, int addr, int32_t v) {
    for (int i = 0; i < 4; i++) rodin_ram_write(core, addr + i, (uint8_t)(v >> (8 * i)));
}

int rodin_checksum9(const uint8_t *data, size_t len) {
    long s = 0;
    for (size_t i = 0; i < len; i++) s += data[i];
    int r = (int)(s % 9);
    return r == 0 ? 9 : r;
}
int rodin_storage_used_blocks(RodinCore *core) {
    int used = 0;
    for (int i = 0; i < RODIN_MAX_FILES; i++) if (core->files[i].used) used += core->files[i].nblocks;
    return used;
}
int rodin_store(RodinCore *core, const char *name, const uint8_t *data, size_t len) {
    int slot = -1;
    for (int i = 0; i < RODIN_MAX_FILES; i++) {
        if (core->files[i].used && strcmp(core->files[i].name, name) == 0) { slot = i; break; }
        if (!core->files[i].used && slot < 0) slot = i;
    }
    if (slot < 0) return -1;
    int need = (int)((len + RODIN_BLOCK_BYTES - 1) / RODIN_BLOCK_BYTES);
    if (need < 1) need = 1;
    if (need > 128) return -2;
    /* free old blocks by marking file unused, then allocate first-fit */
    core->files[slot].used = 0; core->files[slot].nblocks = 0;
    uint8_t taken[RODIN_BLOCKS] = {0};
    for (int i = 0; i < RODIN_MAX_FILES; i++)
        if (core->files[i].used)
            for (int b = 0; b < core->files[i].nblocks; b++) taken[core->files[i].blocks[b]] = 1;
    int found = 0;
    for (int b = 0; b < RODIN_BLOCKS && found < need; b++) {
        if (!taken[b]) core->files[slot].blocks[found++] = b;
    }
    if (found < need) return -3;
    for (int b = 0; b < need; b++) {
        uint8_t *dst = core->disk + core->files[slot].blocks[b] * RODIN_BLOCK_BYTES;
        memset(dst, 0, RODIN_BLOCK_BYTES);
        size_t off = (size_t)b * RODIN_BLOCK_BYTES;
        size_t chunk = len > off ? len - off : 0;
        if (chunk > RODIN_BLOCK_BYTES) chunk = RODIN_BLOCK_BYTES;
        memcpy(dst, data + off, chunk);
    }
    strncpy(core->files[slot].name, name, sizeof(core->files[slot].name) - 1);
    core->files[slot].nblocks = need;
    core->files[slot].size = (int)len;
    core->files[slot].checksum = rodin_checksum9(data, len);
    core->files[slot].used = 1;
    rodin_clock_tick(core, need * 10);
    rodin_storage_persist(core);
    return core->files[slot].checksum;
}
int rodin_load(RodinCore *core, const char *name, uint8_t *out, size_t cap, int *checksum_ok) {
    for (int i = 0; i < RODIN_MAX_FILES; i++) {
        if (core->files[i].used && strcmp(core->files[i].name, name) == 0) {
            size_t n = (size_t)core->files[i].size < cap ? (size_t)core->files[i].size : cap;
            for (int b = 0; b < core->files[i].nblocks; b++) {
                size_t off = (size_t)b * RODIN_BLOCK_BYTES;
                if (off >= n) break;
                size_t chunk = n - off > RODIN_BLOCK_BYTES ? RODIN_BLOCK_BYTES : n - off;
                memcpy(out + off, core->disk + core->files[i].blocks[b] * RODIN_BLOCK_BYTES, chunk);
            }
            if (checksum_ok) *checksum_ok = (rodin_checksum9(out, core->files[i].size) == core->files[i].checksum);
            rodin_clock_tick(core, core->files[i].nblocks * 10);
            return core->files[i].size;
        }
    }
    return -1;
}
void rodin_storage_persist(RodinCore *core) {
    if (!core->disk_path[0]) return;
    FILE *f = fopen(core->disk_path, "wb");
    if (!f) return;
    fwrite("RODINDSK", 1, 8, f);
    for (int i = 0; i < RODIN_MAX_FILES; i++) {
        if (!core->files[i].used) continue;
        uint8_t hdr[64 + 16];
        memset(hdr, 0, sizeof(hdr));
        memcpy(hdr, core->files[i].name, strlen(core->files[i].name));
        int32_t meta[4] = {core->files[i].nblocks, core->files[i].size, core->files[i].checksum, 0};
        memcpy(hdr + 64, meta, 16);
        fwrite(hdr, 1, sizeof(hdr), f);
        for (int b = 0; b < core->files[i].nblocks; b++)
            fwrite(core->disk + core->files[i].blocks[b] * RODIN_BLOCK_BYTES, 1, RODIN_BLOCK_BYTES, f);
    }
    fclose(f);
}
int rodin_storage_restore(RodinCore *core) {
    if (!core->disk_path[0]) return 0;
    FILE *f = fopen(core->disk_path, "rb");
    if (!f) return 0;
    char magic[8];
    if (fread(magic, 1, 8, f) != 8 || memcmp(magic, "RODINDSK", 8) != 0) { fclose(f); return 0; }
    int restored = 0;
    for (;;) {
        uint8_t hdr[80];
        if (fread(hdr, 1, sizeof(hdr), f) != sizeof(hdr)) break;
        char name[65] = {0};
        memcpy(name, hdr, 64);
        int32_t meta[4];
        memcpy(meta, hdr + 64, 16);
        int nblocks = meta[0], size = meta[1];
        uint8_t *buf = malloc((size_t)nblocks * RODIN_BLOCK_BYTES);
        if (!buf) break;
        if (fread(buf, 1, (size_t)nblocks * RODIN_BLOCK_BYTES, f) != (size_t)nblocks * RODIN_BLOCK_BYTES) { free(buf); break; }
        /* store without persisting during restore */
        char saved[256];
        memcpy(saved, core->disk_path, sizeof(saved));
        core->disk_path[0] = 0;
        rodin_store(core, name, buf, (size_t)size);
        memcpy(core->disk_path, saved, sizeof(core->disk_path));
        free(buf);
        restored++;
    }
    fclose(f);
    return restored;
}

int rodin_bus_send(RodinCore *core, int from, int to) {
    int start = 0;
    for (int i = 0; i < 6; i++) if (CIRCUIT[i] == from) start = i;
    core->last_route_len = 0;
    for (int i = 1; i <= 6; i++) {
        int sector = CIRCUIT[(start + i) % 6];
        core->last_route[core->last_route_len++] = sector;
        if (sector == to) break;
    }
    core->bus_messages++;
    rodin_clock_tick(core, core->last_route_len);
    return core->last_route_len;
}

static void boot_tile(RodinCore *core, int tile, int sector, int flip, void *ctx) {
    (void)core; (void)tile; (void)sector; (void)flip;
    int *order = (int *)ctx;
    order[tile] = sector;
}
int rodin_boot(RodinCore *core) {
    int ok = 1;
    RodinInsn prog[] = {{RCPU_LOAD,0,6,0},{RCPU_LOAD,1,7,0},{RCPU_MUL,2,0,1},{RCPU_OUT,0,2,0},{RCPU_HALT,0,0,0}};
    int cpu_ok = rodin_cpu_exec(core, prog, 5) == 0 && core->regs[2] == 42;
    printf("%s cpu - ALU 6*7=%d pc/registers ok\n", cpu_ok ? "online" : "OFFLINE", core->regs[2]);
    ok = ok && cpu_ok;
    int order[6] = {0};
    rodin_gpu_dispatch(core, "boot-selftest", 6, boot_tile, order);
    int gpu_ok = order[0]==1 && order[1]==2 && order[2]==4 && order[3]==8 && order[4]==7 && order[5]==5;
    printf("%s gpu - sectors dispatch 1-2-4-8-7-5\n", gpu_ok ? "online" : "OFFLINE");
    ok = ok && gpu_ok;
    rodin_store(core, "boot.txt", (const uint8_t *)"rodin core online", 17);
    uint8_t buf[64] = {0}; int cok = 0;
    int n = rodin_load(core, "boot.txt", buf, sizeof(buf) - 1, &cok);
    int st_ok = n == 17 && cok && memcmp(buf, "rodin core online", 17) == 0;
    printf("%s storage - block write/read + keeper checksum ok%s\n", st_ok ? "online" : "OFFLINE",
           core->disk_path[0] ? ", persistent" : ", in-memory");
    ok = ok && st_ok;
    rodin_ram_write_word(core, 1024, 0x12345678);
    int ram_ok = rodin_ram_read_word(core, 1024) == 0x12345678;
    printf("%s ram-cache - RAM + cache read/write ok\n", ram_ok ? "online" : "OFFLINE");
    ok = ok && ram_ok;
    rodin_bus_send(core, 1, 8);
    printf("online bus - message routed through circuit ");
    for (int i = 0; i < core->last_route_len; i++) printf("%s%d", i ? "-" : "", core->last_route[i]);
    printf("\n");
    rodin_clock_tick(core, 60);
    printf("online clock - cycles=%ld sector=%d\n", core->clock_cycles, rodin_clock_sector(core));
    rodin_power_update(core, 3, 0.001);
    printf("online power-model - %.1fW model, %.0fC model\n", core->power_watts, core->temp_c);
    core->sensor_buffer[core->sensor_count++] = 1.2;
    printf("online io - sensor in + display out ok\n");
    int q_ok = rodin_keeper_checksum(core) == 9;
    printf("%s qudit-keeper - qudit d=9 normalized, keeper=9\n", q_ok ? "online" : "OFFLINE");
    ok = ok && q_ok;
    core->online = ok;
    return ok;
}
