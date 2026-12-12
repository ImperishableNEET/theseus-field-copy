# Theseus Field Copy and Field Station 32

This update expands the explorable field, gives the waterways and travelers more ways to change it, and adds new video and sound hardware to Field Station 32. It follows the 043 Weather Readings update (Theseus source baseline `f7a17ce`). The title still identifies the in-world cartridge as Field Copy 043.

## Theseus Field Copy

### A notebook that follows the trip

- The field map has a **Notebook** tab. It keeps bearings you actually take, field papers and images you find, and passages you travel in both directions. Entries are observations and sketches. Route entries appear after both directions have been used.
- The map charts water surveyed at close range. Surveyed pools and tarns get an outline and fill, and surveyed stream stretches appear on the chart. Unvisited water is left blank. Surveyed routes can be drawn dashed where currently flooded.
- Measuring a worked ford records the date, time, bank and water level against a notch. The notebook keeps the last two readings for that ford, so a later visit gives you something to compare.
- Generated survey alidades, treadle stones, drying frames, rain collectors and shingle brakes can be found and handled where their surroundings suit them. Sites use grade and landscape position to choose what fits, with a persistent placement once committed.
- **Pause → Weather readings** offers an optional biome name in the field HUD.

### Terrain, ecology and discovery

- Expanded the frontier with eleven terrain and vegetation profiles, including wind steppe, meadows, birch woods, fern woods, bog, dunes, badlands, caldera, tundra, karst and bamboo. Broad landforms and local vegetation have separate rules. Neighboring terrain and color blend across region boundaries.
- The geological layer distinguishes alluvial, glacial, karst, volcanic, dune and peat ground, plus folded beds and escarpments. Grade, permeability, relative height and drainage shape the water and guide what can be built. Dunes have slip faces, red benches show successive beds, and calderas can have breached rims.
- Birch, fern and bamboo use different tree and understory silhouettes, gap patterns and canopy shade. Trunks, blades and rock profiles share a small procedural kit. Individual plants and stone forms vary by seed, exposure and soil.
- More frontier discoveries include clinker chimneys, ironstone shelves, tidal stakes, windbreak hurdles, haystacks, scree, limestone windows, sand keels, root plates, stone polygons, pitcher plants and bamboo bowers. Distinctive scenery has placement and clearance rules for its habitat.
- Settlements and structures check dry foundations, grade and route access. Scenery reserves roads, crossings, doors and other important approaches before placing dense detail.
- The director takes recent exploration into account on unexplored ground. Compatible water-margin, dry-divide and sheltered-grove rules can change habitat and local weather odds. Stable saves keep committed geography, with older provinces retaining their existing profile and alignment.
- Mountain-range, canyon and mesa route design is documented with grade, drainage and save-compatibility rules. The shipped geology is the foundation for that longer connected-route work.

### Water, roads and ruins

- Frontier streams can have an independent spring tributary. At the fork both arms share a water level, the tributary adds downstream flow, and stone markers and spring shelves make the branches readable on foot.
- Pools now distinguish peat pools, glacial tarns, karst dolines, cutbank pools and seasonal pans. Drawing, depth, freezing and field surveys use the same water stage. Catchments respond differently to quick runoff and delayed groundwater recharge.
- Heavy runoff can raise the channel, pick up loose timber and lodge it downstream. A washout can cut the bank and alter a generated ford while you are away. Broken wood and the bank itself show what changed when you return.
- Bridges, log decks and worked crossings share standing and depth checks. A grounded trunk can make a foot crossing. Logs can float and shift with flow and weather. Cart routes reserve an approach and choose a passable alternate when the low road is cut.
- Aqueducts have generated connected reaches, variations in span and masonry, preserved and missing sections, and rubble with deliberate passage and jump profiles. The ruins reserve their footing and passages before nearby scenery is placed.
- Sluice and crossing interiors use a checked route with appropriate bank approaches. Dry roads, stream-bank tracks and surviving infrastructure leave routes the player can follow and survey.
- The lake ferry has a way to go ashore at the dock after boarding. Approaching the sign, ferry and nearby horse uses interaction precedence so the prompts do not all compete for the same input.

### Travel, horses and wildlife

