# M5 Validation Record

Inventory, interaction, quest, and narrative validation for M5.1–M5.10 against
`docs/MILESTONES.md`, ARCHITECT §12, and the shipped content data. Item/quest/
dialog text and values are the current provisional content; no final story
copy, balance, or UI layout is decided here (panels/HUD arrive in M6).

## Automated validation

- `tests/game/Bag.test.ts` — stack-first filling, partial adds, full-bag
  behaviour, quest-item single stacking, clamped removal.
- `tests/game/Equipment.test.ts` — dedicated weapon/armor slots, replacement
  returns, stat sums against the shipped starter set, combatant sync.
- `tests/systems/PickupSystem.test.ts` — touch pickup (full/partial/full-bag
  leftovers stay in the world), enemy drop rolls from data.
- `tests/systems/InteractionSystem.test.ts` — nearest-interactable routing for
  npc/trigger/campfire/chest/note/pickup/door, note flag gating, chest
  overflow left as a world pickup.
- `tests/game/DialogSystem.test.ts` + `tests/scenes/SceneScaffold.test.ts` —
  line advance, condition-filtered choices, node effects, `{param}`
  interpolation, DialogScene E/number-key flow.
- `tests/systems/QuestSystem.test.ts` — giver auto-accept, kill/reach/talk/
  collect_note/collect/deliver progress, single reward grant, detach.
- `tests/game/Journal.test.ts` — all four notes require `cave_found`.
- `tests/systems/FoodSystem.test.ts` / `CookingSystem.test.ts` /
  `CampfireSystem.test.ts` — heal clamping, poison application, no-consume
  cases, cooking timer + overflow, safe-area-only lighting, rest.
- `tests/world/prologueFlow.test.ts` — full systems-level prologue:
  guild dialog → slime hunt (3 kills, XP reward) → first cave entry
  (`cave_found` + reach quest) → cave note (1/4 journal) → campfire lighting,
  cooking raw meat, eating to heal.

## Browser inspection (480×270 internal, integer-scaled canvas)

- **Guild dialog:** interacting at spawn opens the real guildmaster dialog
  ("Selamat datang di guild. Dialog ini masih provisional."); the accept
  choice is correctly hidden while the `guild_open` flag is unset, and E
  ends the dialog back into the world.
- **Forest combat/pickup path:** slime telegraph, hit flash, and damage
  numbers verified in M4.10; drop spawning and touch pickup run through the
  same hit loop (kill-by-scripted-keys was inconclusive in the browser, so
  the drop→pickup cycle is proven by the unit tests above).
- **Cave:** first entry sets `cave_found`; the campfire lights on first
  interaction ("API MENYALA"); the cave note collects with the
  "CATATAN 3 LAGI" remaining-count popup.

## Known content gaps (not M5 defects)

- The `guild_open` story flag has no producer yet; the dialog accept choice
  (which sets `quest_started`) stays hidden until a later milestone sets it.
  Quest acceptance does not depend on it (giver dialog end accepts).
- `quest_find_safe_place` has no giver in data; the prologue test accepts it
  explicitly as journal discovery. Its full stage structure is a content
  decision for a later milestone.
- Note texts are still empty in `notes.json` (theme-only placeholders);
  journal gating/collection is complete, prose is not written.
- Chest loot tables are placeholder identifiers with no resolver wired, so
  chests currently open empty — loot contents are a content decision.
- No inventory/dialog/quest panels exist yet (M6); interactions surface as
  popup text through the combat feedback layer.
