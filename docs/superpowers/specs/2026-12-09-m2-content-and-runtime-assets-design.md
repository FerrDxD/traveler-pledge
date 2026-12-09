# M2.1–M2.6 Content and Runtime Assets Design

## Intent

Deliver the first usable, validated content layer for A Traveler Pledge: typed schemas and a repository for static JSON content, a small provisional MVP content set, bundle manifests, lazy area-asset loading, and clear boot-time validation errors. This provides later world, combat, quest, and UI work with a reliable content contract without expanding the M2 scope.

## Goals

- Define Zod schemas and inferred TypeScript types for item, equipment, enemy, attack, status effect, recipe, quest, note, dialog, area, and combat configuration data.
- Load statically imported JSON, validate it at startup, check cross-file references, and expose read-only lookup by ID.
- Add the initial content needed to exercise the contracts and represent the MVP slice; mark all unconfirmed content and tuning values as provisional.
- Define `boot`, `core`, and per-area asset bundles, loading shared bundles at boot and area bundles on demand, unloading area assets on exit.
- Surface actionable boot failures that identify the data source and field/reference where possible.
- Keep content/domain validation independent of PixiJS and browser globals so it remains testable in Node.

## Non-goals

- M2.7 atlas conversion or any decision about Aseprite export conventions, atlas generation, or animation metadata.
- Final gameplay balance, story copy, item values, combat tuning, or final art/audio asset choices.
- Map parsing or world instantiation (M3), combat/quest/inventory behavior (later milestones), save data, backend, remote content updates, localization pipeline, or content-authoring tools.
- Replacing project dependencies or adding infrastructure unless existing tooling cannot satisfy an acceptance criterion.

## Constraints and source contracts

- Product scope and MVP content come from `docs/PRD.md`; technical boundaries and existing data shapes come from `docs/ARCHITECT.md`; visual/audio constraints come from `docs/DESIGN.md`.
- Content is static, bundled, read-only JSON under `src/data/`; there is no backend. Map files remain under `public/assets/maps/` and are loaded per area.
- IDs use the documented snake_case prefixes (`item_`, `equip_`, `enemy_`, `attack_`, `quest_`, `note_`, `dlg_`, `recipe_`, `area_`); status IDs follow the current architecture examples (`slow`, `poison`) unless the project adopts a prefix.
- All gameplay numbers called starting values in the docs and all undecided prose/assets are provisional, not final balance or art direction.
- Preserve the existing lightweight TypeScript/Vite/Vitest/Bun setup and the rule that domain/content logic does not depend on PixiJS.
- M2.7 remains explicitly pending until the asset-export pipeline is decided.

## Approaches considered

1. **Static JSON imported at build time (chosen).** Validate a known bundled content set at boot and use a separate asset manifest. This matches the documented `src/data/*.json` contract, avoids runtime content-network failure modes, and keeps the MVP simple.
2. **Fetch content JSON by URL at runtime.** Would allow content replacement without rebuilding, but adds network/version/error handling not needed for the no-backend MVP.
3. **TypeScript-only content registry.** Gives inline compile-time types, but departs from the documented JSON content format and makes authored content less portable.

The project owner approved approach 1. Asset files themselves are still subject to the existing art/export decisions; this design only defines how known asset paths are grouped and loaded.

## Design

### Content schemas and repository

- Add a content schema module with Zod schemas as the runtime source of truth and exported inferred types.
- Model the documented definitions in `ARCHITECT.md` sections 11.2, 11.3, 11.8, 12, and 13.2: item/use effects, equipment, enemies/drops, attacks/hitboxes/telegraphs, status effects, recipes, quests/objectives/rewards, notes, dialog nodes/choices/effects, areas, and combat configuration.
- Validate scalar constraints (non-empty IDs/text where required, positive counts/durations/dimensions, bounded probabilities, ordered quantity ranges, and valid enum values) at the data boundary. Do not add gameplay rules beyond what existing docs require.
- Parse each statically imported JSON collection and combat configuration. Validate duplicate IDs as errors. After structural parsing, validate references: equipment attack IDs; item status effects; enemy attacks and drop items; status IDs in combat config; recipe input/output items; quest objective IDs and item rewards; note areas; dialog graph start/next targets; area bundle names. Errors should include collection/file, record ID, and field path.
- Repository construction is all-or-nothing: no partially valid repository is exposed. On success, provide typed lookups by ID and access to combat configuration and collection iteration needed by consumers/tests. Missing-ID lookups throw a dedicated, descriptive content lookup error. Freeze validated content (or otherwise ensure consumers cannot mutate shared definitions).
- The documented `Objective` union omits PRD-required `collect`/`deliver` quest forms, and PRD dialogue conditions are broader than the architecture example. To honor product requirements without implementing those systems, the schema will include data-only `collect` and `deliver` objective variants and a condition representation sufficient for the documented flags/items/time. This adds schema capacity only; it does not implement evaluation or quest/dialog behavior.

