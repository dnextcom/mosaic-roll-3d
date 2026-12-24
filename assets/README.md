# Asset contract

Three.js axes: Y up, camera looks from +Z. One board cell = 1 unit.
Look: realistic and restrained. Glazed ceramic, terracotta, olive wood, lime wash, warm late light. Never cartoon.

| File (`assets/models/`) | Contents |
|---|---|
| `die.glb` | mesh `die`: rounded cube, edge 1, centred. UVs are a 3x2 atlas, faces in order +X, -X, +Y (top row), -Y, +Z, -Z (bottom row). Runtime paints it |
| `special_{mirror,glass,tide,volcano,sun,wild}.glb` | same size as the die, centred, flat patch about 0.6 wide at the middle of +Y for the pips |
| `cell.glb` | 1x1 cell, rim top at y=0, recess 0.84 wide, floor at y=-0.12 |
| `cell_broken.glb` | same cell, shattered |
| `frame_edge.glb`, `frame_corner.glb` | board frame, 0.35 wide. Edge is 1 long, centred on its inner side at the origin, extending to +Z. Corner has its inner corner at the origin, extending to +X +Z |
| `plaque.glb` | blank azulejo 1x0.08x1, centred, top face mesh `face` with 0-1 UVs, rest `body` |
| `chisel.glb` | 1.6 long, tip at the origin, handle towards +Y |
| `table.glb` | tabletop, surface at y=0, 12 wide (X) by 14 deep (Z), centred |
| `patio.glb` | backdrop behind the table (z < -7): wall, arch, pots, olive branches, sea |
| `kiln.glb` | nodes `kiln_body`, `kiln_door` (pivot on the hinge), `kiln_embers`, `kiln_tray`, empties `slot_a`, `slot_b`, `slot_out`. About 5 wide, mouth facing +Z, standing at y=0 |
| `stall.glb` | shop stall facing +Z, standing at y=0, about 5 wide, empties `tile_0..2`, `combo_0..2`, `special_0`, `chisel_0` |

`assets/tiles/<tile id>.svg`: art of each azulejo, 512x512, plus `cell.svg` for the board floor.
