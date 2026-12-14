# M7 Validation Record

Save, load, and data-resilience validation for M7.1–M7.8 against
`docs/MILESTONES.md` and ARCHITECT §14. The save schema, repository, and
migration rules are the shipped contracts; values marked provisional
elsewhere (content, balance) are untouched here.

## Implementation map

| Concern | Code |
|---|---|
| Versioned save schema (Zod) | `src/save/schema.ts` |
| Repository interface | `src/save/SaveRepository.ts` |
| Local repository + slot keys | `src/save/LocalSaveRepository.ts` |
| Storage selection (IndexedDB → localStorage → memory) | `src/save/KeyValueStore.ts` |
| Save flows + result events | `src/save/SaveService.ts` |
| Snapshot ↔ save data | `src/save/saveState.ts` |
| Export/import text | `src/save/saveTransfer.ts` |
| Version chain | `src/save/migrations.ts` |
| Applying a save + transient reset | `src/save/applySave.ts`, `src/save/resetTransient.ts` |
| Autosave triggers | `src/save/AutosaveService.ts` |
| S-09 panel, menu continue row | `src/scenes/SaveSlotsScene.ts`, `src/scenes/MenuScene.ts` |

## Contracts

- **Save shape** (ARCHITECT §14.1): `version`, `meta{savedAt, playTimeSec,
  build}`, `player{areaId, x, y, hp, stamina, level, xp}`,
  `equipment{weapon, armor}`, three `bag` slots, `flags`, `quests`,
  `journal.collected`, `world{openedChests, defeatedBosses, takenPickups,
  litCampfires}`, `time{day, minute}`. Strict objects reject unknown fields,
  and the version travels inside the payload.
- **Storage**: three slots under `atp:save:<slot>`; preferences stay under
  `atp:settings`, so deleting a save never removes a player's settings. The
  storage kind is resolved at boot and reported (memory fallback logs a
  warning) instead of failing silently.
- **Reads never repair**: invalid payloads throw `SaveValidationError`
  (with the offending path), newer versions throw `SaveVersionError`, and
  summary listings treat unusable payloads as empty slots.
- **Writes validate first**: a bad payload cannot become a save, and an import
  validates before touching the target slot, so a failed import leaves the
  previous save in place.
- **Transient state is never saved** and is reset on load: cooldowns, active
  statuses, in-flight attacks, and buffered presses. Enemies and interactables
  respawn because the area is (re)loaded.
- **Autosave** runs on area entry and campfire rest, to the slot the player
  last saved or loaded (visible on the S-09 panel); bursts coalesce into one
  follow-up write.

## Automated validation

- `tests/save/schema.test.ts` — valid payloads, strict fields, ranges, bag
  length, error paths, JSON round trip.
- `tests/save/LocalSaveRepository.test.ts` — key space, round trip, summaries,
  slot bounds, validate-before-write, export re-import, corrupt storage.
- `tests/save/KeyValueStore.test.ts` — IndexedDB preferred, localStorage
  fallback, memory last resort, blocked-write detection.
- `tests/save/SaveService.test.ts` — result events for write/load/delete/
  import/failure.
- `tests/save/saveState.test.ts` — snapshot → save mapping, clamping, restore
  of flags/journal/quests.
- `tests/save/saveTransfer.test.ts` — export text, file naming, import
  validation, slot untouched on failure.
- `tests/save/migrations.test.ts` — hop-by-hop chain, newer-version rejection,
  missing-version and missing-hop errors, never overwrite.
- `tests/save/resetTransient.test.ts`, `tests/save/applySave.test.ts` — player
  reset, status/input purge, combatant re-sync, unknown equipment ignored.
- `tests/save/AutosaveService.test.ts` — area trigger, slot targeting,
  no-snapshot no-op, failure reporting, burst coalescing.
- `tests/scenes/saveFlow.test.ts` — save → restore into live state, autosave
  across an area change, export round trip, failing backend, corrupt slot,
  out-of-range slots.
- `tests/scenes/SaveSlotsScene.test.ts`, `tests/scenes/MenuScene.test.ts` —
  three slot cards, summaries, export/import buttons, autosave slot display,
  and the menu continue row (disabled vs labelled with area and day).

## Not covered by M7

- **Loading into a live world from the S-09 panel** is wired from the main
  menu ("Lanjutkan"); the panel's per-slot "Muat" button stays disabled until
  the panel is given a load callback in a later slice.
- **World lists** (`openedChests`, `defeatedBosses`, `takenPickups`) are saved
  and restored as data, but nothing in the current world tracks them yet, so
  they round-trip as empty until chest/boss/pickup persistence lands.
- **Autosave on campfire rest** triggers the coordinator; the campfire menu
  itself remains the placeholder cycle from M5.