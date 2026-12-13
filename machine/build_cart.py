"""Build a deterministic Field Copy 043 cartridge with Python 3 and Node.

From the publication candidate: python machine/build_cart.py
"""

import argparse
from html.parser import HTMLParser
from pathlib import Path
import struct
import subprocess
import zlib

MACHINE = Path(__file__).resolve().parent
GAME = MACHINE.parent
BOOT_WIDTH, BOOT_HEIGHT = 320, 240
HEADER = struct.Struct("<4s5I")


def build_firmware(monitor=False):
    # All branches use instruction indices. The CPU's PC advances before WAIT.
    code = bytearray()
    labels = {}
    patches = []

    def emit(op, a=0, b=0, c=0):
        code.extend((op, a, b, c))

    def ldi(reg, value):
        emit(1, reg, value & 255, value >> 8)

    def label(name):
        labels[name] = len(code) // 4

    def jump(name):
        patches.append((len(code) + 1, 3, name))
        emit(11)

    def jnz(reg, name):
        patches.append((len(code) + 2, 2, name))
        emit(12, reg)

    ldi(10, 0xffff)
    ldi(9, 16)
    emit(7, 10, 10, 9)             # r10 = MMIO base
    if monitor:
        ldi(11, 4)
        ldi(8, 0x104)
        emit(2, 8, 10, 8)
        ldi(0, 0)
        emit(10, 0, 10, 0x20)
        ldi(2, 0)
        ldi(3, BOOT_WIDTH * BOOT_HEIGHT // 2)
        ldi(5, 1)
        label("copy")
        emit(9, 0, 2)
        emit(10, 0, 10, 0x24)
        emit(2, 2, 2, 11)
        emit(3, 3, 3, 5)
        jnz(3, "copy")
        emit(10, 0, 8)
        ldi(4, 72)
        label("settle")
        emit(13)
        emit(3, 4, 4, 5)
        jnz(4, "settle")
        emit(0)
    emit(14, 0)                    # Mount game and select SDK picture.
    label("poll")
    emit(9, 0, 10, 0x10)
    jnz(0, "input")
    emit(14, 1)                    # SDK frame service
    emit(13)
    jump("poll")
    label("input")
    emit(9, 1, 10, 0x14)
    emit(14, 2)
    jump("poll")
    for index, size, name in patches:
        code[index:index + size] = labels[name].to_bytes(size, "little")
    return bytes(code)


# Five-bit scanlines for the few ROM characters on the evaluation strip.
GLYPHS = {
    "A": (14,17,17,31,17,17,17), "B": (30,17,17,30,17,17,30),
    "C": (15,16,16,16,16,16,15), "D": (28,18,17,17,17,18,28),
    "E": (31,16,16,30,16,16,31), "F": (31,16,16,30,16,16,16),
    "I": (7,2,2,2,2,2,7), "L": (16,16,16,16,16,16,31),
    "T": (31,4,4,4,4,4,4), "N": (17,25,25,21,19,19,17),
    "V": (17,17,17,17,17,10,4), "K": (17,18,20,24,20,18,17),
    "O": (14,17,17,17,17,17,14), "P": (30,17,17,30,16,16,16),
    "S": (15,16,16,14,1,1,30), "Y": (17,17,10,4,4,4,4),
    "M": (17,27,21,21,17,17,17), "U": (17,17,17,17,17,17,14),
    "R": (30,17,17,30,20,18,17), "H": (17,17,17,31,17,17,17),
    "X": (17,17,10,4,10,17,17),
    "1": (4,12,4,4,4,4,14), "8": (14,17,17,14,17,17,14),
    ".": (0,0,0,0,0,6,6), ">": (16,8,4,2,4,8,16),
    "0": (14,17,19,21,25,17,14), "2": (14,17,1,2,4,8,31),
    "3": (30,1,1,14,1,1,30), "4": (2,6,10,18,31,2,2),
    "-": (0,0,0,14,0,0,0), " ": (0,)*7
}


def boot_image():
    pixels = bytearray(BOOT_WIDTH * BOOT_HEIGHT * 2)

    def draw_text(x, y, text, scale, color):
        dot = struct.pack("<H", color) * scale
        for char in text:
            for row, bits in enumerate(GLYPHS[char]):
                for col in range(5):
                    if bits & (16 >> col):
                        for line in range(scale):
                            dest = 2 * ((y + row * scale + line) * BOOT_WIDTH + x + col * scale)
                            pixels[dest:dest + 2 * scale] = dot
            x += 6 * scale

    def bar(x, y, w, h, color):
        line = struct.pack("<H", color) * w
        for row in range(y, y+h):
            start = 2 * (row * BOOT_WIDTH + x)
            pixels[start:start+len(line)] = line

    # Single-plane service card: alignment ticks, five luma steps and a ROM prompt.
    paper, dim, amber = 0x7398, 0x4690, 0x768c
    bar(0, 0, 320, 240, 0x0843)
    for x in (16, 299):
        for y in (16, 219):
            bar(x-3, y, 7, 1, dim)
            bar(x, y-3, 1, 7, dim)
    draw_text(28, 40, "FIELD STATION 32", 2, paper)
    draw_text(28, 62, "DEV KIT   -   IPL MONITOR  1.04", 1, amber)
    bar(28, 77, 264, 1, dim)
    draw_text(28, 98, "MAIN RAM     2048 K", 1, paper)
    draw_text(28, 113, "VIDEO        320 X 240", 1, paper)
    draw_text(28, 128, "BOOT UNIT    0", 1, paper)
    draw_text(28, 160, "IPL> BOOT 0", 1, amber)
    for n, tone in enumerate((4, 9, 15, 22, 29)):
        bar(232+12*n, 188, 12, 5, tone * 0x421)
    return bytes(pixels)


class ScriptPaths(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        if tag == "script" and "src" in dict(attrs):
            self.scripts.append(dict(attrs)["src"])


def cartridge_files(entry):
    html = entry.read_text(encoding="utf-8-sig")
    parser = ScriptPaths()
    parser.feed(html)
    # The loader treats the entry as index.html inside the cartridge.
    ordered = [("index.html", entry)]
    ordered += [(name, GAME / name) for name in parser.scripts]
    ordered += [(p.relative_to(GAME).as_posix(), p) for p in sorted((GAME / "lettering").glob("*.woff"))]
    for name in ("equipment.png", "title-stamp.png"):
        if name in html or any(name.encode() in p.read_bytes() for _, p in ordered if p.suffix == ".js"):
            ordered.append((name, GAME / name))
    for path in [GAME / "THIRD-PARTY.md", GAME / "three-LICENSE.txt", *sorted((GAME / "lettering").glob("*-OFL.txt")), *sorted((MACHINE / "vendor").glob("*LICENSE.txt"))]:
        ordered.append((path.relative_to(GAME).as_posix(), path))
    seen = set()
    for name, path in ordered:
        if name in seen:
            continue
        seen.add(name)
        if path.resolve().parent != GAME and GAME not in path.resolve().parents:
            raise ValueError(f"Asset outside release directory: {name}")
        data = path.read_bytes()
        # Git may check out text as CRLF. Normalize our text assets for reproducible ROMs.
        if path.suffix in (".html", ".js", ".md") and path.name != "three.min.js":
            data = data.replace(b"\r\n", b"\n")
        yield name, data


def make_cart(entry):
    kernel = subprocess.check_output([
        "node", "-e", "process.stdout.write(Buffer.from(require('./kernels.js').FieldKernels.program))"
    ], cwd=MACHINE)
    firmware, image, files = build_firmware(), b"", list(cartridge_files(entry))
    if any(name == "game/tales.js" for name, _ in files):
        tale_firmware = subprocess.check_output([
            "node", "-e", "process.stdout.write(Buffer.from(require('./tale-firmware.js').FieldTaleFirmware.program))"
        ], cwd=MACHINE)
        files.append(("machine/tale-firmware.bin", tale_firmware))
    result = bytearray(HEADER.pack(b"FC32", 1, len(firmware), len(kernel), len(image), len(files)))
    result.extend(firmware + kernel + image)
    for name, data in files:
        encoded = name.encode("utf-8")
        result.extend(struct.pack("<HI", len(encoded), len(data)))
        result.extend(encoded)
        result.extend(data)
    result.extend(struct.pack("<I", zlib.crc32(result)))
    return result


def make_bios():
    code = build_firmware(monitor=True)
    return struct.pack("<4sI", b"FSBI", len(code)) + code + boot_image()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--entry", type=Path, default=GAME / "index.html")
    parser.add_argument("--output", type=Path, default=GAME / "theseus.fc32")
    args = parser.parse_args()
    cart = make_cart(args.entry.resolve())
    args.output.write_bytes(cart)
    (MACHINE / "monitor.rom").write_bytes(make_bios())
    print(f"{args.output.name}: {len(cart):,} bytes | CRC32 {int.from_bytes(cart[-4:], 'little'):08X}")


if __name__ == "__main__":
    main()
