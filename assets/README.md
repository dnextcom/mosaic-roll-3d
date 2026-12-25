# Asset contract

Three.js axes: Y up, camera looks from +Z. One board cell = 1 unit.
Look: realistic and restrained. Glazed ceramic, terracotta, olive wood, lime wash, warm late light. Never cartoon.

| File (`assets/models/`) | Contents |
|---|---|
| `die.glb` | mesh `die`: rounded cube, edge 1, centred. UVs are a 3x2 atlas, faces in order +X, -X, +Y (top row), -Y, +Z, -Z (bottom row). Runtime paints it |
| `special_<id>.glb` | the 15 unique dice below. Same size as the die, centred, a flat plate at least 0.6 wide in the middle of all six faces for a figure. The root node carries the custom property `figure`: `light` or `dark`, the ink that reads best on its plates |
| `cell.glb` | 1x1 cell, rim top at y=0, recess 0.84 wide, floor at y=-0.12 |
| `cell_broken.glb` | same cell, shattered |
| `cell_fragile.glb`, `cell_double.glb`, `cell_gold.glb`, `cell_glaze.glb` | same cell and same `rim` and `floor` meshes, for the special cells: soft sand, gilded bevel, gold leaf, and a pool of neutral white enamel whose `floor` the game tints |
| `bag_classic.glb`, `bag_saffron.glb`, `bag_even.glb`, `bag_relics.glb` | the four artisan bags. About 1.7 wide and 1.7 tall, standing at y=0, centred, facing +Z, mouth open at the top |
| `lock.glb` | old padlock, 0.6 tall, centred, facing +Z |
| `level_0.glb` to `level_5.glb` | medallions for the six levels: fired clay, copper glaze, silver, gold, lapis lazuli, ruby. Disc 0.8 wide lying flat, bottom at y=0, flat centre 0.44 wide at y=0.1 for a figure, custom property `figure` as above |
| `frame_edge.glb`, `frame_corner.glb` | board frame, 0.35 wide. Edge is 1 long, centred on its inner side at the origin, extending to +Z. Corner has its inner corner at the origin, extending to +X +Z |
| `plaque.glb` | blank azulejo 1x0.08x1, centred, top face mesh `face` with 0-1 UVs, rest `body` |
| `chisel.glb` | 1.6 long, tip at the origin, handle towards +Y |
| `table.glb` | tabletop of lime-washed masonry with a terracotta edge, surface at y=0, 12 wide (X) by 14 deep (Z), centred. Calm: everything is played on it |
| `band.glb` | strip of azulejos set in the table: 2.4 long (X), 0.6 deep (Z), centred, top at y=0.03, seamless when repeated along X |
| `rack_slot.glb`, `rack_end.glb` | the shelf for the owned azulejos. Slot: 0.95 wide (X) by 1.06 deep (Z), centred, rim top at y=0.07, recess 0.9 by 0.9 with its bed of combed mortar at y=0.01. Joins the next slot seamlessly. End: 0.14 wide, its inner side at x=0, extending to +X |
| `mat_1.glb`, `mat_2.glb` | woven esparto mats where the hand of dice rolls: 4.9 by 1.35 and 4.9 by 2.55, centred, top at y=0.02 |
| `saucer.glb` | small glazed plate for a unique die: 0.98 wide, centred, flat centre 0.76 wide at y=0.04, rim below y=0.11 |
| `cloth.glb` | folded linen cloth where the chisels rest: 1.9 (X) by 1.15 (Z), centred, below y=0.05 |
| `lemons.glb`, `jug.glb`, `olives.glb`, `branch.glb`, `shells.glb` | what is around the game, standing at y=0 and centred: bowl of lemons 1.6 wide, glazed jug 1.1 wide and 1.5 tall, small dish of olives 0.9 wide, cut olive branch 2.6 long (X) lying flat, three sea shells within 0.9 |
| `hourglass.glb` | hourglass of turned wood, 0.6 wide and 1 tall, standing at y=0 and centred. Material `hourglass_glass`, that the game makes see-through |
| `patio.glb` | backdrop behind the table (z < -7): wall, arch, pots, olive branches, sea |
| `kiln.glb` | nodes `kiln_body`, `kiln_door` (pivot on the hinge), `kiln_embers`, `kiln_tray`, empties `slot_a`, `slot_b`, `slot_out`. About 5 wide, mouth facing +Z, standing at y=0 |
| `stall.glb` | shop of lime-washed masonry facing +Z, standing at y=0: 5.3 wide, 5.8 tall, from z=-1.5 to z=1.65. Three steps, each further back and higher than the one below, so that from the camera (30 degrees down) none hides another. Lower rack for the combo cards, sloping 52 degrees, empties `combo_0..2` at x=-1.62, 0, 1.62 (cards 1.15 wide). Middle rack for the azulejos, sloping 62 degrees, empties `tile_0..2` at the same x (tiles 1.35 wide). Top shelf at y=3.82 with an arched niche 1.56 wide and 1.58 tall, node `niche` with a material of its own that the game lights up, empty `special_0` on its floor. Nodes `niche_left` and `niche_right` are its shutters, pivot on their hinges, exported closed; adding the custom property `open` to `rotation.y` opens them against the wall. On the right a hook, empty `chisel_0`, where the end of the chisel hangs |

`assets/tiles/<tile id>.svg`: art of each azulejo, 512x512, plus `cell.svg` for the board floor.

## Unique dice

| Id | Name | What it does | Body |
|---|---|---|---|
| `bud` | Brote | grows stone copies in the empty cells around it | green glaze with sprouting leaves |
| `matrix` | Matriz | its whole row takes its number | dark slate engraved with parallel rows |
| `glass` | Vitral | makes both diagonals multicolour | stained glass with lead lines |
| `twin` | Gemelos | two dice in one cell | two halves of different glazes fused together |
| `steps` | Peldaño | turns its column into a staircase | sandstone carved in terraces |
| `kiln` | Ascua | wakes up the grey dice around it | dark basalt with glowing cracks |
| `compass` | Rosa de los vientos | multiplies with every neighbour | navy glaze with an inlaid brass compass rose |
| `invert` | Reverso | flips its neighbours, 1 to 6, 2 to 5, 3 to 4 | polished silver, like a looking glass |
| `bridge` | Puente | joins two equal opposite neighbours | masonry with an arch on every side |
| `imprint` | Impronta | vanishes and stamps its cell | sealing wax, or red clay pressed by a seal |
| `colossus` | Coloso | huge numbers, 15 to 45 | massive bronze, heavy bevels |
| `mult` | Áureo | adds multiplier | gilded, with rays |
| `pick` | Pico | breaks grey dice in one direction | hammered iron, chipped edges |
| `merchant` | Mercader | gives gold | worn leather and brass coins |
| `brush` | Brocha | paints a row or column | white glaze with brush strokes in the four colours |

## Azulejos

`chisel` `midas` `aces` `aceSquare` `lowRelief` `sixes` `fourfold` `colonnade` `acanthus` `doublePair` `corners` `glazedSteps` `saffron` `emerald` `terracotta` `frieze` `prism` `patience` `lattice` `mortar` `basalt` `livingGlaze` `symmetry` `chiselDust` `alhambra` `filigree` `stainedGlass` `nasridStar`
