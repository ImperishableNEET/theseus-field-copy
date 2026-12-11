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
| 0x260, 0x264 | Relief Plane guest RAM base and mode (0 off, 1 frontier, 2 ferry) |
| 0x268, 0x26c | Signed Relief Plane world origin, X and Z in paces |
| 0x270, 0x274 | Survey cell pitch and near sample distance in paces |
| 0x278, 0x27c | Relief Plane background pixels written and cells read in the last draw |

The experimental Relief Plane reads a 256 × 256 survey map at guest address
0x1e0000. Each two-byte cell holds an elevation bias of 24 in quarter-pace
steps and an RGB332 pen, with pen zero marking gaps. The cartridge updates
the map when its streamed window moves. The device steps through 64 distance
bands across 160 two-pixel columns, using fixed-point map addressing and a
per-column skyline. It writes depth alongside color so nearer triangles can
cover the distant terrain. Low cells take more of the fog pen than ridges.
The device is available in software video. Append `?relief=off` for a comparison.
The [contour comb](CONTOUR.md) uses the same samples to separate wet bank
from dry ground on the ferry approach. Append `?comb=off` to bypass that
comparison while keeping the Relief Plane enabled.

The outdoor sky compositor writes the RGB555 background ahead of terrain.
It samples the cartridge's repeating 128 × 64 two-channel sky plate in
two-pixel blocks, then projects the star catalog, planets and phase-lit
discs at native pixel size. Weather varies cloud cover and tints the
horizon. The cartridge supplies the field clock and orbital directions.
The boot card and painted title keep their own background sources.

The [IWAD player](iwad/README.md) uses the station's native indexed scanout.

Battery memory has 512 KiB. The lower 384 KiB holds the game's sorted key/value save image. The upper 128 KiB is cartridge scratch storage with the same persistence. The browser supplies the backing store. If storage is unavailable the machine can still run with volatile saves.

## Boot and cartridge

The 24-byte little-endian header begins with ASCII `FC32`, followed by five 32-bit values giving version, firmware length, kernel length, boot artwork length and file count. Firmware, kernels and boot artwork follow in that order. Each file has a 16-bit UTF-8 path length, a 32-bit data length, path bytes and data bytes. A final CRC32 covers all preceding bytes.

On reset, the CPU executes the independent FSBI monitor ROM in `machine/monitor.rom`. It paints a full RGB555 service card and holds it for 72 vertical blanks. The loader then validates the cartridge and transfers control to its entry program, which calls SYS 0 to mount the game. The boot-artwork field of a current cartridge is empty. SYS 1 and SYS 2 service frame and input dispatch. Player acceleration and braking and the director's random-number step execute on the same emulated CPU as the monitor. World generation, combat, collision and audio sequencing execute as cartridge scripts through the SDK. The implementation models functional behavior. Hardware timing, production cost and feasibility on physical silicon remain unmeasured.

Rebuild the ROM with `python machine/build_cart.py` from the release directory. The Node checks in `machine/test-*.cjs` cover instruction execution, cartridge boot, native gameplay kernels, the triangle device and battery memory.

## Lake tale bank, version 2

The cartridge reserves 1,314 bytes at battery offsets 0x60000–0x60521 inclusive.
The guest can seek with port 0x28 and read via 0x2C. The host observes events and
updates the bytes. The lower dictionary and scratch from 0x60522 onward are unchanged.
A missing battery, unrecognized format or conflicting write leaves the recorder
running in memory only. A new world seed starts an empty history on its first event.

All multibyte fields are little-endian. The 16-byte header contains ASCII TALE at
0, version u8 at 4, count u8 at 5, two reserved bytes at 6, seed u32 at 8 and last
event ordinal u32 at 12. Up to 64 records follow in chronological order.

