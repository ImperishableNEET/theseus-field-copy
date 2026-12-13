#include "libn32.h"

enum {
    LINK_SERVICE = 0x2000,
    LINK_ADDRESS = 0x2004,
    LINK_LENGTH = 0x2008,
    LINK_SUBMIT = 0x200c,
    EVENT_MOUNT = 1,
    EVENT_FRAME = 2,
    EVENT_RESULT = 3,
    EVENT_COMPLETE = 4,
    EVENT_INPUT_EDGES = 5,
    MAILBOX = 0x1cfe00,
    PAD = 0x108,
    ARG_COUNT = 12,
};

#define COMMAND_COMPLETE UINT32_MAX
#define COMMAND_INPUT_EDGES (UINT32_MAX - 1)

struct mailbox {
    unsigned value;
    unsigned args[ARG_COUNT];
    unsigned edges[ARG_COUNT];
};

extern uint32_t theseus_kernel(unsigned op, volatile unsigned *args);
extern uint32_t theseus_tales(unsigned op, volatile unsigned *args);

static void submit(unsigned service, volatile struct mailbox *mail, unsigned value)
{
    mail->value = value;
    n32_write(LINK_SERVICE, service);
    n32_write(LINK_ADDRESS, MAILBOX);
    n32_write(LINK_LENGTH, sizeof(*mail));
    n32_write(LINK_SUBMIT, 1);
}

void n32_main(void)
{
    volatile struct mailbox *mail = (volatile struct mailbox *)(uintptr_t)MAILBOX;
    n32_enable_vblank();
    unsigned event = EVENT_MOUNT;
    for (;;) {
        const uint32_t blank = n32_vblanks;
        n32_write(N32_FRAME_DEADLINE, 1);
        submit(event, mail, n32_read(PAD));
        for (;;) {
            const unsigned op = n32_read(LINK_SUBMIT);
            if (op == COMMAND_COMPLETE)
                break;
            if (op == 0)
                continue;
            if (op == COMMAND_INPUT_EDGES) {
                const unsigned count = mail->value;
                if (count <= ARG_COUNT) {
                    for (unsigned i = 0; i < count; ++i)
                        mail->edges[i] = mail->args[i];
                    submit(EVENT_INPUT_EDGES, mail, count);
                } else {
                    submit(EVENT_INPUT_EDGES, mail, 0);
                }
                continue;
            }
            uint32_t result = UINT32_MAX;
            if (op < 100)
                result = theseus_kernel(op, mail->args);
            else if (op < 200)
                result = theseus_tales(op, mail->args);
            submit(EVENT_RESULT, mail, result);
        }
        n32_write(N32_FRAME_COMPLETE, 1);
        submit(EVENT_COMPLETE, mail, 0);
        // The host leaves a final cycle reserve so this wait starts before vblank.
        while (n32_vblanks == blank)
            n32_wait_irq();
        event = EVENT_FRAME;
    }
}
