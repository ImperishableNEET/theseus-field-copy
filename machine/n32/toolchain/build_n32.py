"""Pinned stock N32 cartridge packer and instruction validator."""

import struct

ROM = 0x08000000
ROM_SIZE = 0x10000000


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate_cart_header(image):
    require(36 <= len(image) <= ROM_SIZE, "invalid N32 cartridge image size")
    magic, version, length, entry, battery, flags, reserved_0, reserved_1 = struct.unpack_from("<8I", image)
    require(magic == 0x4332334E and version == 1, "unsupported N32 cartridge header")
    require(length == len(image), "cartridge length does not match header")
    require(32 <= entry <= length - 4 and entry % 4 == 0, "invalid cartridge entry offset")
    require(battery <= 0x80000, "invalid battery RAM size")
    require(flags & ~1 == 0 and reserved_0 == reserved_1 == 0, "invalid flags or reserved header words")
    return entry


def is_mips_i(word):
    opcode = word >> 26
    rs = (word >> 21) & 31
    rt = (word >> 16) & 31
    rd = (word >> 11) & 31
    shift = (word >> 6) & 31
    function = word & 63
    if opcode == 0:
        if function in (0, 2, 3):
            return rs == 0
        if function in (4, 6, 7):
            return shift == 0
        if function in (8, 9):
            return rt == shift == 0 and (function == 9 or rd == 0)
        if function in (12, 13):
            return True
        if function in (16, 18):
            return rs == rt == shift == 0
        if function in (17, 19):
            return rt == rd == shift == 0
        if function in (24, 25, 26, 27):
            return rd == shift == 0
        return function in (32, 33, 34, 35, 36, 37, 38, 39, 42, 43) and shift == 0
    if opcode == 1:
        return rt in (0, 1, 16, 17)
    if opcode in (6, 7):
        return rt == 0
    if opcode == 15:
        return rs == 0
    if opcode == 16:
        transfer = rs in (0, 4) and rd in (8, 12, 13, 14) and word & 0x7FF == 0
        return word == 0x42000010 or transfer
    if opcode == 18:
        transfer = rs in (0, 2, 4, 6) and word & 0x7FF == 0
        return word in (0x4A000001, 0x4A000003) or transfer
    # N32 integer cartridge ABI, excluding unavailable floating-point operations.
    return opcode in (2, 3, 4, 5, *range(8, 15), *range(32, 39), 40, 41, 42, 43, 46, 50, 58)


def pack_cartridge(elf):
    require(len(elf) >= 52, "truncated ELF header")
    require(elf[:7] == b"\x7fELF\x01\x01\x01", "expected ELF32 little-endian input")
    _, kind, machine, version, entry, ph_off, sh_off, flags, _, ph_size, ph_count, sh_size, sh_count, _ = (
        struct.unpack_from("<16sHHIIIIIHHHHHH", elf)
    )
    require((kind, machine, version) == (2, 8, 1), "expected a linked MIPS executable")
    require((ph_size, sh_size) == (32, 40), "unexpected ELF header table format")
    require(ph_off + ph_count * ph_size <= len(elf), "truncated ELF program table")
    require(sh_off + sh_count * sh_size <= len(elf), "truncated ELF section table")
    require(flags & ~0x1001 == 0 and flags & 0x1000, "expected non-PIC MIPS I o32 flags")
    abi_flags = None
    code_words = 0
    entry_executable = False
    for index in range(sh_count):
        _, kind, flags, address, offset, size, *_ = struct.unpack_from(
            "<10I", elf, sh_off + index * sh_size
        )
        if kind == 0x7000002A:
            require(size == 24 and offset + size <= len(elf), "invalid MIPS ABI flag record")
            abi_flags = struct.unpack_from("<H6B4I", elf, offset)
        if flags & 4 and size:
            require(kind == 1 and size % 4 == 0 and address % 4 == 0, "invalid code section")
            require(offset + size <= len(elf), "truncated code section")
            entry_executable |= address <= entry <= address + size - 4
            for position, (word,) in enumerate(struct.iter_unpack("<I", elf[offset:offset + size])):
                require(is_mips_i(word), f"unsupported instruction {word:08x} at {address + position * 4:08x}")
                code_words += 1
    require(abi_flags is not None and abi_flags[:7] == (0, 1, 0, 1, 0, 0, 3),
            "expected MIPS I, 32-bit GPRs and soft float")
    require(code_words > 0, "no executable instructions found")
    require(entry_executable, "ELF entry does not point to an executable section")

    segments = []
    image_size = 0
    for index in range(ph_count):
        kind, offset, _, physical, size, *_ = struct.unpack_from("<8I", elf, ph_off + index * ph_size)
        if kind != 1 or size == 0:
            continue
        start = physical - ROM
        require(0 <= start <= ROM_SIZE - size and offset + size <= len(elf), "invalid cartridge load segment")
        segments.append((start, elf[offset:offset + size]))
        image_size = max(image_size, start + size)
    image = bytearray(image_size)
    for start, contents in segments:
        image[start:start + len(contents)] = contents
    start = validate_cart_header(image)
    require(entry == ROM + start, "cartridge entry does not match ELF entry")
    return image, code_words
