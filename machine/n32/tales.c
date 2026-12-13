/* Persistent little-endian v2 tale bank. The last two latch entries have
 * nine-byte strides, so their ordinal fields must be accessed bytewise. */
#include <stdint.h>

typedef struct {
    uint8_t category, place, entity, decay;
    uint32_t time;
    uint16_t concepts;
    uint8_t base, uses;
    uint16_t outcome, reserved;
} Record;

typedef struct {
    uint32_t magic;
    uint8_t version, count, reserved[2];
    uint32_t seed, clock;
    Record records[64];
    uint32_t previous[64];
    uint8_t latches[2][9];
} Bank;

typedef struct {
    uint32_t read, write, changed, culled, culled_uses;
    uint32_t reserved[11];
    uint32_t repeat, look, familiar, linked;
} Control;

#define BANK ((Bank *)0x60000u)
#define CONTROL ((volatile Control *)0x60580u)
#define RING ((const volatile uint32_t (*)[8])0x60600u)

_Static_assert(sizeof(Record) == 16, "record layout");
_Static_assert(__builtin_offsetof(Bank, latches) == 1296, "latch layout");

static uint32_t read_ordinal(const uint8_t *p) {
    return p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static void write_ordinal(uint8_t *p, uint32_t value) {
    for (unsigned i = 0; i < 4; ++i) p[i] = value >> (8*i);
}

/* One command handles at most four comparisons, eight record moves, or
 * four evidence records. The host can yield between commands and use the
 * CPU for input, rendering, or another guest service on the same frame. */
enum Phase { IDLE, CHOOSE, COMPACT, APPEND, EVIDENCE };
typedef struct {
    unsigned phase, cursor, lowest, previous;
    Record incoming;
    unsigned repeat, look, familiar, linked;
} Work;
#define WORK ((Work *)0x605d0u)
_Static_assert(sizeof(Work) <= 0x30, "work area ends before input ring");

static void start_evidence(void) {
    WORK->phase = EVIDENCE;
    WORK->cursor = 0;
    WORK->repeat = WORK->look = WORK->familiar = 1;
    WORK->linked = 0;
}

static void scan_evidence(void) {
    unsigned stop = WORK->cursor + 4;
    if (stop > BANK->count) stop = BANK->count;
    for (unsigned i = WORK->cursor; i < stop; ++i) {
        const Record *r = &BANK->records[i];
        WORK->repeat += r->category == 4;
        WORK->look += (r->concepts & 16) != 0;
        WORK->familiar += r->category == 6 && (r->concepts & 4);
        if (r->category == 5 && BANK->previous[i]) {
            for (unsigned j = 0; j < i; ++j) {
                const Record *older = &BANK->records[j];
                if (older->time == BANK->previous[i]) {
                    WORK->linked += older->category == 4 && older->place == r->place;
                    break;
                }
            }
        }
    }
    WORK->cursor = stop;
    if (stop == BANK->count) {
        CONTROL->repeat = WORK->repeat;
        CONTROL->look = WORK->look;
        CONTROL->familiar = WORK->familiar;
        CONTROL->linked = WORK->linked;
        WORK->phase = IDLE;
    }
}

static uint64_t interest_product(const Record *a, const Record *b, uint32_t clock) {
    uint32_t factor = ((uint32_t)a->base << a->decay) * (1u + b->uses);
    uint64_t age = (uint32_t)(clock - b->time);
    return factor * (age + (16u << b->decay));
}

static void choose_lowest(void) {
    unsigned stop = WORK->cursor + 4;
    if (stop > 64) stop = 64;
    unsigned lowest = WORK->lowest, clock = WORK->incoming.time;
    for (unsigned i = WORK->cursor; i < stop; ++i) {
        Record *a = &BANK->records[i], *b = &BANK->records[lowest];
        if (interest_product(a, b, clock) < interest_product(b, a, clock)) lowest = i;
    }
    WORK->lowest = lowest;
    WORK->cursor = stop;
    if (stop == 64) {
        CONTROL->culled = BANK->records[lowest].time;
        CONTROL->culled_uses = BANK->records[lowest].uses;
        WORK->cursor = lowest;
        WORK->phase = COMPACT;
    }
}

static void compact(void) {
    unsigned stop = WORK->cursor + 8;
    if (stop > 63) stop = 63;
    for (unsigned i = WORK->cursor; i < stop; ++i) {
        BANK->records[i] = BANK->records[i+1];
        BANK->previous[i] = BANK->previous[i+1];
    }
    WORK->cursor = stop;
    if (stop == 63) {
        BANK->count = 63;
        WORK->phase = APPEND;
    }
}

static const struct { uint8_t entity, decay, tags, base; } definition[] = {
    {0}, {1,1,1,40}, {1,0,0,18}, {1,1,4,38}, {1,2,5,70},
    {1,1,2,56}, {2,0,0,18}, {3,1,32,38}, {4,3,64,100},
    {5,3,0,100}, {6,1,0,34}, {7,1,32,26}
};

static void observe(void) {
    CONTROL->changed = CONTROL->culled = CONTROL->culled_uses = 0;
    unsigned index = CONTROL->read;
    if (index == CONTROL->write) return;
    const volatile uint32_t *s = RING[index];
    /* Once the read cursor advances, the host can eventually refill this slot.
     * Snapshot the entire signal before publishing that cursor. */
    uint32_t signal[8];
    for (unsigned i = 0; i < 8; ++i) signal[i] = s[i];
    CONTROL->read = (index + 1) & 31;
    unsigned category = signal[0], place = signal[1], outcome = signal[2];
    if (!category || category >= sizeof(definition)/sizeof(definition[0])) return;
    unsigned clock = BANK->clock + 1, previous = 0, tags = definition[category].tags;
    if (definition[category].entity == 1 && (place == 1 || place == 2)) {
        uint8_t *latch = BANK->latches[place-1];
        if (category == 3 && latch[8] == 3) return;
        previous = read_ordinal(latch+4);
        if (!previous && category == 1) write_ordinal(latch, clock);
        if (previous == UINT32_MAX) previous = 0;
        write_ordinal(latch+4, clock);
        latch[8] = category;
    } else if (category == 6) {
        unsigned flags = signal[3];
        tags |= ((flags & 2) << 3) | ((flags & 8) >> 1);
        if (!signal[7]) outcome = flags | (signal[4] << 4) | (signal[5] << 7) | (signal[6] << 11);
    }
    WORK->incoming = (Record){ category, place, definition[category].entity,
        definition[category].decay, clock, tags, definition[category].base, 0, outcome, 0 };
    WORK->previous = previous;
    WORK->cursor = 1;
    WORK->lowest = 0;
    WORK->phase = BANK->count == 64 ? CHOOSE : APPEND;
}

static void step(void) {
    switch (WORK->phase) {
    case CHOOSE: choose_lowest(); break;
    case COMPACT: compact(); break;
    case APPEND: {
        unsigned slot = BANK->count++;
        BANK->records[slot] = WORK->incoming;
        BANK->clock = WORK->incoming.time;
        BANK->previous[slot] = WORK->previous;
        CONTROL->changed = 1;
        start_evidence();
        break;
    }
    case EVIDENCE: scan_evidence(); break;
    }
}

uint32_t theseus_tales(unsigned op, volatile unsigned *args) {
    switch (op) {
    case 100: start_evidence(); break;
    case 101: observe(); break;
    case 102:
        if (args[0] < BANK->count) ++BANK->records[args[0]].uses;
        return 0;
    case 103: step(); break;
    }
    return WORK->phase != IDLE;
}
