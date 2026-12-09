# M2 Content and Runtime Assets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver M2.1–M2.6: validated static content, a read-only repository, provisional starter data, bundle manifests, lazy asset loading, and actionable boot failures.

**Architecture:** Keep Zod schemas, parsing, integrity validation, repository access, and manifest validation independent of PixiJS and browser globals. Integrate a narrow PixiJS Assets adapter and the typed content error presentation at the existing boot boundary, with area bundle loading/unloading exposed for future area transitions.

**Tech Stack:** TypeScript strict, Zod (new runtime dependency), PixiJS v8.22 (already installed), Vite, Vitest, Bun.

**Spec:** `docs/superpowers/specs/2026-12-09-m2-content-and-runtime-assets-design.md`

## Global Constraints

- M2.1–M2.6 only; M2.7 atlas conversion remains pending.
- Content is static, bundled, read-only JSON under `src/data/`; there is no backend.
- IDs use the documented snake_case prefixes; status IDs follow current architecture examples unless the project adopts a prefix.
- All gameplay numbers called starting values and all undecided prose/assets are provisional, not final balance or art direction.
- Content/domain validation does not depend on PixiJS or browser globals.
- Repository construction is all-or-nothing; invalid content prevents gameplay scenes from using a repository.
- Do not invent final prose, asset licenses, palette/font decisions, or claim undecided assets exist.
- Preserve current TypeScript/Vite/Vitest/Bun setup; no new infrastructure beyond Zod unless an acceptance criterion requires it.

## Review Focus

- **Partial or duplicated content:** invalid collection shape, duplicate IDs, or missing referenced IDs must prevent repository construction and report the source path/record/field. Pin in Tasks 2–3.
- **Malformed nested data:** objective/dialog discriminants, range ordering, hitbox dimensions, probabilities, and optional status fields must be checked without accepting impossible combinations. Pin in Task 2.
- **Reference graph edge cases:** dialog start/next targets, cycles/terminal nodes, quest objective references, and optional references must not cause false acceptance or reject a valid graph. Pin in Task 3.
- **Asset bundle lifecycle races:** concurrent loads, repeated unloads, failed load cleanup, and area switches must not unload shared assets or leave incorrect loaded-state tracking. Pin in Task 5.
- **Boot failure visibility:** content validation, manifest initialization, and asset load failures must yield actionable user-facing boot state and development diagnostics, never silent fallback or an unhandled rejected promise. Pin in Task 6.

---

## File Structure

- `src/content/schema.ts` — Zod schemas and inferred content types.
- `src/content/ContentRepository.ts` — all-or-nothing validation, reference checks orchestration, immutable typed lookups, and lookup errors.
- `src/content/contentErrors.ts` — typed/formatting helpers for structural, integrity, manifest, and lookup diagnostics.
- `src/data/*.json` — static collections and combat configuration, with adjacent provisional-data note as needed.
- `src/content/loadContent.ts` — statically imported JSON assembly and repository creation boundary.
- `tests/content/schema.test.ts`, `tests/content/ContentRepository.test.ts`, `tests/content/loadContent.test.ts` — Node tests for schema, ID integrity, references, lookups, and starter data.
- `src/assets/manifest.ts` — manifest definitions and pure manifest-to-area integrity validation.
- `src/assets/AssetLoader.ts` — narrow PixiJS Assets adapter with one-time init and deduplicated bundle operations.
- `tests/assets/manifest.test.ts`, `tests/assets/AssetLoader.test.ts` — pure manifest validation and adapter tests with a fake Assets port.
- `src/scenes/BootScene.ts` — display actionable failure state while preserving existing success transition.
- `src/main.ts` — compose repository and asset loader into boot startup and route failures into BootScene.
- `tests/scenes/BootScene.test.ts` or existing boot test location — boot success/failure presentation behavior.
- `docs/MILESTONES.md` — mark only M2.1–M2.6 after their acceptance evidence exists; M2.7 stays unchecked.

## Task 1: Add Zod dependency and content schema foundations

**Files:**
- Modify: `package.json`, `bun.lock`
- Create: `src/content/schema.ts`
- Create: `tests/content/schema.test.ts`

**Interfaces:**
- Produces exported schemas/types for `ItemDef`, `EquipmentDef`, `EnemyDef`, `AttackDef`, `StatusEffectDef`, `RecipeDef`, `QuestDef`, `NoteDef`, `DialogDef`, `AreaDef`, and `CombatConfig`.
- Include data-only quest objective variants: `kill`, `reach`, `talk`, `collect_note`, `collect`, and `deliver`.
- Include data-only dialog conditions for documented flags/items/time; this task does not implement condition evaluation.