- Horse movement can ford and swim in deeper water and negotiate the transition over a shallow bank. Low fences, hurdles, rocks and logs use measured approaches, heights and landing room. A small number of higher hurdles keep a margin for timing. Narrow gaps account for the horse's width and approach.
- Low stone shelves support the player on the rendered face. Weather affects footing, and a sufficiently slippery edge can lead to a slip and fall. Walkable timber, masonry and weathered stone use common standing-height checks.
- Hitch eligible horses to a stock fence, a mature fir, permanent town posts or makeshift camp stakes. Dismount and use the displayed action. The rope and position survive save restoration.
- Most generated saddled horses have an owner nearby, with a rare riderless saddle as a separate encounter. Wild bands have a lead mare, a rear stallion and foals that follow their dams. Foal coat colors use two inherited loci, with separate variation in markings.
- Sparse road parties include settler families with ox-drawn wagons, solo and paired riders, and seasonal pack caravans. Donkeys carry packs or riders, hill ponies suit upland routes, and mules carry cargo. Caravans can pull into a safe turnout, tether the pack animals, rest and return to the road.
- Pedestrians and carts can check a bypass, yield or reroute when a player or changed conditions block their path. Travelers can seek public shelter during strong precipitation and yield it to the player.
- Animal homes and activity use terrain, temperature, weather, season, time of day and lunar light. Spring and autumn waterbirds migrate in opposite directions, with wind and storms affecting their flights. Wildlife includes crepuscular hares, local alarms, fox–hare interactions, fish shoals and frogs around suitable lily pads and reeds.

### People in the field

- Rare frontier camps and solitary outings vary with site, season, hour and weather. A traveler can pitch, light a fire, pack and move on. Roles include a surveyor, a birdwatcher, a walker, a moon watcher, a nomadic canvas mender and a wagon traveler.
- Surveyors can sight actual landmarks. Birdwatchers follow real flocks and stop when the birds or suitable conditions are gone. Campfires affect local warmth, clothing drying and smoke. Merchant names, destinations and goods lay groundwork for trade.
- Rare bandits guard an off-road stash, warn an approaching player and can give ground. Some sites have two bandits or a mounted lookout. Alternate approaches remain available. The director can adjust hostility without relocating established sites. Salt rams and reed mantises have distinct combat openings and react to their surroundings.

### Weather, picture and sound

- Expanded weather presentation includes localized precipitation, mixed precipitation and freezing rain, rime and glaze, storm outflow, virga, ground steam, rain impact detail, and wind and canopy effects. The atmosphere can show sun dogs, mirages, rainbows, aurorae, meteors and occasionally a comet when the conditions fit.
- Near and distant terrain share seasonal surface appearance. Trees and ground cover have staged transitions. Landmark admission waits for relevant scene coverage and fades with distance so a landmark can sit behind the land that masks it. Haze varies with weather and distance, preserving more separation between dry ground, water and the horizon.
- At suitable locations, the wet band under a moving ferry and heat shimmer on the flats use bounded scanline effects. The millrace uses surface tags to reveal water over its stone bed while bridge timbers retain their silhouette.
- The score adds recorded plucked, bowed and struck instruments and new regional phrases and replies. Footing, equipment, ferry and waterworks have expanded recorded foley credits. Streams and carts use local sound obstruction and reflections. The pause menu silences the simulation and score together, and music/effects trims are available.
- The camera and landmark visibility checks read the material on the face each ray hits. Grouped terrain and opaque parts of cutout foliage block the view while clear gaps remain open. The terrain-hit crash is fixed. Character batching preserves grouped meshes, and courtyard shadows use the visible, opaque groups on a mesh.

## Field Station 32 hardware and SDK

- Added block-perspective texture span stepping alongside affine texture mapping.
- Added bounding-volume tests for scenery groups before their child meshes are visited. The machine exposes submitted, visited and rejected counts for inspection.
- Expanded display transfer operations with horizontal span fill, copy, keyed copy, overlap-safe writes and four indexed sheets. The new 2-bit surface tag plane lets a cartridge limit a transfer or shade span to marked pixels. An indexed remap table and per-channel RGB555 shade table give masked lighting an inexpensive path.
- Added per-scanline horizontal displacement, an address-repeated survey loupe, edge-directed line doubling and bounded ground-mist passes. Relief and contour drawing reuse the terrain survey data.
- The audio devices now include a short tapped stereo room return, stereo tone stage, independent music/effects trims and meters, a 24-voice PCM unit, and clocked pitch/gain/pan tables for sustained samples. A separate quiet stereo reply can follow the source position on music or effects.
- Geometry-driven individual sound voices can lose brightness, move toward an opening and have a separately positioned early reflection. Theseus, Doom and Quake apply that idea through their own scene or map data.

