# M3 Validation Record

Validation for M3.3–M3.10 (world, maps, movement) against `docs/MILESTONES.md`,
the M3 implementation plan, and `docs/superpowers/specs/2026-12-09-m3-world-design.md`.
All maps, colours, and the character silhouette below remain **placeholder/provisional**;
no final palette, tileset, font, or balance values are decided here.

## Automated validation

- `tests/world/areaNavigation.test.ts` — multi-area BFS over 4px transform positions using the
  real player footprint (10×8 collider at offset 3,16) and the scene door trigger
  (collider overlap or centre-point):
  - every area reachable from the guild `start` by following doors;
  - every door reachable from every spawn in its own area;
  - no spawn embedded in a solid tile;
  - cave campfire, guild/dungeon chests, forest note, and dungeon trigger reachable;
  - every door paired with a return door into the origin area.
- `tests/world/areaMaps.test.ts` — all five `.tmj` files parse through
  `parseTiledMap` + `interpretWorldMap`, contain the `ground`/`decor`/`collision`/`above`/`objects`
  layers, reference known destination areas/spawns, and keep distinct layouts.
- `tests/world/AreaManager.test.ts`, `tests/scenes/SceneScaffold.test.ts` — transition order,
  rollback on missing spawn/load failure, serialization, repeated-transition cleanup, and a
  held-key walk from the guild spawn into the forest door.

## Browser inspection (480×270 internal, integer-scaled canvas)

The player was walked through real doors with held movement keys; no area was loaded by
teleporting or by editing game state.

| Area                       | How reached                                                                                          | Observations                                                                                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Guild (20×12)              | New game start spawn                                                                                 | Whole map visible (smaller than viewport, centred). Open interior with pillar blocks; east door row reachable in a straight walk. Player silhouette readable: brown head and dark legs stand out, teal torso is close to the green ground. |
| Forest (30×18)             | Guild east door                                                                                      | Full-width map (480px) fills the viewport; camera scrolls vertically. Scattered decor/tree blocks never block the east–west corridor row or the south cave column. Silhouette readability same as guild.                                   |
| Cave (24×14, safe)         | Forest south door (after widening fix below)                                                         | Tan ground gives the best player contrast of all areas. North door, central column to the campfire spot, and return door all walkable.                                                                                                     |
| Demon I (28×16)            | Forest east door                                                                                     | Slate ground; rock clusters leave the middle corridor open. Teal torso blends into the slate somewhat — noted for the future palette pass, head/legs remain distinct.                                                                      |
| Demon II + dungeon (28×18) | Demon I east door, then through the partition gap (row 8) and dungeon entrance into the eastern room | Mauve ground reads clearly against the player. The small dungeon room (east subsection with its own walls, trigger, brute spawn, and chest) is enterable and its interior is reachable on foot.                                            |

Console stayed clean during the walks (only Vite debug messages). Solid boundaries behave as
expected: the player stops at border walls and rock/tree blocks, and slides along them.

## Defects found and fixed during M3.10

1. **Forest south door (to cave) unreachable as authored** — the 1-tile border opening blocked
   the player collider against the neighbouring border tiles before the centre-point trigger
   could fire. Fixed by widening the south/north door aprons to 3 tiles in the forest and cave
   maps; re-walked successfully in the browser.
2. **Door trigger window too narrow for along-wall approaches** — a centre-point-only trigger
   missed approaches parallel to a wall. `WorldScene` now activates a door when the player
   collider overlaps the door rectangle **or** the feet centre point is inside it
   (`findDoorOverlappingRect` in `AreaManager`, mirrored in the navigation BFS).

## Known placeholder limitations (not M3 defects)

- The renderer draws coloured tile rectangles and a blocky placeholder character only.
  Doors, spawns, notes, chests, and the campfire have no visual markers yet, so object
  separation was validated by footprint/BFS tests rather than by sight.
- Colours are the renderer's provisional per-GID palette, not final biome palettes; demon-area
  contrast noted above must be rechecked once real tilesets exist.