| Byte | Type | Meaning |
| --- | --- | --- |
| 0 | u8 | Category 1–9 in order pair, leave, return, repeat, wait, fork, ride, drain, shaft |
| 1 | u8 | Place 0–11 in order unknown, wood, sand, quay, shelf, landing, jetty, house, shaft, intake, country, ferry |
| 2 | u8 | Entity 1–5 in order latch, fork, ferry, drain, shaft |
| 3 | u8 | Decay class 0–3 |
| 4 | u32 | Event ordinal, independent of frame rate and time away |
| 8 | u16 | Bits 0–6 knock, wait, return, listen, look, cross, drain. Higher bits reserved |
| 10 | u8 | Base significance |
| 11 | u8 | Expression uses |
| 12 | u16 | Knock interval in ms for pair, repeat and wait, packed fork outcome below, otherwise zero |
| 14 | u16 | Reserved, zero |

The first 1,040 bytes retain the version 1 header and record structure.
At 0x60410 each of 64 slots has a u32 predecessor ordinal for the same latch.
Zero means no verified predecessor. At 0x60510 and 0x60519 the wood and sand
latches each store the first pair ordinal (u32), latest event ordinal (u32)
and latest category (u8). A missing link breaks the sequence even if two
surviving records are neighbors. The initial interval comes from the original
pair while it survives. Version 1 observations load without inferred links.
An occupied extension prevents migration and keeps new observations volatile.

Fork bits 0–3 record roof visible, looked, ferry audible and familiar respectively.
Bits 4–6 encode exit (0 unknown, then north, east, south, west). Bits 7–10 are
arrival and 11–14 origin, using the place codes. Bit 15 is reserved. Audibility
does not set listen. Visibility alone does not set look. The recorder rebuilds
relative weights for repeated knock intervals, active looking and familiar routes
from surviving observations, with one starting vote each. It counts repeat followed
by wait at the same latch separately. These estimates never drive the director.

On insertion into a full bank the oldest tie loses among the lowest scores of
base / ((1 + uses) × (1 + age / (16 × 2^decay))). Unused memories can disappear.
There is no periodic recorder tick. Observation, scoring and battery writes happen
on events. Only an expanded debug panel polls, four times a second.

Append **?tales=1** to the station or portable HTML address. Open **Tale trace**
at lower left to see the last 32 observations, retained records and director log.
The live trace resets on reload. At the wood latch knock twice about 640 ms apart,
move over eight paces away, return within 2.5 paces, repeat and stand still for
both answering taps. The existing taps work in either mode. Only debug mode
selects the null motif stub and charges a use to the wait. The next eligible
wait must be at least six events plus three per retained used wait (maximum 24)
after the previous use.

Run `node machine/test-tales.cjs --trace` from the repository root for the fixed-seed
replay of latch inputs through the director, including interruption and cooldown.
This replays timed samples only. It does not capture a full play session.

District records reuse the version 1 layout. Places 12–14 are Lime Row, Kettle
Bank and cart ford. Category 10 (entity 6) logs a resident arrival within eight
paces, once per trip type per field day while loaded. Outcomes 1–3 are the repair
board delivery, basket visit and later visit respectively. Proximity does not
prove attention. Category 11 (entity 7) records bank-to-bank passage along a ford.
Bits 0–1 are ordinary, low or high stage (0–2), bit 2 is direction in road-local
coordinates and bits 3–15 are a short site hash, unsuitable as a unique ID.
Neither event changes the lake hypotheses or unlocks an expression.

### Display transfer RAM

Both pixel formats share a flip-latched RGB transfer stage. Offset 0x12c
bit 0 enables it (reset off). Write an input intensity to 0x130, then a
0x00RRGGBB word to 0x134. Writes advance the cursor modulo 256. Reads do
not advance it. All three 256-byte tables start as identity ramps. Each
output channel looks up its own input intensity independently, after RGB555
bit replication or indexed palette lookup. Changes appear at the next flip.
They leave both video banks, raw palette reads and separate lettering alone.

Theseus programs the 32 reachable input intensities for each new wash
level. The pause and chart filters still mix channels before scanout and
bypass the transfer stage. The IWAD cartridge programs all 256 entries for
brightness, preserving palette animation. Run `node machine/test-transfer.cjs`
from the repository root to compare all 32,768 colors at each wash level
with the original software filter and check indexed readback and latching.
