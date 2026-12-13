    .set noreorder
    .set noat
    .section .text.start,"ax",@progbits
    .globl _start
    .type _start,@function
_start:
    lui     $sp, %hi(__stack_top)
    addiu   $sp, $sp, %lo(__stack_top)
    addiu   $sp, $sp, -16
    lui     $t0, %hi(__data_rom)
    addiu   $t0, $t0, %lo(__data_rom)
    lui     $t1, %hi(__data_start)
    addiu   $t1, $t1, %lo(__data_start)
    lui     $t2, %hi(__data_end)
    addiu   $t2, $t2, %lo(__data_end)
1:
    beq     $t1, $t2, 2f
    nop
    lw      $t3, 0($t0)
    addiu   $t0, $t0, 4
    sw      $t3, 0($t1)
    b       1b
    addiu   $t1, $t1, 4
2:
    lui     $t1, %hi(__bss_start)
    addiu   $t1, $t1, %lo(__bss_start)
    lui     $t2, %hi(__bss_end)
    addiu   $t2, $t2, %lo(__bss_end)
3:
    beq     $t1, $t2, 4f
    nop
    sw      $zero, 0($t1)
    b       3b
    addiu   $t1, $t1, 4
4:
    lui     $t0, %hi(_n32_vector)
    addiu   $t0, $t0, %lo(_n32_vector)
    addiu   $t1, $zero, 0x80
    lui     $t2, %hi(_n32_vector_end)
    addiu   $t2, $t2, %lo(_n32_vector_end)
5:
    lw      $t3, 0($t0)
    addiu   $t0, $t0, 4
    sw      $t3, 0($t1)
    bne     $t0, $t2, 5b
    addiu   $t1, $t1, 4

    mtc0    $zero, $12
    nop
    jal     n32_main
    nop
    lui     $t0, 0x1f80
6:
    sw      $zero, 8($t0)       # Park after main returns.
    b       6b
    nop
    .size _start, . - _start

    # Use an absolute jump because this code is copied from ROM to RAM.
    .globl _n32_vector, _n32_vector_end
_n32_vector:
    lui     $k0, %hi(n32_exception)
    addiu   $k0, $k0, %lo(n32_exception)
    jr      $k0
    nop
_n32_vector_end:

    # A cartridge can define n32_exception in assembly to replace this handler.
    .weak n32_exception
    .type n32_exception,@function
n32_exception:
    mfc0    $k0, $13
    lui     $k1, 0x1f80
    andi    $k0, $k0, 0x047c
    xori    $k0, $k0, 0x0400
    bne     $k0, $zero, 7f
    addiu   $k0, $zero, 1
    sw      $k0, 4($k1)
    lui     $k0, %hi(n32_vblanks)
    addiu   $k0, $k0, %lo(n32_vblanks)
    lw      $k1, 0($k0)
    nop
    addiu   $k1, $k1, 1
    sw      $k1, 0($k0)
    mfc0    $k0, $14
    nop
    jr      $k0
    .word   0x42000010  # RFE, in the JR delay slot
7:
    addiu   $k0, $zero, '!'
    sw      $k0, 0x1c($k1)
8:
    b       8b
    nop
    .size n32_exception, . - n32_exception

    .bss
    .balign 4
    .globl n32_vblanks
n32_vblanks:
    .space 4
