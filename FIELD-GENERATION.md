# Field generation and asset kit

The world first chooses the ground, then chooses what can live or be built there. Adjacent regions share some traits. A stream margin in the high wood can support alder and rushes, while exposed ground on the same bedrock favors wind-shaped trees and slate shelves. Roads, named landmarks, and clearings retain their existing locations and reserve space before these assets are placed.

## Frontier regions

The frontier has broad named landscapes. The same four fields, moisture, drainage, cold and relief, govern where eleven additional types fit. Neighboring cells blend their heights and ground colors. Dunes have asymmetric faces, red benches expose successive beds, and the calderas have breached rims. Peat pools use the same water and ice path as the director's tarns. Local exposure and surface moisture still select habitats within these regions.

The steppe, meadows, birch and fern woods, bogs, dunes, badlands, calderas, tundra, limestone pavements and bamboo woods share mesh batches, ground textures, find decks and sound palettes. A fixed candidate grid governs ecology cost. Bamboo uses jointed culms where the stand needs a solid center and crossed strips for the stems around it. Existing saves retain the previous biome choices for every large cell that could touch an already streamed province. New ground uses the expanded set. The title's random start samples the expanded set by region before repeating one.

## Wildlife and encounters

Species use terrain to pick homes, and local water, weather and time of day determine where and when those homes are active. Individual traits such as age, size, coat, pace and wariness are derived from the cartridge seed and home slot. A bounded, short-lived alarm signal carries a threat to nearby animals. Foxes can stalk hares near the edge of a home range, and a horse's training and bond affect how it responds to hostile encounters. Fish use a shared twelve-fish batch and checked waypoints in actual water. Waders can favor a shoal when it stays near shore.

Enemies have stable sites chosen for their footing and can lose ground to weather or changes in water level. The salt ram and reed mantis have different openings. They signal danger locally when they engage. The cartridge records cleared enemy sites separately from ambient wildlife. Keep persistent state for changes the player can recognize on return, with transient motion and alarms in memory.

## Landforms and water

The frontier's climate and vegetation zones sit over alluvial valleys, folded beds, glacial terrain, escarpments, karst, volcanic terrain, dunes, and peatland. Shared regional coordinates carry slopes and divides across the streaming grid. The terrain describes its substrate, permeability, drainage and broad grade for systems that need them.

New weirs follow the drop of the surrounding land. Steep confined reaches have less room to meander, and quick runoff and delayed spring recharge change the level at a ford. Peat pools, glacial tarns, limestone dolines, cutbank pools and seasonal pans use a single stage for drawing, depth, ice and water surveys. Their geometry and location are fixed when the province is committed. Previous surveys retain their profiles and channel alignment.

Heavy runoff widens and raises the stream within its banks and can lift loose log crossings. A washout leaves broken wood at the approach and the trunk lodged farther downstream. Lily pads grow in slow fresh shallows. Reed beds also occur along shallower margins, and frogs hide when a traveler comes close. The water surface and seasonal conditions determine when those plants and animals are visible.

## Shared primitives

`FieldPrims` emits triangles into an existing mesh builder. The same geometry routines serve tilted rock beds, reeds, tree trunks and crowns, stacked windbreaks, sluice footings, and the roofs of generated and authored settlements.

| Primitive | Use | Cost |
| --- | --- | --- |
| Ring, band, and fan | Layered rock, trunks, crowns, and masonry | Two triangles per band face and one per fan face |
| Profile | A sequence of rings with a different width at each height, plus lean and bedding tilt | A six-sided, four-tier capped block costs 42 triangles |
| Blade | Folded leaves, rushes, and grass | Four triangles |
| Convex extrusion | Gables, channels, and other constant sections | The triangular gables cost eight triangles |

Keep the render description separate from the placement. Choose a few meaningful variations per instance such as the lean of a tree, the crown of a roof, or the amount of stone missing from a wall. Sample these from the world seed and a stable placement index. Use the site's actual drainage and exposure to decide which variants belong there. Put static instances in an existing tile batch when possible, share geometry where the shape repeats, and reserve animated meshes for things that move. Broad, low shelves use their rendered faces as walkable ground. Walls and standing rocks keep a coarse footprint. Use the same height for the obstacle silhouette and the horse clearance check. A small seeded selection of narrow hurdles can be higher if both approaches are level. Give posts and trunks a measured passage profile where the space between them is part of the route.

## How the director changes new ground

The frontier combines neighboring terrain types with wetness, exposure and drainage to choose among five additional habitats. Its ecology uses a fixed 4 × 4 candidate grid per tile. The director samples whether a player travels along water, takes high ground or moves through woods. It discounts older observations and ignores repeated samples in recently crossed cells. This changes the odds of three compatible rules when a province first streams in.

