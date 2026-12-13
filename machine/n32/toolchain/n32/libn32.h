#ifndef LIBN32_H
#define LIBN32_H

#include <stdint.h>

enum {
    N32_IRQ_PENDING = 0x00,
    N32_IRQ_ACK = 0x04,
    N32_HALT_IRQ = 0x08,
    N32_FRAME_COUNTER = 0x0c,
    N32_FRAME_CYCLE = 0x10,
    N32_FRAME_DEADLINE = 0x14,
    N32_FRAME_COMPLETE = 0x18,
    N32_DEBUG_CHAR = 0x1c,
    N32_CART_BYTES = 0x040,
    N32_SCANOUT_EPX = 0x138,
    N32_SCANOUT_SCROLL_ENABLE = 0x13c,
    N32_SCANOUT_LINE_ADDRESS = 0x140,
    N32_SCANOUT_LINE_SCROLL = 0x144,
    N32_SCANOUT_CONTROL = 0x194,
    N32_SCANOUT_CLUT_BANK = 0x198,
    N32_SCANOUT_LINE_SELECT = 0x19c,
    N32_TEXTURE_SOURCE = 0x210,
    N32_TEXTURE_SIZE = 0x214,
    N32_TEXTURE_CLUT = 0x218,
    N32_TEXTURE_CONTROL = 0x21c,
    N32_RELIEF_EYE_X = 0x2b0,
    N32_RELIEF_EYE_Y = 0x2b4,
    N32_RELIEF_EYE_Z = 0x2b8,
    N32_RELIEF_YAW_PITCH = 0x2bc,
    N32_RELIEF_PROJECTION = 0x2c0,
    N32_RELIEF_FOG_COLOR = 0x2c4,
    N32_RELIEF_FOG_DENSITY = 0x2c8,
    N32_RELIEF_DRAW = 0x2cc,
    N32_STATUS_IE = 0x001,
    N32_STATUS_IM2 = 0x400
};

extern volatile uint32_t n32_vblanks;

static inline uint32_t n32_read(unsigned offset)
{
    return *(volatile uint32_t *)(uintptr_t)(0x1f800000u + offset);
}

static inline void n32_write(unsigned offset, uint32_t value)
{
    *(volatile uint32_t *)(uintptr_t)(0x1f800000u + offset) = value;
}

static inline uint32_t n32_status(void)
{
    uint32_t status;
    __asm__ volatile ("mfc0 %0, $12\n\tnop" : "=r"(status) : : "memory");
    return status;
}

static inline void n32_set_status(uint32_t status)
{
    __asm__ volatile ("mtc0 %0, $12\n\tnop" : : "r"(status) : "memory");
}

static inline void n32_enable_vblank(void)
{
    n32_set_status(n32_status() | N32_STATUS_IM2 | N32_STATUS_IE);
}

static inline void n32_ack_vblank(void)
{
    n32_write(N32_IRQ_ACK, 1);
}

static inline void n32_wait_irq(void)
{
    n32_write(N32_HALT_IRQ, 1);
}

#endif