- [ ] **Step 1: Write failing schema tests** for valid examples from the architecture docs and invalid enum, missing required field, empty ID, non-positive duration/count/dimension, probability outside `[0, 1]`, reversed drop quantity range, malformed discriminated union, and missing conditional status fields. Assert issue paths identify the bad nested field.
- [ ] **Step 2: Run** `bun run test -- tests/content/schema.test.ts`; expected: FAIL because schema module is absent.
- [ ] **Step 3: Add Zod** as a runtime dependency using the repository's Bun lockfile workflow; do not upgrade unrelated dependencies.
- [ ] **Step 4: Implement** strict Zod schema definitions and inferred exported types in `src/content/schema.ts`. Use discriminated unions for use effects, quest objectives, and dialog condition/effect forms. Require `speedMult` for modifier status and `tickMs`/`tickDamage` for dot status. Keep unconfirmed gameplay values unconstrained beyond basic validity.
- [ ] **Step 5: Run** `bun run test -- tests/content/schema.test.ts`; expected: PASS.
- [ ] **Step 6: Run** `bun run typecheck`; expected: PASS.

## Task 2: Add static starter data and content loading boundary

**Files:**
- Create: `src/data/items.json`, `equipment.json`, `enemies.json`, `attacks.json`, `status-effects.json`, `recipes.json`, `quests.json`, `notes.json`, `dialogs.json`, `areas.json`, `combat.json`
- Create: `src/data/README.md` (or equivalent adjacent note explaining provisional markers)
- Create: `src/content/loadContent.ts`
- Create: `tests/content/loadContent.test.ts`

**Interfaces:**
- `loadContent(): ContentRepository` (or equivalent stable factory; concretely define in Task 3 interfaces before implementation).
- JSON files provide one collection per entity kind and one combat config object, statically imported into the TypeScript boundary.

- [ ] **Step 1: Write failing tests** that `loadContent()` returns all ten content collections/configuration, parses JSON through the schemas, and includes five area IDs, four note/journal records, raw/cooked strange-meat definitions, documented slime/demon examples, slow/poison statuses, an MVP campfire recipe, and combat config. Assert explicit provisional markers/adjacent notice are present and no tests claim values are finalized.
- [ ] **Step 2: Run** `bun run test -- tests/content/loadContent.test.ts`; expected: FAIL because data/loading module is absent.
- [ ] **Step 3: Add minimal provisional JSON** using internally consistent documented examples and IDs; include only enough content to exercise requested schemas. Clearly mark provisional status in a machine-readable content metadata field where compatible with the schemas, or in `src/data/README.md` when adding per-record fields would pollute runtime contracts.
- [ ] **Step 4: Implement** `loadContent()` using static JSON imports and the schema parser; delegate all reference checks and repository creation to Task 3.
- [ ] **Step 5: Run** `bun run test -- tests/content/loadContent.test.ts`; expected: PASS with the minimal valid repository.

## Task 3: Implement repository, reference integrity, and immutable lookups

**Files:**
- Create: `src/content/ContentRepository.ts`
- Create: `src/content/contentErrors.ts`
- Modify: `src/content/loadContent.ts`
- Create: `tests/content/ContentRepository.test.ts`
- Modify: `tests/content/loadContent.test.ts`

**Interfaces:**
- `ContentInput` contains `items`, `equipment`, `enemies`, `attacks`, `statuses`, `recipes`, `quests`, `notes`, `dialogs`, `areas`, and `combat`; `ContentRepository.create(input: ContentInput): ContentRepository` parses all collections/configuration, checks duplicate IDs and references, and returns only if every check passes.
- Read-only accessors: `item(id)`, `equipment(id)`, `enemy(id)`, `attack(id)`, `area(id)`, `quest(id)`, `note(id)`, `recipe(id)`, `status(id)`, `dialog(id)`, and `readonly combat`; collection iteration methods follow the same plural naming convention.
- Missing IDs throw `ContentLookupError`; invalid content errors carry source/collection, record ID where available, path, invalid/reference value, and readable message.

- [ ] **Step 1: Write failing tests** for duplicate IDs in each entity collection; invalid equipment attack, item status, enemy attack/drop, combat status, recipe item, quest enemy/area/dialog/note/item reward, note area, dialog start/next, and area bundle references. Include one valid branching dialog and one valid terminal node. Verify all-or-nothing behavior and diagnostics identify the source record and field.
- [ ] **Step 2: Add tests** for successful typed lookup/iteration, descriptive missing-ID error, and deep mutation attempts failing or leaving repository data unchanged (including nested arrays/objects).
- [ ] **Step 3: Run** `bun run test -- tests/content/ContentRepository.test.ts`; expected: FAIL because repository/error modules are absent.
- [ ] **Step 4: Implement** validation pipeline: parse structural schemas, collect duplicate IDs, run cross-reference checks against complete indices, format stable diagnostics, then deep-freeze validated objects and expose read-only maps/iteration. For dialog integrity, require existing start/next targets; do not prohibit valid cycles. Return arrays from plural collection accessors rather than exposing mutable internal maps.
- [ ] **Step 5: Wire** `loadContent()` to call `ContentRepository.create()` and include file/collection source context for validation errors.
- [ ] **Step 6: Run** `bun run test -- tests/content/ContentRepository.test.ts tests/content/loadContent.test.ts`; expected: PASS.

## Task 4: Define and validate asset bundle manifest

