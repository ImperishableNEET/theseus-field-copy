# Field Station 32

Field Station 32 is the development kit used to build and test Theseus Field Copy for an unreleased home console. This browser implementation boots a binary cartridge, runs its monitor and gameplay kernels, and presents the game through a double-buffered 320 × 240 display. It uses a high-level SDK for the scene graph, game scripts, sampled music and text. Those services use host memory outside the guest RAM budget.

## Running the machine

Open `emulator.html` from the release's static server, or open the self-contained HTML produced by `build_portable.py`. Both boot the same cartridge. The emulator's software video mode works without WebGL. Widescreen changes the camera composition and stretches the native raster to the selected aspect. The direct browser edition in `index.html` also offers a wider internal raster and the enhanced ferry presentation.

Append `?engine=reference` to run the cartridge's game scripts through the bundled Sval interpreter. The default uses the browser JavaScript engine for these scripts. Both run the same native monitor and kernels. Append `?video=assisted` for the WebGL display path. The two switches can be combined using `&`. The cartridge loader is for trusted local game code and does not isolate untrusted cartridges.

## Processor and video

The CPU has sixteen unsigned 32-bit registers, 2 MiB of little-endian data RAM, a separate instruction ROM and four-byte instructions. The program counter counts instructions. Opcodes 0 through 15 are HALT, immediate load, ADD, SUB, AND, OR, XOR, SHL, SHR, word load, word store, jump, branch-if-nonzero, WAIT, SYS and low-word multiply. A dispatch budget bounds each CPU slice. WAIT returns control to the vblank scheduler.

The two RGB555 color banks occupy 150 KiB each. The triangle device implements a top-left fill rule, interpolated color, affine nearest-neighbor textures and depth testing. Its software implementation uses a floating-point depth buffer. The scene SDK transforms and clips the actual game's mesh data and submits triangles directly to this rasterizer. The boot firmware writes pixels through the VRAM aperture. The compositor handles the directional painted horizon and the game's text plane.

Device register offsets below are relative to `0xffff0000`.

| Offsets | Function |
| --- | --- |
| 0x10, 0x14 | Pending controller edges and next encoded edge |
| 0x20, 0x24 | VRAM byte address and auto-incrementing packed pixel pair |
| 0x28, 0x2c, 0x30 | Battery memory address, data and commit |
| 0x100, 0x104, 0x108, 0x10c | Select draw bank, present, held buttons, fill bank |
| 0x110–0x11c | Frequency and control for each of two oscillator voices |
| 0x200, 0x204, 0x208 | Clear, submit triangle, triangle count |
| 0x220, 0x230, 0x240 | Three vertex records containing packed XY, depth, color and UV |

Battery memory has 512 KiB. The lower 384 KiB holds the game's sorted key/value save image. The upper 128 KiB is cartridge scratch storage with the same persistence. The browser supplies the backing store. If storage is unavailable the machine can still run with volatile saves.

## Boot and cartridge

The 24-byte little-endian header begins with ASCII `FC32`, followed by five 32-bit values giving version, firmware length, kernel length, boot artwork length and file count. Firmware, kernels and boot artwork follow in that order. Each file has a 16-bit UTF-8 path length, a 32-bit data length, path bytes and data bytes. A final CRC32 covers all preceding bytes.

On reset, the CPU executes the independent FSBI monitor ROM in `machine/monitor.rom`. It paints a full RGB555 service card and holds it for 72 vertical blanks. The loader then validates the cartridge and transfers control to its entry program, which calls SYS 0 to mount the game. The boot-artwork field of a current cartridge is empty. SYS 1 and SYS 2 service frame and input dispatch. Player acceleration and braking and the director's random-number step execute on the same emulated CPU as the monitor. World generation, combat, collision and audio sequencing execute as cartridge scripts through the SDK. The implementation models functional behavior. Hardware timing, production cost and feasibility on physical silicon remain unmeasured.

Rebuild the ROM with `python machine/build_cart.py` from the release directory. The Node checks in `machine/test-*.cjs` cover instruction execution, cartridge boot, native gameplay kernels, the triangle device and battery memory.