## FS32 Doom and Freedoom

- Default 4:3 presentation now fills the picture above the original status bar. The automap draws live kills, items, secrets and time in Doom's own font. Quit returns to the disc menu, including when a private built-in IWAD is mounted.
- Standard controller input supports movement, turning, use, firing, weapon cycling, menus and automap controls. The indexed video path preserves game palette flashes, screenshot capture and the loupe.
- World acoustics are enabled by default for supported map layouts. The engine exports emitter positions and live floor and ceiling heights. A blocked source can be softened or heard through an opening, and a nearby wall can return a short separately panned reflection. Moving doors and lifts change the available openings.
- The Original IWAD bank uses the disc's GENMIDI, with DOS Doom's octave convention, signed offsets, drum cases and second-voice detuning corrected. Sample banks use measured note roots and a tuning audit tool.
- Optional recorded guitar/bass and Thrash banks keep the disc score. Thrash adds guitar articulations, shorter low-note attacks, drums and additional Doom II instruments. F4 opens independent music and effects trims, stereo meters, tone profiles and the optional stereo reply.
- Reads MUS and standard MIDI format 0/1, including both Freedoom phases' built-in scores. Freedoom Phase 1 can load the CC0 Double Impact score for episode four.
- Freedoom game data retains its upstream terms. The release player can mount a user's own Doom or Doom II IWAD locally. Commercial IWADs and private packages built with them stay local.

## Quake for Field Station 32

- The standalone Firefox launcher reads a local `pak0.pak` and optional `pak1.pak`. Quake's indexed framebuffer and live palette go through the FS32 display at 4:3. The engine runs as host WebAssembly.
- Q/R or the arrow keys turn, mouse capture includes aiming, left click fires, and E invokes an eligible door or hand-operated button's native use path. The native level, weapons and original trigger behavior remain in charge.
- The acoustic mixer uses Quake's BSP hull and local moving brushes to filter obstructed voices. Left, right and ceiling probes return short filtered reflections from nearby surfaces. On by default, with `fs32_acoustics 0` available in the console.
- Firefox checks covered Introduction and The Slipgate Complex, movement, firing and stereo output with the mixer on and off. Original PAKs and CD tracks are user-supplied. Registered levels and a full playthrough remain outside that verification.

## Another World adapter and Motion Study

- The adapter reads a user-supplied DOS bank set, decodes ByteKiller resources and runs the original bytecode against four indexed sheets with tagged foreground restores. It plays the original sampled effects and tracker music, with an optional FS32 stereo reply and situational pool/shore processing.
- The original **Motion Study** demonstrates raster foreground reveals and material-selective lighting using new shapes and script. The adapter and study can be shared separately from game data. Supply a compatible DOS installation or preview to build a private game-bearing cartridge.
- Firefox checks covered surfacing, running across the bank, entering the next room and completing the lab intro with tracker playback. The DOS adapter still needs draw-string text rendering. The retail game and physical gamepad have not been verified.

## OpenTTD display integration

- The playable local prototype starts a small temperate map. The FS32 view applies an RGB555 palette and 320 × 240 sampling to the map before the engine renders labels, tooltips, windows and menus at native resolution. Toolbar input, drag-to-build controls and fullscreen stay available.
- The release provides the adapter and viewport-hook source for local builds. It identifies the upstream web artifact so you can obtain it locally. The existing WebAssembly artifact's precise engine source revision is unspecified.
- OpenRCT2 remains a compatibility plan. It covers using original RCT1/RCT2 files separately, possible source and SDK paths, and what an indexed first pass could exercise.

## Release checks and scope

Targeted verification included the previously halting Firefox camera hit, opaque and transparent face handling, cartridge integrity, the field notebook and surveyed water, camp warmth, wildlife season gates, horse hitch and restore, seeded traveler routes and caravan rest, and the ports' documented smoke checks. Gameplay fixtures used representative routes and conditions. The audio checks measured live signals and verified routing.
