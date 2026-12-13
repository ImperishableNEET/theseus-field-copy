# Field Station 32

Field Station 32 is the development kit used to build and test Theseus Field Copy for an unreleased home console. This browser implementation boots a binary cartridge, runs its monitor and gameplay kernels, and presents the game through a double-buffered 320 × 240 display. It uses a high-level SDK for the scene graph, game scripts, sampled music and text. Those services use host memory outside the guest RAM budget.

## Running the machine

Open `emulator.html` from the release's static server, or open the self-contained HTML produced by `build_portable.py`. Both boot the same cartridge. The emulator's software video mode works without WebGL. Widescreen changes the camera composition and stretches the native raster to the selected aspect. The direct browser edition in `index.html` also offers a wider internal raster and the enhanced ferry presentation.

Append `?engine=reference` to run the cartridge's game scripts through the bundled Sval interpreter. The default uses the browser JavaScript engine for these scripts. Both run the same native monitor and kernels. The Theseus cartridge presents at 60 Hz by default. The software video device accelerates standard mesh transforms, RGB555 rasterization and shore sampling with a bundled WebAssembly implementation. Custom materials and unsupported submissions use the JavaScript device on the same buffers. The JavaScript implementation also runs the full scene if WebAssembly is unavailable. Append `?video=assisted` for the WebGL display path. The two switches can be combined using `&`. The cartridge loader is for trusted local game code and does not isolate untrusted cartridges.

## Processor and video

The CPU has sixteen unsigned 32-bit registers, 2 MiB of little-endian data RAM, a separate instruction ROM and four-byte instructions. The program counter counts instructions. Opcodes 0 through 15 are HALT, immediate load, ADD, SUB, AND, OR, XOR, SHL, SHR, word load, word store, jump, branch-if-nonzero, WAIT, SYS and low-word multiply. A dispatch budget bounds each CPU slice. WAIT returns control to the vblank scheduler.

The two RGB555 color banks occupy 150 KiB each. The triangle device implements a top-left fill rule, interpolated color, selectable affine or block-perspective nearest-neighbor textures and depth testing. Its software implementation uses a floating-point depth buffer. The scene SDK transforms and clips the actual game's mesh data and submits triangles directly to this rasterizer. The boot firmware writes pixels through the VRAM aperture. The compositor handles the directional painted horizon and the game's text plane.

### Perspective texture spans

The software Theseus renderer enables bit 0 of 0x20c on startup. Use
`?perspective=off` for the affine comparison. The texture unit steps U/Z,
V/Z and 1/Z over each covered scanline and reconstructs texel coordinates
at the ends of blocks of up to eight samples. It halves the interval when
the chord error bound exceeds half a texel on either axis. Depth, lighting,
coverage and mip selection retain their existing rules. The guest triangle
command currently submits solid colors. The scene SDK provides texture data.
Quake uses its own WASM perspective span renderer and submits finished
indexed frames through the display device.

### Bounded scenery submission

The geometry SDK accepts a group and its local axis-aligned box through
`group.userData.fieldSceneryBox = new THREE.Box3(min, max)`. The cartridge owns
the bound. It must enclose all drawable descendants in every visible state,
including all instances. Use the command for scenery whose subtree has no
scene-wide effects such as light collection, wake registration or LOD updates.
Remove the bound or enlarge it before attaching or moving content outside it.

During collection, the SDK transforms the local box into homogeneous clip
coordinates using the current model-view-projection matrix. It computes
independent extrema along X, Y, Z and W. Minima round down and maxima round up
to signed 16.16. Overflow leaves the group visible.

The raster device accepts seven signed 32-bit operands, in order: X minimum,
X maximum, Y minimum, Y maximum, Z minimum, Z maximum and W maximum. Supply
ordered intervals in homogeneous coordinates before perspective division.
Writing any value to the command port latches the visibility bit for readback.
A negative W maximum rejects immediately. Each XYZ interval must intersect
[-Wmax, Wmax] to survive. Boundary contact passes. Some shapes outside the
frustum pass because their coordinate extrema come from different corners.

Guest programs can submit the operands through MMIO. The scene SDK calls the
same device comparator directly, keeping the guest staging words and result
intact. A rejection skips the subtree before mesh sorting and triangle
submission. Surviving groups use ordinary child visibility, layers and mesh
tests. The matrix update still precedes collection.

