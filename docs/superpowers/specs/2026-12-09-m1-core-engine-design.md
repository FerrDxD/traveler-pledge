# M1 Core Engine — Design

## Intent

Implement milestone M1 for A Traveler Pledge: a small, testable engine foundation that boots to a menu and supports scene navigation, deterministic fixed-step simulation, typed events, game time, and remappable keyboard input. Preserve the existing desktop browser + PixiJS presentation shell, while keeping core/domain logic testable in Node without PixiJS or browser globals.

## Goals

- Implement `Game`, a `Services` registry, a `Scene` contract, and app bootstrap.
- Add a 60 Hz fixed-step `GameLoop`, bounded frame delta, simulation time, and render interpolation.
- Implement a scene stack with clear `enter`/`exit`/`pause`/`resume` lifecycle behavior.
- Implement a typed synchronous `EventBus` with unsubscribe and safe dispatch when listeners add/remove listeners during emission.
- Implement deterministic `GameClock` logic with focused tests.
- Add navigable `BootScene`, `MenuScene`, `WorldScene`, `PauseScene`, and `DialogScene` scaffolds.
- Add a keyboard `InputManager`, default bindings, rebinding, and timestamped `InputBuffer` that can be tested without a browser.
- Keep Node unit tests independent of PixiJS imports.

## Non-goals

- M0.6–M0.7 asset pipeline, final art direction, or asset production.
- M2 content validation, asset bundles, audio, save/load, or data-driven gameplay.
- Combat, world simulation, player movement, polished menu/UI, and gamepad support.
- Finalizing provisional gameplay values in `ARCHITECT.md` or `DESIGN.md`.

## Constraints

- Follow `docs/PRD.md`, `docs/ARCHITECT.md`, `docs/DESIGN.md`, and M1 acceptance criteria in `docs/MILESTONES.md`.
- Domain and simulation code must not import PixiJS. PixiJS views belong in presentation scenes/adapters.
- Fixed update is 1/60 second. Cap incoming frame time at 250 ms; render alpha is the accumulator fraction.
- All simulation timestamps advance from fixed steps, not wall-clock time.
- Scene operations must not leave stack/view/lifecycle state inconsistent if a scene lifecycle callback fails or requests navigation during an update.
- Preserve existing dependencies and scripts unless a verified requirement necessitates change.
- Do not include `docs/implement/` in commits. Keep M0.6–M0.7 and later milestones pending.

## Approaches considered

1. **Build all engine and scene code directly against PixiJS.** Fast to see a running screen, but couples lifecycle and simulation logic to rendering and makes Node-only testing harder. Rejected because it conflicts with the architecture's separation rule.
2. **Build and test the core first, then add a thin PixiJS adapter and navigable scene scaffolds.** Slightly more setup, but keeps timing, event, input, and scene lifecycle behavior pure and independently verifiable. Recommended and selected as the implementation direction.
3. **Implement each milestone item as an isolated mini-feature without an integrated boot path.** Maximizes local isolation but postpones proof that the game reaches the menu and transitions scenes. Rejected because the M1 completion criterion explicitly requires boot and navigation.

## Proposed structure and behavior

- Put engine contracts and pure services in `src/core/`: `Scene`, `Services`, `EventBus`, `GameClock`, `GameLoop`, `SceneManager`, and `Game`.
- Put keyboard bindings, browser input adapter, and pure timestamp buffer in `src/input/`.
- Put the five scene scaffolds in `src/scenes/`; separate pure scene/navigation intent from PixiJS view construction where practical. Scenes are intentionally minimal and make no assumptions about final visual style.
- Keep browser event listeners and Pixi ticker wiring in presentation/bootstrap code. Keyboard mapping supports the documented default actions and remapping; avoid querying `window` from domain logic.
- Timestamp browser key presses against the current simulation clock at the input adapter boundary, enqueue them until the next fixed update, and keep the queue/buffer itself pure. If several browser events arrive between updates, preserve their event order and assign the current simulation timestamp consistently rather than reading wall-clock time in core logic.
- Scene manager updates the visible stack top-down until a scene blocks updates; rendering follows the corresponding `blocksRender` rules. Lifecycle operations use a defined transition boundary so nested transitions cannot corrupt iteration.
- `GameLoop.tick(deltaMs)` clamps delta to [0, 250] ms, executes zero or more fixed updates, advances `simTimeMs` once per update, and calls render once with alpha in [0, 1).
- `GameClock` advances only from simulation updates and exposes elapsed/in-game time without depending on system time. Starting time and day length remain explicit configurable/provisional values; M1 does not implement visual day/night effects or spawn behavior.
- Event dispatch uses a snapshot of listeners so subscription changes during a synchronous emit affect later emissions, not the current dispatch; unsubscribe is idempotent.
- Boot flow displays a minimal menu scaffold; documented development-only keyboard controls provide menu → world, pause overlay, dialog overlay, and return/pop navigation. No playable world, final UX, or art is implied.
- Integrate with the current `src/main.ts` PixiJS setup and preserve its canvas size/scaling/render settings.

## Verification / acceptance

- Pure tests cover fixed-step accumulation, delta cap, simulation-time progression, interpolation bounds, game clock progression, event type/dispatch/unsubscribe mutation cases, scene stack lifecycle and blocking semantics, input remapping, and timestamp buffer behavior.
- Include a compile-time type contract check for valid and invalid event names/payloads, since runtime tests cannot establish generic type safety.
- Unit tests run in Node and core modules have no PixiJS/browser imports.
- Browser smoke test confirms boot to menu and the scaffold scene transitions, with no console errors.
- `bun run test`, `bun run typecheck`, `bun run lint`, `bun run format:check`, and `bun run build` pass.
- Mark M1 checklist items complete only after their acceptance tests pass; do not mark M2+ or M0.6–M0.7 complete.
