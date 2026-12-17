# M3 World, Maps, and Movement — Design

## Intent

Complete milestone M3.3–M3.10 so Regara can move through five connected prototype areas with readable tile/entity rendering, collision, camera bounds, and area transitions. Keep gameplay logic testable without a browser and retain temporary art status until the collaborator confirms final assets.

## Goals

- Implement ECS-lite world/entity/component storage, queries, and a player factory.
- Implement deterministic movement and grid-based AABB collision.
- Implement a pixel-rounded camera that follows the player and respects map bounds.
- Render map layers and entities in foot/Y order, with visible-tile culling/chunking and pooling for repeated effects where applicable.
- Load/unload area views and textures through an area manager with fade and destination spawn handling.
- Provide the five documented areas: `guild`, `forest`, `demon_1`, `demon_2` (including a small dungeon), and `cave`.
- Validate navigation, solid tiles, doors, interactive objects, and silhouette readability for each area.
- Work in strict dependency order from M3.3 through M3.10; verify, commit, and push each completed task before starting the next.

## Non-goals

- Combat, AI, quest progression, inventory/interactions behavior beyond map object placement, save/load, mobile support, final artwork/audio, or new areas.
- Introducing a physics engine or new dependencies without a demonstrated need.
- Treating placeholder visuals or provisional map/balance values as final art/design decisions.

## Constraints

- PRD governs product scope; ARCHITECT governs technical boundaries; DESIGN governs visual direction.
- Domain and simulation code must not import PixiJS. PixiJS remains in presentation/view code.
- Use the existing Tiled parser/interpreter and project dependencies/patterns.
- Preserve the clean working tree and commit only task-related changes. Push to the configured `origin/main` after each task as explicitly requested.
- A task is complete only when its acceptance criteria and relevant verification pass.

## Approaches considered

1. **Pure-core first, presentation later:** implement all domain systems first, then connect rendering/areas. This isolates logic but defers integration risk and end-to-end proof.
2. **Sequential integrated slices (selected):** implement each task in milestone order, completing and verifying each prerequisite before the next. This matches the dependency chain explicitly requested and keeps every commit reviewable.
3. **Vertical demo first:** build a playable movement prototype, then backfill abstractions. Rejected because it would violate the requested M3.3 → M3.10 prerequisite order and risk coupling domain logic to rendering.

## Implementation calls

- Follow M3.3, M3.4, … M3.10 exactly in order; no later task begins until the earlier task is verified, committed, and pushed.
- Use pure unit tests for ECS/movement/collision and browser smoke checks for visual/transition work, according to available tooling.
- Use the five area IDs already documented; the “five maps” count corresponds to the five names in ARCHITECT/MILESTONES.
- Resolve minor details from existing code conventions and source documents without changing product scope; surface any conflict that would require a product decision.

## Builder-owned details

The builder chooses concrete component types, query API, collision resolution details, render chunk granularity, map layouts, and test organization, provided the constraints and per-task acceptance criteria are satisfied. Any provisional visual/map values will be labeled as placeholders.