- Water margins widen tidal cuts and favor wetter swales and rushes. On suitable inland ground they can produce a small freshwater tarn.
- Dry divides narrow tidal cuts, emphasize dry ridges and favor exposed vegetation and stone.
- Sheltered groves favor shaded hollows and denser vegetation where the underlying habitat can support it.

Each province still has a chance of keeping its ordinary profile. The journal records the chosen rule and any tarn before terrain meshes are built, and the rule fades toward the border. Old province records retain their existing generation. The director overlay shows the matching rule and the exploration score behind it.

The same profile governs how passing fronts behave. Water margins can hold drizzle behind a front, dry divides clear sooner, and sheltered groves can hold more fog at dawn. These effects taper at the same boundaries as terrain and feed the precipitation, runoff, snow, and water-freezing systems. Strong fronts and trainer overrides still take precedence.

To extend this, give each rule a requirement, a consequence and a cost. Let rules cooperate where they share a cause and fit the tile's budget. Conflicting rules compete for a placement or a patch. This gives the director a way to favor a region's way of solving drainage or shelter without moving a crossing the player already used.

Structural changes need a separate decision from seasonal ones. Commit landform and route rules before they can be seen, with stable IDs and a neutral fallback for saves made before a rule existed. Let weather, plant stages and actors change the surface and its use afterward. Give major changes a physical tell, such as a cart waiting on a dry bank while its low road is flooded. Use the debug overlay to report the rule or condition that mattered.

## Confluences

Suitable frontier waterways can grow a tributary from an independent spring. The branch shares the main stream's level at the mouth, feeds its downstream current, and uses the same ground carving, weather and ice rules. Two leaning stone slabs mark the land between the arms. A low stone shelf distinguishes the tributary spring. These are physical landmarks the player can approach from either arm. The generator preserves terrain in provinces recorded before confluences were introduced.

## Mountain ranges, canyons, and mesas

Generate the divide and valley network over several provinces. Put passes at saddles, springs on the high side of catchments, and canyon exits where there is a plausible downstream grade. Keep that broad shape independent from the climate and vegetation. A forest can climb onto the shoulder of a range, and a dry plateau can carry a few trees where the soil holds water. Keep surveyed ground and its exits recognizable by blending new landforms into the older terrain around them.

| Landform | Route decision | What the player can read |
| --- | --- | --- |
| Mountain range | Follow a long horse-grade switchback to a saddle or climb the steeper sheltered foot route | A visible notch, trail cuts along the slope, and snow that lasts in lee gullies |
| Canyon | Follow the shorter channel in low water or take a higher bench before committing to the cut | Driftwood lodged above the normal channel and a trail break where the lower road floods |
| Mesa | Follow a side gully or sloping bed to the top, where the plateau continues into another drainage | Continuous rock bands show which shelves run through and which end against a cliff |

Commit the trails after measuring grade, width, overhead clearance, and landing room. Lay them before scattering objects. Reserve the whole route profile, including a safe dismount or turn-around at the edge of terrain meant for foot travel. Give especially tight shortcuts an obvious physical cue and a generous main route on the same terrain. Use the standing-height and traction queries to validate what a route looks like in snow, after a thaw, and while a channel is flooded.

Let snowcap coverage follow elevation, aspect, wind exposure, and the existing snow and melt state. Distant ridges should use the same terrain samples as the contour map and Relief Plane. Save detail for silhouettes, saddles, and canyon rims. Place each new route so its junctions and changes in grade are readable before it enters the near-terrain budget. Start with one connected watershed spanning all three elevations and test travel in both directions before enabling the rules across the frontier.

Minecraft 1.18 separates terrain shape from biome and blends old and new terrain. Guerrilla describes building Horizon's terrain with procedural generation and handling navigation over complex slopes. Rockstar recommends flying its actual aircraft through the spaces used for low-clearance challenges. Theseus can apply that last check to the approach, jump, landing, and overhead space of a path using its own movement code.

- [Minecraft Java Edition 1.18](https://feedback.minecraft.net/hc/en-us/articles/4415128577293-Minecraft-Java-Edition-1-18)
- [Guerrilla's Player Traversal Mechanics talk](https://www.guerrilla-games.com/media/News/Files/GDC2017_VanGrinsven_PlayerTraversalMechanics.pdf)
- [Rockstar's Race Creator guide](https://media.rockstargames.com/rockstargames/img/global/news/upload/GTAO_Race_Creator_Guide.pdf#page=23)