The returned picture statistics expose `visited` (collection entries, including
hidden nodes) and `groupsCulled` (rejected bounded groups). The station forwards
these in `stats.lastPicture`. Theseus supplies one bound per ford-district house,
including its optional foundation and repair beam.


Device register offsets below are relative to `0xffff0000`.

| Offsets | Function |
| --- | --- |
| 0x10, 0x14 | Pending controller edges and next encoded edge |
| 0x20, 0x24 | VRAM byte address and auto-incrementing packed pixel pair |
| 0x28, 0x2c, 0x30 | Battery memory address, data and commit |
| 0x100, 0x104, 0x108, 0x10c | Select draw bank, present, held buttons, fill bank |
| 0x110–0x11c | Frequency and control for each of two oscillator voices |
| 0x20c | Texture interpolation. Bit 0 enables block perspective for SDK textured triangles. Reset value 0 selects affine UV. |
| 0x200, 0x204, 0x208 | Clear, submit triangle, triangle count |
| 0x220, 0x230, 0x240 | Three vertex records containing packed XY, depth, color and UV |
| 0x260, 0x264 | Relief Plane guest RAM base and mode (0 off, 1 frontier, 2 ferry) |
| 0x268, 0x26c | Signed Relief Plane world origin, X and Z in paces |
| 0x270, 0x274 | Survey cell pitch in bits 0-7, RGB555 format in bit 8, and near sample distance in paces |
| 0x278, 0x27c | Relief Plane background pixels written and cells read in the last draw |
| 0x290�0x2a8 | Seven geometry box operands, signed 16.16, read/write |
| 0x2ac | Write to test the staged box, read the last result (1 potentially visible, 0 outside) |

The experimental Relief Plane reads a 256 x 256 survey map. Each cell holds
elevation in quarter-pace steps with a bias of 24. The two-byte RGB332 format
uses guest address 0x1e0000. The three-byte RGB555 format uses address 0x1d0000
and stores the color little-endian. Pen zero marks gaps in both formats.
The cartridge updates the map when its streamed window moves. The device steps through 64 distance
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

On reset, the CPU executes the independent FSBI monitor ROM in `machine/monitor.rom`. It paints a full RGB555 service card and holds it for 72 vertical blanks. The loader then validates the cartridge and transfers control to its entry program, which calls SYS 0 to mount the game. The boot-artwork field of a current cartridge is empty. SYS 1 and SYS 2 service frame and input dispatch. The monitor, the director's random-number step and ordinary on-foot locomotion run on the same emulated CPU. Guest kernels update heading and pace, test nearby solid and actor shapes, and commit each clear axis step. The SDK supplies terrain and water gates, nearby shape geometry and local projections. World generation, mounted and combat movement, the locked-target orbit, and audio sequencing execute as cartridge scripts through the SDK. The implementation models functional behavior. Hardware timing, production cost and feasibility on physical silicon remain unmeasured.

The portable builder includes the checked-in geometry module. To rebuild it after changing its C source, run this from the release directory with a WebAssembly-targeting Clang and LLD (or substitute `zig cc` for `clang`).

```sh
clang -target wasm32-freestanding -O3 -ffp-contract=off -fno-math-errno -nostdlib -Wl,--no-entry,--strip-all,--export=plane,--export=draw,--export=rasterCount,--export=shore,--export=shoreTable,--export=__heap_base,--initial-memory=33554432 machine/geometry-unit.c -o machine/geometry-unit.wasm
node machine/test-geometry-unit.cjs
```

The quarry headgate uses the same stock CPU. Its cartridge routines accept or reject a crank command, toggle the requested draw flag, advance the board, and test its oriented footprint. RAM words at `0x120` and `0x124` hold the draw flag and Q8.24 lift. The board clears its footprint at seven-eighths lift and pauses at that height if it is closing over the surveyor. The two guideposts stay solid. The SDK supplies crank inventory, animation eligibility, time and local projections. It mirrors an accepted draw command to the existing basin record and uses the returned lift for the board, water, and millwheel. The reference path runs the same behavior in the SDK. The quarry freight slab gate is a separate fixture.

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

### Tale recorder on the FieldCPU

