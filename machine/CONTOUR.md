# FS32 contour comb

The software ferry uses one elevation comparator to separate damp bank from dry land when fog compresses both into the same few RGB555 colours. The device tints the low bank blue-green and draws a pale, one-scanline mineral deposit where the terrain rises across the old water level. This is a terrain cue. It makes no claim about collision or where the ferry can land. Other scenes leave it off. Compare the same ferry view with `?comb=off`, keeping the Relief Plane active.

The comb taps the existing height byte before projection. A 160-entry latch remembers the previous band for each two-pixel column, reset at frame start, empty cells and map edges. Below the datum the code is zero. Above it, including equality, the code is one plus the integer quotient of excess height over interval. A change paints the bottom row of a newly exposed span. Hidden spans never draw, even when crossing a band. Each pen contributes one quarter of the displayed colour after fog. The comb adds no map reads, triangles, framebuffer or guest allocation. The emulator uses 320 bytes for the latches. Near geometry still wins depth tests.

Offsets are relative to 0xffff0000. Writes use the low sixteen bits.

| Offset | Function |
| --- | --- |
| 0x280 | High byte sets biased datum in quarter paces. Low byte sets interval in quarter paces. Zero interval bypasses the device. |
| 0x284 | RGB555 pen below datum |
| 0x288 | RGB555 pen at a crossing |
| 0x28c | Read-only count of exposed crossing pairs in the last Relief Plane draw, before nearer geometry |

The ferry SDK writes 0x1eff, 0x21ae and 0x7f76. Datum 30 is 1.5 paces above zero after the survey bias of 24. Interval 255 puts a second crossing beyond the representable map height. A smaller interval can expose repeated strata without changing the survey data. The picture stats report combCrossings.

Run `node test-contour.cjs` for a deterministic, synthetic stepped bank at 320 × 240. It compares bypass and active depth, reads and coverage, repeats the bypass, checks single and multiple strata, and verifies gap and invalid-map handling. It does not measure final visibility after foreground drawing.
