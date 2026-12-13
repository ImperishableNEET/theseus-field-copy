OUTPUT_ARCH(mips)
ENTRY(_start)

MEMORY {
    ROM (rx) : ORIGIN = 0x08000000, LENGTH = 256M
    RAM (rw) : ORIGIN = 0x00000100, LENGTH = 2M - 0x100
}

SECTIONS {
    .n32_header : {
        LONG(0x4332334e)
        LONG(1)
        LONG(__rom_end - ORIGIN(ROM))
        LONG(_start - ORIGIN(ROM))
        LONG(0)
        LONG(0)
        LONG(0)
        LONG(0)
    } > ROM

    .text : {
        KEEP(*(.text.start))
        *(.text .text.*)
    } > ROM = 0

    .rodata : { *(.rodata .rodata.*) } > ROM
    .MIPS.abiflags : { *(.MIPS.abiflags) } > ROM
    .reginfo : { *(.reginfo) } > ROM

    .data : {
        __data_start = .;
        *(.data .data.* .sdata .sdata.*)
        . = ALIGN(16);
        __got_start = .;
        *(.got)
        __got_end = .;
        . = ALIGN(4);
        __data_end = .;
    } > RAM AT > ROM
    __data_rom = LOADADDR(.data);
    __rom_end = LOADADDR(.data) + SIZEOF(.data);

    .bss (NOLOAD) : {
        __bss_start = .;
        *(.bss .bss.* .sbss .sbss.* COMMON)
        . = ALIGN(4);
        __bss_end = .;
    } > RAM

    __stack_top = ORIGIN(RAM) + LENGTH(RAM);
    ASSERT(__bss_end <= __stack_top - 4096, "N32 cartridge leaves less than 4 KiB for stack")
    ASSERT(_n32_vector_end - _n32_vector <= 0x80, "exception stub exceeds vector area")
    ASSERT(__got_end - __got_start <= 8, "N32 code unexpectedly needs a GOT")

    /DISCARD/ : { *(.comment .note* .pdr .eh_frame*) }
}