The guest recorder runs by default. Use `?tales=host` for the integer host
reference or `?tales=guest` to select guest execution explicitly. Both modes
can display the trace. The existing `?tales=1` mode also enables the debug
expression stub.

The existing 1,314-byte v2 bank lives in guest scratch RAM at
`0x60000-0x60521`. The mailbox starts at `0x60580`, and a 32-slot ring of
32-byte entries starts at `0x60600`. The assembled firmware is 2,208 bytes.
The SDK sends sensed observations, supplies eligibility and expression
selection, and mirrors completed bytes into battery storage. The FieldCPU
packs and appends records, evaluates interest with exact integer cross
products, culls and compacts, and updates evidence counts. It also records
the use when the SDK selects an expression. The bridge resumes a partial
event on the next blank and reserves 1,024 dispatches for other work in that
blank. The total scheduler cap is 100,000 guest dispatches.

| Stock CPU replay | Mean tale dispatches per measured blank | Peak |
| --- | ---: | ---: |
| 459 observations, one per blank | 11,732.3 | 15,674 |
| 40-observation full-bank burst across six blanks | 81,945.2 | 98,976 |

The burst begins with only 500 dispatches available to the tale recorder.
The regular replay compares scratch bytes with the host after each event.
The burst compares the final bank and trace after all events drain.
`window.fieldStation.profile` reports the live tale dispatch count for the
last blank, session peak and session average including idle blanks.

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

### Edge-directed line doubler

Bit 0 of 0x138 enables 640×480 scanout on the next flip. Reset selects
320×240. Two line delays supply the four cardinal neighbours of each pixel.
Where perpendicular neighbours match, the corresponding output quadrant
takes their colour, unless either opposite pair also matches. All other
quadrants repeat the centre pixel. Comparisons use display colours after
the CLUT, aspect correction and transfer stage. Framebuffer addressing,
depth and guest fill rate stay at their original resolution.