**Files:**
- Create: `src/assets/manifest.ts`
- Create: `tests/assets/manifest.test.ts`
- Inspect before implementation: `public/assets/` to enumerate actual existing files; do not create or claim final assets.

**Interfaces:**
- `assetManifest` contains Pixi-compatible bundles `boot`, `core`, and `area:<area-id>` for every area.
- `validateAssetManifest(manifest, areas): void` checks unique bundle names/aliases, required boot/core bundles, each area's bundle existence, no orphan area bundle, and area/bundle name consistency.

- [ ] **Step 1: Write failing tests** for missing boot/core, duplicate bundle names/aliases, missing area bundle, mismatched/orphan area bundle, valid empty bundle where no approved assets exist, and valid actual asset references.
- [ ] **Step 2: Run** `bun run test -- tests/assets/manifest.test.ts`; expected: FAIL because manifest module is absent.
- [ ] **Step 3: Implement** manifest type using the PixiJS v8 documented `{name, assets: [{alias, src}]}` shape; map all five areas to `area:<id>`. Use only actual existing paths, or empty bundles/placeholders clearly documented as placeholders when assets do not exist.
- [ ] **Step 4: Implement** pure manifest validation independent of PixiJS; include area ID and bundle name in actionable errors.
- [ ] **Step 5: Run** `bun run test -- tests/assets/manifest.test.ts`; expected: PASS.

## Task 5: Implement lazy asset loader with testable Pixi adapter

**Files:**
- Create: `src/assets/AssetLoader.ts`
- Create: `tests/assets/AssetLoader.test.ts`

**Interfaces:**
- `AssetLoader` accepts a narrow `AssetBackend` port (`init(manifest)`, `loadBundle(name)`, `unloadBundle(name)`) and the validated manifest.
- `initialize(): Promise<void>` initializes once and loads `boot` and `core`.
- `loadArea(areaId: string): Promise<void>` and `unloadArea(areaId: string): Promise<void>` load/unload only mapped area bundle names.
- Production factory adapts the PixiJS `Assets` API; content/repository code does not import PixiJS.

- [ ] **Step 1: Write failing tests** for shared boot/core init once; loading only requested area; repeated/concurrent same-area loads causing one backend call; unload idempotence; leaving area preserves boot/core; unknown area rejection; load failure preserving bundle context and allowing a later retry.
- [ ] **Step 2: Run** `bun run test -- tests/assets/AssetLoader.test.ts`; expected: FAIL because loader is absent.
- [ ] **Step 3: Implement** async state tracking and same-bundle in-flight promise deduplication; clear failed in-flight state so retry is possible. Use `Assets.init({manifest})`, `Assets.loadBundle(name)`, and `Assets.unloadBundle(name)` in Pixi adapter; do not unload shared bundles.
- [ ] **Step 4: Run** `bun run test -- tests/assets/AssetLoader.test.ts`; expected: PASS.
- [ ] **Step 5: Run** `bun run typecheck`; expected: PASS, including PixiJS v8 adapter types.

## Task 6: Integrate validation and assets into boot with visible errors

**Files:**
- Modify: `src/scenes/BootScene.ts`
- Modify: `src/main.ts`
- Create or modify: `tests/scenes/BootScene.test.ts` (or nearest existing scene-test convention)
- Modify: `docs/MILESTONES.md`

**Interfaces:**
- Boot setup sequence: validate manifest and content, initialize/load boot+core, then replace BootScene with MenuScene.
- BootScene receives/sets a typed startup failure message and renders a concise user-safe message; development diagnostics remain available through console/dev diagnostics with source/path detail.

- [ ] **Step 1: Write failing tests** for successful boot transition only after content and shared assets load; invalid content preventing menu transition; manifest/load failure showing the relevant message; no unhandled rejected startup promise. Ensure user-safe message is distinct from technical detail.
- [ ] **Step 2: Run** focused boot test; expected: FAIL because boot currently transitions directly to menu and exposes no error state.
- [ ] **Step 3: Implement** integration in `main.ts` and `BootScene`: perform validation and asset initialization in the existing boot path, catch typed failures, preserve BootScene, display concise remediation context, and report detailed diagnostics in development. Avoid logging raw stack as the sole UI.
- [ ] **Step 4: Run** focused boot tests and existing scene tests; expected: PASS.
- [ ] **Step 5: Update** `docs/MILESTONES.md` to mark M2.1–M2.6 complete only if each criterion is verified; leave M2.7 unchecked.

## Task 7: Full verification

**Files:**
- No new product files; verify all changed M2 files.

- [ ] **Step 1: Run** `bun run test`; expected: all tests pass.
- [ ] **Step 2: Run** `bun run typecheck`; expected: no TypeScript errors.
- [ ] **Step 3: Run** `bun run lint`; expected: no lint errors.
- [ ] **Step 4: Run** `bun run build`; expected: Vite production build succeeds and statically imported JSON/assets resolve.
- [ ] **Step 5: Review scope** against the design acceptance criteria; verify no atlas converter/export-pipeline work, no M3 map parser, and no unmarked provisional content has entered the diff.
