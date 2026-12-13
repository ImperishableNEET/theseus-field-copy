"""Build the Theseus native N32 program and append the scene SDK volume."""

import argparse
import hashlib
import os
from pathlib import Path
import re
import runpy
import struct
import subprocess
from tempfile import TemporaryDirectory


SOURCE = Path(__file__).resolve().parent
GAME = SOURCE.parent.parent
TOOLCHAIN = SOURCE / "toolchain"
LEGACY_SCRIPTS = (
    "machine/cpu.js", "machine/assembler.js", "machine/tale-firmware.js",
    "machine/tale-guest.js", "machine/kernels.js",
)
SCENE_ASSETS = (
    "machine/n32/scene.js", "machine/n32/kernels.js", "machine/n32/tales.js",
    "field-keyboard.js", "machine/audio-panel.js", "machine/pcm.js",
    "machine/save.js", "machine/geometry-unit.js", "machine/geometry-unit.wasm",
    "machine/raster.js", "machine/relief-plane.js", "machine/field-video.js",
    "machine/field-overlays.js", "machine/vendor/sval-0.6.12.js",
)


def append_scene(image, entry):
    collect = runpy.run_path(str(SOURCE.parent / "build_cart.py"))["cartridge_files"]
    files = {name: data for name, data in collect(entry) if name not in LEGACY_SCRIPTS}
    for name in LEGACY_SCRIPTS:
        pattern = rb'<script\s+src=["\']' + re.escape(name.encode()) + rb'["\']\s*>\s*</script>'
        files["index.html"] = re.sub(pattern, b"", files["index.html"])
    for name in SCENE_ASSETS:
        if name not in files:
            data = (GAME / name).read_bytes()
            files[name] = data.replace(b"\r\n", b"\n") if name.endswith(".js") else data

    directory = len(image)
    for name, data in files.items():
        name_bytes = name.encode("utf-8")
        image.extend(struct.pack("<HI", len(name_bytes), len(data)))
        image.extend(name_bytes)
        image.extend(data)
    image.extend(struct.pack("<4sIII", b"THSD", 1, directory, len(files)))
    struct.pack_into("<I", image, 8, len(image))
    struct.pack_into("<2I", image, 16, 0x80000, 1)


def build(zig, sdk, entry, output, temporary):
    native = runpy.run_path(str(sdk / "build_n32.py"))
    if subprocess.check_output([zig, "version"], text=True).strip() != "0.13.0":
        raise ValueError("N32 requires Zig 0.13.0")
    flags = [
        "-target", "mipsel-freestanding-none", "-mcpu=mips1+soft_float+noabicalls",
        "-mabi=32", "-msoft-float", "-mno-abicalls", "-G0", "-fno-pic", "-fno-pie",
        "-ffreestanding", "-fno-stack-protector", "-mno-check-zero-division",
        "-Os", "-Wall", "-Wextra", "-I", sdk / "n32",
    ]
    objects = []
    for source in (sdk / "n32" / "crt0.S", *(SOURCE / name for name in ("firmware.c", "kernels.c", "tales.c"))):
        obj = temporary / source.with_suffix(".o").name
        subprocess.run([zig, "cc", *flags, "-c", source, "-o", obj], check=True)
        objects.append(obj)
    elf = temporary / "theseus.elf"
    linker = temporary / "cartridge.ld"
    # Keep globals below the tale mailbox and the stack below the dev-link
    # mailbox at 0x1cfe00 and the Relief map at 0x1d0000.
    script = (sdk / "n32" / "cartridge.ld").read_text(encoding="utf-8")
    marker = '    /DISCARD/'
    if marker not in script:
        raise ValueError("Cannot find N32 linker assertion insertion point")
    top = "__stack_top = ORIGIN(RAM) + LENGTH(RAM);"
    if top not in script:
        raise ValueError("Cannot find N32 stack definition")
    script = script.replace(top, "__stack_top = 0x1cfe00;")
    linker.write_text(script.replace(marker,
        '    ASSERT(__bss_end <= 0x60000, "Theseus globals overlap shared RAM")\n\n' + marker),
        encoding="utf-8")
    subprocess.run([zig, "ld.lld", "-m", "elf32ltsmip", "-T", linker, *objects, "-o", elf], check=True)
    image, words = native["pack_cartridge"](elf.read_bytes())
    append_scene(image, entry)
    native["validate_cart_header"](image)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(image)
    sha256 = hashlib.sha256(image).hexdigest()
    output.with_suffix(output.suffix + ".sha256").write_text(sha256 + "\n", encoding="ascii")
    print(f"{output}: {len(image):,} bytes, {words:,} checked MIPS I words\nSHA-256 {sha256}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--zig", default=os.environ.get("ZIG", "zig"))
    parser.add_argument("--sdk", type=Path, default=TOOLCHAIN,
                        help="Production Field Station 32 machine directory (defaults to the pinned toolchain)")
    parser.add_argument("--entry", type=Path, default=GAME / "index.html")
    parser.add_argument("--output", type=Path, default=GAME / "theseus.n32")
    args = parser.parse_args()
    zig = Path(args.zig).resolve() if Path(args.zig).is_file() else args.zig
    try:
        with TemporaryDirectory(prefix="theseus-n32-") as directory:
            build(zig, args.sdk.resolve(), args.entry.resolve(), args.output.resolve(), Path(directory))
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Theseus cartridge build failed: {error}\n")


if __name__ == "__main__":
    main()