Theseus enables the doubler before drawing the separate 640×480 lettering
plane. The IWAD SDK requests it on its indexed frame submission. Older
three-argument indexed cartridges retain 320×240 output. The station URL
option `?scanout=raw` selects the original scanout for either SDK path.
The design follows the EPX technique described in
[MacTech's 1999 article on blitting](https://preserve.mactech.com/articles/mactech/Vol.15/15.06/FastBlitStrategies/index.html).

### Per-line horizontal scroll

Both pixel formats have 240 signed nine-bit horizontal offsets, one for
each native display line. Write the line number to 0x140 (modulo 240).
Writing 0x144 stores bits 0–8 and advances the cursor, wrapping at 240.
Reading returns those nine bits and preserves the cursor. Bit 0 of 0x13c
enables line scroll. Reset clears the table and disables scrolling.

On flip, a positive offset moves the row right, wrapping pixels across
the 320-pixel aperture. The stage follows indexed aspect correction and
precedes edge doubling. VRAM and the previous presentation remain intact
until the next flip redraws scanout from VRAM. Cartridges can upload a
240-element array with `fieldLineScroll(offsets)` or disable the stage
with `fieldLineScroll(null)`. A band of varying offsets can refract a
water surface or distort an indexed corridor during a teleport.


### Survey loupe

The scanout address generator repeats a 48x48 source tile within a circular
96-pixel aperture. Bit 0 of 0xffff0148 enables it. Register 0xffff014c holds
the center (X in bits 0-8, Y in bits 16-23), initially (160,120). Each flip
samples the registers. Source samples clamp at the display edge; the output
aperture clips. Surrounding terrain retains its original scale.

The hypothetical circuit uses a 96-entry half-span ROM, pixel and line repeat
counters and a tile store (4.5 KiB at RGB555). It follows line scroll and
precedes edge doubling and SDK lettering. In Theseus, press V or C-up for
eye-level survey. E, Space or pad A raises or lowers the loupe.


### Stereo room return

A mono send feeds 4,096 signed 16-bit words at 16 kHz (8 KiB). Write the
near and far tap distances to 0xffff0150 (12 bits each, near in the low
bits; zero reads one sample back). Write wet level in the low byte and
feedback in the next byte at 0xffff0154, both in units of 1/256. Feedback
saturates at 96. The near reflection favors the left channel; a darker,
quieter reflection arrives on the right. Filtered feedback returns to RAM.
The dry stereo path retains its panning and attack.

The SDK function fieldRoomProfile selects the following cartridge presets:

| Space | Near / far (ms) | Feedback / wet (out of 256) |
| --- | --- | --- |
| Open ground | silent | 0 / 0 |
| Tight room | 21 / 34 | 34 / 34 |
| Cave | 38 / 61 | 76 / 53 |
| Canyon | 71 / 115 | 47 / 42 |

The gain ramps down in 128 sound ticks (8 ms), changes the taps, and ramps up
in another 128. Consecutive writes during the fade select the latest pair.
The direct sound stays at its original level. In Doom, positioned PCM plays
into this send. The OPL score bypasses the reflections. The stereo tone
stage described below processes the combined output, including the music.
Theseus selects the same presets for its enclosed buildings and terrain.

The FS32 rate, RAM size and tap layout are fictional design choices.
A period precedent is the PlayStation SPU's use of sound RAM for its reverb
work area, described in [Sony's March 1996 developer conference sound notes,
p. 41](https://psx.arthus.net/sdk/Psy-Q/DOCS/CONF/SCEA/sound.pdf#page=41).

### Stereo tone stage

Register 0xffff0158 packs three unsigned Q2.6 gains, bass in bits 0-7,
middle in bits 8-15, and treble in bits 16-23. Reset gains are 64/64/64.
A pair of single-pole filters per channel splits the signal near 185 Hz
and 1850 Hz. Rates are converted to Q15 coefficients for the audio clock.
A signed integer accumulator retains each filter state. The treble gain
above unity also boosts the portion of a bright attack that exceeds twice
its recent envelope. The 8 ms attack and 31 ms release settle on sustained
notes. The last quarter of the output range uses a 2:1 knee and saturates
at the DAC limit. Original stereo panning carries through both channels.

Doom requests bass/mid/treble gains of 111/48/92. Theseus requests
84/57/73. The original FS32 voicing combines the attack detector and
tone control; Web Audio hosts its fixed-point signal path. Period design
references include the [Sega Saturn SCSP mixer manual](https://docs.exodusemulator.com/Archives/SSDDV1R1E/c/c08/hon/p043.htm)
and the bass and treble controls in [Creative's Developer Information
Pack, pp. 45-46](https://www.phatcode.net/res/244/files/adip301.pdf#page=45).


### Music and effects buses

`fieldAudioMixer(context, master, profile)` supplies stereo `music` and
`effects` inputs. Both start with the selected tone profile. The available
profiles are `flat` (64/64/64), `arcade` (111/48/92) and `field` (84/57/73).
Calling `setMusicProfile(name)` changes only the music strip. Feed the effects
room return into the effects strip so its trim controls dry and reflected sound
together. The strips sum into the same two-slope DAC limiter.

| Register | Format and behavior |
| --- | --- |
| 0xffff015c | Music trim in the low 16 bits and effects trim in the high 16 bits. Unsigned Q8.8, reset 256 per strip, maximum 512 (2�). |
| 0xffff0160 | Music peak, left in the low 16 bits and right in the high 16 bits. Unsigned Q4.12, with 4096 equal to full scale. Reading clears both channels of this register. |
| 0xffff0164 | Effects peak, same format and read behavior as the music peak. |

`setTrims(music, effects)` sets linear gains. Each strip holds its largest
absolute sample after trim and tone, before summation. Meter updates arrive
about 30 times per second. `readPeaks()` returns linear `music` and `effects`
left/right pairs and clears the SDK peak hold. Register reads and SDK reads
have independent holds. The first mixer on the device owns the registers.
Additional SDK mixers support independent reference monitoring.

The mixer's `ready` promise resolves to true when its worklet is connected.
A host without worklet support passes both trimmed inputs through dry and
resolves `ready` to false. Tone, peak metering and the DAC limiter require
the worklet.

### PCM sample voices

The SDK exposes a 24-voice PCM unit through `FieldPcmVoices(outputRate)`.
Each voice reads mono samples at an independent pitch and mixes into left and
right outputs. It has one-shot and forward-loop playback, linear interpolation,
equal-power pan, and a short programmable release. At capacity, a releasing
voice is reclaimed first, otherwise the oldest voice is reclaimed. Cartridge
buffers may store signed 8-bit PCM or 8-bit logarithmic PCM and expand them with
`fieldDecodePcm(bytes, 's8' | 'log8')`.

`start({pcm, sampleRate, loopStart, loopEnd}, {rate, gain, pan})` returns a
voice whose pitch, level and pan can be updated. Loop endpoints are source
frame indices and the end is exclusive. `stop(voice, seconds)` releases it,
and `render(left, right)` adds to the output buffers. A cartridge can install
the same implementation in its AudioWorklet using `fieldPcmSource`. The
voice unit lives in the browser SDK outside guest CPU and RAM accounting.
Doom uses it for the sampled bank, and Theseus uses its PCM decoder for its
existing recorded voices.

#### Clocked voice sequences

A cartridge can latch a repeating table of 1-16 pitch/level pairs onto a live
PCM voice. An optional third value (-64 to +64) offsets the step pan from
its moving source, clipped at the speaker edges. A pair of steps such as
`[[0,64,-32],[12,16,48]]` calls from one side and answers an octave up from
the other, while using one continuous sample cursor. For example, `unit.setSequence(voice, [[0,64],[4,48],[7,48]], 960)`
cycles a major arpeggio every 60 ms at 48 kHz. Each entry holds for 960 output
frames, even across worklet blocks. Pitch is an integer semitone offset from
the live rate (-24 through +24). Level multiplies live gain (0-64, with 64 at
unity). Silent steps keep the sample moving. Reprogramming starts the table
at step zero while preserving sample position. The divider accepts 1-65535
output frames. Passing null clears the table. Invalid writes return false and
preserve the running table.

The [SoundTracker v2 manual](https://github.com/cmatsuoka/tracker-history/blob/master/reference/amiga/soundtracker/Soundtracker_v1-v9/Soundtracker_v2.doc)
describes tick-driven arpeggios. Commodore's [Amiga Hardware Reference Manual,
chapter 5](https://www.ikod.se/wp-content/uploads/2020/08/Amiga_Hardware_Reference_Manual_3rd_Edition.pdf#page=164)
describes driving period and volume from an attached channel. FS32 gives each
PCM voice a small local table and divider, keeping all 24 voices available.

The optional fourth `setSequence` argument sets a pan slew time in output
frames. A zero slew keeps the original stepped response.

#### Stem stereo reply

The shared mixer exposes `setStereoReply(music, effects)` with independent
normalized send levels from 0 to .25, latched to Q0.8. Each stem has a stereo
Q1.15 ring with two fixed taps. The nearer tap stays in the original
channel. The farther tap feeds the opposite channel at a lower level, with a
93 ms side clock and an 18 ms gain slew. There is no feedback. The direct
signal keeps its timing. At 48 kHz the two rings occupy 48 KiB. Music uses
72/107 ms tap spacing and effects use 33/57 ms. Enabling the return clears
old history. Reply audio passes through the same stem meter and output limiter.

#### Voice acoustics

The browser SDK exposes `fieldSpatialVoice(context, source, dryBus,
reflectionBus)`. Each opt-in voice has 8-bit filter brightness, signed
dry and reflection pan, a Q0.8 reflection send, and an early delay
quantized in 16 kHz ticks. The browser graph models a two-pole low-pass on
the direct voice, plus a damped delayed copy. New targets are slewed
during playback. A full-brightness voice retains its original timing, and
zero send avoids allocating a reflection path. A channel can drain its
delay after the source ends. Cartridge software supplies the pan, brightness
and reflection parameters from its own scene or level geometry.

### Span blitter and four indexed sheets

A horizontal span blitter shares the two RGB555 display banks. In indexed
mode the first 128,000 bytes of each 153,600-byte bank hold two contiguous
320 × 200 sheets. Sheets 0/1 share bank 0 and sheets 2/3 share bank 1.
The original indexed aperture still addresses the first sheet of its selected
bank. RGB and indexed views alias the same physical memory. Switching views
requires the cartridge to manage these aliases.

| MMIO | Access | Operand |
| --- | --- | --- |
| 0x170 | R/W | Source location |
| 0x174 | R/W | Destination location |
| 0x178 | R/W | Fill index, OR mask or transparent key (8 bits indexed, 15 bits direct) |
| 0x17c | W | Issue span. Length in bits 0–8, operation in bits 12–14, RGB555 mode in bit 15 |
| 0x17c | R | Number of positions processed by the most recent MMIO command, including transparent skips |
| 0x180 | W | Present indexed sheet in bits 0–1 using the current CLUT |

Locations pack page in bits 24–25, unsigned row in bits 16–23, and signed
two's-complement X in bits 0–15. Operations are fill (0), destination OR ink
(1), copy (2), and copy unless the source equals ink (3). A command clips
to the 320-pixel row in both images, preserving source/destination alignment.
A missing row, invalid direct-color bank or reserved operation does nothing.
Copy observes the original source on overlap. Upper sheets can be populated
by span commands or copies from sheets 0 and 2, which are writable through
the existing aperture. Zero length does nothing.

Indexed SDK cartridges call `fieldIndexedSpan(op, from, to, length, ink)`.
Passing a sheet number as the first argument of `fieldIndexedFrame` selects
resident scanout. Passing a 64,000-byte array retains the original upload
path. Both accept the existing RGB palette and canvas arguments. SDK spans
return the clipped count directly and leave guest staging registers alone.

Theseus keeps the unfiltered chart photograph in one RGB555 bank and copies
rows into the opposite bank for the pause filter. Opening the field chart
slides a slanted boundary across the frame over 180 ms. On one side the
source remains in color, on the other the pause filter develops the map
background. Reduced-motion mode applies the filter immediately. The renderer
no longer needs a separate 150 KiB host copy of the paused frame.

The outdoor fog pass uses the same transparent-key copy. During picture build,
the SDK borrows one row of the bank whose picture has already been latched. It
writes fogged colors into that row, with a color key for positions where the
current scene should show through. One clipped copy per covered row applies the
fog to the new picture. Short ray segments through low volumes use the opaque
reciprocal-depth buffer and a separate 16-bit sample for visible water surfaces.
The lake basin and generated channels can hold fog at water level while higher
terrain keeps its contrast. The SDK computes fog coverage and color. The
blitter performs the keyed transfer. Append `?mist=off` for a comparison with
uniform distance fog at the same weather setting.

Motion Study builds its painted background in sheet zero. A shape with color
17 restores that background inside the near mast silhouette, occluding the
moving sail. A transport renderer can keep indexed sprites on another sheet,
key index zero and stamp opaque runs into dirty map or window rows. The
device does not implement the simulation, pathfinding, economy or window
system. OpenTTD's optimized indexed blitter already represents transparent
skips and following pixel runs. [OpenTTD blitter source](https://github.com/OpenTTD/OpenTTD/blob/master/src/blitter/8bpp_optimized.cpp)

An FPGA implementation could use a row counter, two address counters, an
index comparator/OR unit and a read/write sequencer. Same-row overlap selects
backward traversal. A copy may require a read and a write per pixel competing
with scanout. The browser models commands synchronously. It establishes
neither FPGA timing closure nor a sustained transfer rate.

## Surface tags

One 19,200-byte RAM holds four 2-bit tags per byte for the native 320 × 240 picture. X increases from the low pair of bits. All color banks and indexed sheets share the plane. Indexed commands address rows 0–199 before aspect correction. The raster clear resets tags to zero. A passing, covered fragment that writes depth replaces its tag, including ordinary triangles and sprites which default to zero. Holes and depth-preserving blends retain the underlying tag. Bits 9–10 of triangle control select the tag. Scene meshes and sprites can provide it in `userData.surfaceTag`.

A cartridge can explicitly stamp tags or run an existing fill, OR, copy or keyed-copy span against a four-bit destination acceptance mask. Set bit N to admit tag N. Writes leave tags intact. Overlapping copies preserve the original source values. Set source, destination and ink with the ordinary span registers.

| Offset | Access | Function |
| --- | --- | --- |
| 0x184 | W | Stamp destination tags. Length in bits 0–8, tag in bits 12–13. Ignore destination page. |
| 0x188 | W | Masked span. Ordinary command encoding plus four acceptance bits at 16–19. |
| 0x17c | R | After either tag command, number of actual writes. |

The indexed SDK exposes `fieldIndexedTagSpan(to,length,tag)` and `fieldIndexedTaggedSpan(op,from,to,length,ink,acceptMask)`. A cartridge owns tag lifetime across sheet switches and scanout. In the software Theseus cartridge the millrace stamps the wet bed during triangle drawing. Downstream crests are projected into masked RGB555 spans after opaque scene submission. Bridge timbers erase the tag where they win depth.

## Material-selective lighting

The span unit has 320 bytes of shade lookup RAM. Indexed mode uses a 256-byte palette-index remap. RGB555 mode uses 32 packed words. For an input pixel (r,g,b), the output takes red from word r, green from word g and blue from word b. The power-on contents map every color to itself. Either table may be programmed without disturbing the other.

The cartridge issues an in-place horizontal span with the same destination tag mask and clipping as the masked fill. Each admitted pixel reads its prior color once and writes the remapped color. A second span over the same address shades that result again. Shade operations preserve the tags and depth buffer. No scanout, palette change, triangle, ordinary span or page flip triggers the effect implicitly.

| Offset | Access | Function |
| --- | --- | --- |
| 0x18c | W | Write shade RAM. Bit 31 selects direct mode. Bits 16–23 hold the index (low five for RGB555). Low bits hold the 8-bit remap or 15-bit RGB555 word. |
| 0x190 | W | Shade the location staged at 0x174. Length in bits 0–8, direct mode in bit 15, tag acceptance bits in 16–19. Read the accepted pixel count at 0x17c. |

Indexed cartridges call `fieldIndexedShadeEntry(index,value)` and `fieldIndexedShadeSpan(to,length,acceptMask)`. The Theseus cartridge supplies three component curves and shades short spans on the wet-bed tag. Mortar, water and the face of each block retain different incoming shades. Append `?shade=off` to compare the millrace without the lighting pass. Cartridge code uses the same span and lookup device as the guest registers. The emulator does not enforce a per-frame memory bandwidth limit.

### Transformed vertex slots (prototype)

Write the twelve row-major model-view coefficients at 0x2b0 through 0x2dc as
signed 16.16 words. Reset loads the 3-by-4 identity matrix. Stage packed signed
8.8 XY at 0x220, signed 16.16 Z at 0x224 and RGB555 at 0x228. Write the slot
index to 0x2e0 (low four bits). The unit transforms the staged vertex and rounds
each eye coordinate to 16 fractional bits. Slots survive matrix writes and
frame clears. All 16 start empty.

Write three slot indices to the low three nibbles of 0x2e4, first vertex first.
Bits 12-22 contain the ordinary triangle control word. An empty slot suppresses
the draw. The camera looks down positive Z with positive Y up, a centered
viewport and a 90-degree vertical field of view. The unit clips at Z = 1,
interpolates colors at clip vertices and snaps projected XY to 1/16 pixel.
One submission produces zero, one or two solid triangles. Visible slot
projections are reused. Commands are synchronous and target the active draw bank.

Run node machine/test-vertex-slots.cjs for a two-ring elbow driven through
FieldCPU stores. Both drivers stream operands from RAM. The direct driver gets
already transformed, clipped and projected coordinates. The benchmark reports
actual guest dispatches with and without redundant operand writes and checks
color, depth and surface tags at three bends and two camera distances. Device
work includes two matrices, 16 transforms and 16 indexed submissions per pose,
plus projection and clipping. Device cycles and bus contention are unmodeled.

### Execution profile

Append `?profile=1` in the Theseus station player to see the last blank's
firmware and cartridge-kernel dispatch counts, the session peak and the
number of blanks that used the full budget. Both streams spend from the same
100,000-dispatch budget, including WAIT and SYS. The display also shows
browser time inside SDK services, excluding native kernel calls and the
software picture path, alongside the measured software picture time. The
picture sample includes the browser submission of the final framebuffer.
These host timings measure the browser session and do not model hardware
cycles or memory bandwidth. The same measurements are available under
`window.fieldStation.profile`.

With profiling enabled, the same display counts submitted span operations,
in-bounds span pixel candidates, VRAM aperture and SDK framebuffer uploads
in pixels, and display presents for each blank. Span work includes fills,
copies, tags and shade lookups. A candidate may be rejected by a key or tag.
The display reports the software picture's rasterized triangle count
separately from span pixel work. These counters describe work and do not assign device cycles to it.