### Starter content and provisional status

- Add the JSON collections/configuration called for by the schemas, with IDs and cross-references internally consistent.
- Include only enough provisional MVP content to validate the end-to-end data path and represent the documented MVP: the five named areas, the documented slime/demon examples and attacks where applicable, the raw/cooked strange-meat item and poison/slow statuses, a starter equipment/attack definition, basic quest/note/dialog examples, and combat configuration.
- Preserve known MVP requirements (such as five maps, four notes/journals, 3-slot bag and item stack cap from existing docs) as data or content counts only where M2 owns those values. Do not implement their runtime systems here.
- Each provisional item is explicitly labeled in the data or a nearby content note in a way that cannot be mistaken for user-facing copy or a production flag. Do not invent final prose, asset licenses, palette/font decisions, or balance values. For values already shown as starting values in PRD/ARCHITECT, retain them as provisional and identify that status.
- No post-MVP crafting/farming expansion. The documented campfire recipe can exist as the single MVP data example, despite general crafting being out of scope; no crafting system is built.

### Asset bundles and lazy loading

- Define the asset manifest following the documented Pixi Assets bundle shape, with `boot`, `core`, and one `area:<area-id>` bundle per area.
- `boot` contains only assets required to render the boot/error experience; `core` contains shared runtime assets; each area bundle contains only that area's map and associated assets. Avoid duplicating shared assets into area bundles.
- Bundle declarations may use existing or clearly marked placeholder paths only when necessary; do not invent final assets or claim undecided assets are available. Manifest/schema checks should catch duplicate aliases, missing bundle declarations, and area-to-bundle mismatches before loading.
- The loader initializes the manifest once, loads `boot` and `core` during boot, and exposes async area load/unload operations. It tracks loaded area bundles and avoids duplicate concurrent loads. Leaving an area unloads only that area's bundle, not shared bundles. Load failures retain bundle/asset context and propagate to the boot or transition error surface; do not silently swallow errors.
- Keep the wrapper narrow around the existing asset API, so content/domain code does not depend on PixiJS and M2.7 can later change asset export format without rewriting content schemas.

### Boot validation and error presentation

- Boot validates the complete content repository before gameplay scenes can use it. Invalid structure, duplicate IDs, broken references, and manifest errors prevent entry into the game.
- Present a concise player-safe boot failure message and a detailed actionable diagnostic in development (collection/path, ID, field or referenced ID, and remediation hint). Do not render raw exception stacks as the only message; do not silently fall back to incomplete content.
- Validation must be callable without DOM/PixiJS for unit tests. The boot UI adapts the resulting typed error to the existing BootScene presentation.

## Acceptance criteria

1. Every requested M2 content type has a runtime schema and corresponding inferred type; valid example JSON parses and invalid shapes are rejected with field-path diagnostics.
2. The repository rejects duplicate IDs and every broken documented reference category; valid starter data produces an immutable, usable repository and missing lookup IDs fail clearly.
3. Starter content has consistent IDs/references and clearly marked provisional values; it does not imply undecided copy, art, export, or balance is final.
4. Manifest includes `boot`, `core`, and each area's bundle; mismatches/duplicate aliases are caught, and area assets can be loaded/unloaded lazily without unloading shared assets or duplicating concurrent loads.
5. A boot validation or asset initialization failure is visible and actionable; no invalid repository is made available to scenes.
6. Focused tests run in Node without browser globals or PixiJS for schema/repository/reference/manifest logic; the available project test, typecheck, and build checks pass.
7. No atlas converter or export pipeline change is introduced; M2.7 remains unchecked/pending.

## Builder decisions still open

- Exact module/file boundaries and function names should follow current repository conventions after inspecting M1 integration points.
- Determine which actual placeholder asset files exist before finalizing manifest entries; absent assets must be represented honestly rather than fabricated.
- Choose the smallest clear provisional content dataset that exercises all schemas and reflects the documented MVP without turning M2 into content authoring.
- Keep detailed Zod error formatting centralized and testable; exact presentation may follow existing BootScene UI conventions.
