#include <stdint.h>

enum {
    ACCELERATE = 1, RANDOM,
    WALK_SEED, WALK_TURN, WALK_PACE, WALK_PROBE, WALK_ACCEPT,
    WALK_SOLID_BOX, WALK_SOLID_ELLIPSE, WALK_ACTOR_BOX, WALK_ACTOR_CIRCLE,
    GATE_SEED, WALK_STRIDE, GATE_COMMAND, GATE_STEP, GATE_BLOCKS
};

enum { SPEED_UNIT = 1 << 24, CIRCLE_UNIT = 1 << 15, GATE_CLEARANCE = 7 << 21 };

static struct {
    uint32_t position[2];
    uint32_t heading, speed, stride, candidate;
    unsigned blocked;
} walk;

static struct {
    uint32_t lift;
    unsigned draw;
} gate;

/* Fixed-point differences wrap as on the earlier FieldCPU. */
static int negative(uint32_t value) {
    return value >> 31;
}

static uint32_t speed_step(uint32_t speed, uint32_t goal, uint32_t time, int rolling_out) {
    uint32_t distance = goal - speed;
    if (rolling_out || negative(distance)) {
        uint32_t drop = time * (rolling_out ? 22u : 80u);
        return negative(speed - goal - drop) ? goal : speed - drop;
    }

    uint32_t advance = time * (negative(speed - 5u * SPEED_UNIT) ? 40u : 27u);
    return negative(distance - advance) ? goal : speed + advance;
}

static unsigned inside_box(uint32_t x, uint32_t z, uint32_t width, uint32_t length) {
    return negative(x - width) && negative(z - length);
}

static unsigned inside_circle(uint32_t x, uint32_t z) {
    return inside_box(x, z, CIRCLE_UNIT, CIRCLE_UNIT) &&
        negative(x * x + z * z - CIRCLE_UNIT * CIRCLE_UNIT);
}

static uint32_t box_gap(uint32_t x, uint32_t z, uint32_t width, uint32_t length) {
    uint32_t side = x - width, end = z - length;
    return negative(side - end) ? end : side;
}

static unsigned actor_box_clear(volatile unsigned *args) {
    uint32_t width = args[4], length = args[5];
    uint32_t next = box_gap(args[0], args[1], width, length);
    if (!negative(next - args[6])) return 1;

    uint32_t current = box_gap(args[2], args[3], width, length);
    uint32_t change = current - next;
    return negative(change) || (change == 0 && negative(current) && negative(args[7] - args[8]));
}

static unsigned walk_collision(unsigned clear) {
    if (!clear) walk.blocked = 1;
    return clear;
}

static uint32_t walk_pace(volatile unsigned *args) {
    uint32_t previous = walk.speed;
    walk.speed = speed_step(previous, args[0], args[1], args[3]);
    uint32_t average = (previous + walk.speed) >> 10;
    uint32_t dt = args[2];
    // Keep the two Q25 stride terms separately rounded, as in the original ROM.
    walk.stride = (((dt >> 12) * average) >> 2) + (((dt & 4095u) * average) >> 14);
    return walk.speed;
}

static uint32_t gate_step(uint32_t time, unsigned occupied) {
    uint32_t motion = (((time >> 12) * 55706u) + (((time & 4095u) * 55706u) >> 12)) >> 4;
    if (gate.draw) {
        uint32_t lift = gate.lift + motion;
        gate.lift = negative(SPEED_UNIT - lift) ? SPEED_UNIT : lift;
    } else {
        uint32_t floor = occupied && !negative(gate.lift - GATE_CLEARANCE) ? GATE_CLEARANCE : 0;
        uint32_t lift = gate.lift - motion;
        gate.lift = negative(lift - floor) ? floor : lift;
    }
    return gate.lift;
}

uint32_t theseus_kernel(unsigned op, volatile unsigned *args) {
    switch (op) {
        case ACCELERATE:
            return speed_step(args[0], args[1], args[2], 0);
        case RANDOM:
            return args[0] * 1664525u + 1013904223u;
        case WALK_SEED:
            walk.position[0] = args[0];
            walk.position[1] = args[1];
            walk.heading = args[2];
            walk.speed = args[3];
            return 0;
        case WALK_TURN: {
            uint32_t turn = args[0], limit = args[1];
            if (negative(limit - turn)) turn = limit;
            walk.heading += args[2] ? 0u - turn : turn;
            return walk.heading;
        }
        case WALK_PACE:
            return walk_pace(args);
        case WALK_STRIDE:
            return walk.stride;
        case WALK_PROBE:
            walk.blocked = 0;
            walk.candidate = walk.position[args[0] & 1u] + args[1];
            return walk.candidate;
        case WALK_ACCEPT: {
            unsigned axis = args[0] & 1u;
            if (!walk.blocked) walk.position[axis] = walk.candidate;
            return walk.position[axis];
        }
        case WALK_SOLID_BOX:
            return walk_collision(!inside_box(args[0], args[1], args[2], args[3]));
        case WALK_SOLID_ELLIPSE:
            return walk_collision(!inside_circle(args[0], args[1]));
        case WALK_ACTOR_BOX:
            return walk_collision(actor_box_clear(args));
        case WALK_ACTOR_CIRCLE:
            return walk_collision(negative(args[2] - args[3]) || !inside_circle(args[0], args[1]));
        case GATE_SEED:
            gate.draw = args[0];
            gate.lift = gate.draw << 24;
            return gate.lift;
        case GATE_COMMAND:
            if (!args[0]) return UINT32_MAX;
            if (!args[1]) return 0;
            gate.draw ^= 1u;
            return gate.draw + 1u;
        case GATE_STEP:
            return gate_step(args[0], args[1]);
        case GATE_BLOCKS:
            return (args[4] || negative(gate.lift - GATE_CLEARANCE)) &&
                inside_box(args[0], args[1], args[2], args[3]);
        default:
            return 0;
    }
}
