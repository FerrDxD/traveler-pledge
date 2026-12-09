# M1 Core Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver M1 engine foundations: deterministic core services and input, a navigable scene stack, and browser boot to a minimal menu.

**Architecture:** Keep simulation services and scene lifecycle contracts pure TypeScript in `src/core`; keep browser keyboard adaptation in `src/input`; isolate PixiJS view construction in scene/presentation code. Incrementally integrate the existing PixiJS canvas and test pure modules in Vitest's Node environment.

**Tech Stack:** TypeScript strict, PixiJS v8, Vitest, Vite, Bun; no new dependencies planned.

**Spec:** `docs/superpowers/specs/2026-12-09-m1-core-engine-design.md`

## Global Constraints

- M1 only; M0.6–M0.7 and M2+ remain pending.
- Domain/simulation logic must not import PixiJS or browser globals.
- Fixed update interval is `1000 / 60` ms and maximum frame delta is `250` ms.
- Simulation time advances only by fixed updates; no wall-clock time in core.
- Keep GameClock day length/start time provisional and configurable; do not build day/night effects or monster behavior.
- Preserve current PixiJS bootstrap settings, 480×270 internal resolution, and resize/letterbox behavior.
- No new dependency unless required by an acceptance criterion.
- Do not commit `docs/implement/`; keep implementation plans/design docs uncommitted unless explicitly requested.

## Review Focus

- Large or negative frame deltas: clamp safely and do not run negative/extra fixed updates (Task 1 tests).
- Listener mutation or reentrant event emission: current dispatch uses a stable listener snapshot and future emissions see changes (Task 2 tests).
- Scene lifecycle errors or transition requests during update: stack and view stay consistent, no duplicate enter/exit (Task 4 tests).
- Keyboard repeat, key release, remapping collision, and multiple events before one tick: actions and simulation timestamps remain deterministic (Task 6 tests).
- Small browser viewport and missing mount/runtime initialization error: preserve existing scaling and surface startup failures (Task 7 browser smoke check).

---

## File Structure

- `src/core/GameLoop.ts` — fixed-step accumulator, simulation time, render alpha.
- `src/core/GameClock.ts` — deterministic elapsed/in-game clock.
- `src/core/Events.ts` — event-name and payload contract.
- `src/core/EventBus.ts` — typed synchronous dispatch and unsubscribe.
- `src/core/Scene.ts` — scene interface and lifecycle contract.
- `src/core/SceneManager.ts` — stack transitions and update/render traversal.
- `src/core/Services.ts` — services object contract and M1 construction seam.
- `src/core/Game.ts` — orchestrates services, scenes, loop, update, and render.
- `src/input/bindings.ts` — default actions and keyboard bindings.
- `src/input/InputBuffer.ts` — pure timestamped press queue.
- `src/input/InputManager.ts` — browser-independent input state and remapping.
- `src/input/KeyboardInputAdapter.ts` — DOM keyboard listeners, event queue, and cleanup.
- `src/scenes/*Scene.ts` — five minimal scene scaffolds; presentation-only PixiJS views.
- `src/main.ts` — integrate Game with existing Application/ticker/mount; keep current canvas sizing.
- `tests/core/*.test.ts`, `tests/input/*.test.ts` — Node unit tests for pure logic.
- `tests/core/Events.type-test.ts` — compile-time event contract assertions.
- `docs/MILESTONES.md` — check M1 items only when proven complete.

## Task 1: Fixed-step game loop and simulation time

**Files:**
- Create: `src/core/GameLoop.ts`
- Test: `tests/core/GameLoop.test.ts`

**Interfaces:**
- Produces: `STEP_MS = 1000 / 60`, `MAX_FRAME_MS = 250`, `GameLoop.tick(deltaMs: number): void`, `GameLoop.simTimeMs: number`.
- Constructor accepts `update(dtSec: number, simTimeMs: number): void` and `render(alpha: number): void` callbacks.

- [ ] **Step 1: Write tests** for no update below one step; one update at one step; multiple updates; 250 ms cap; negative delta treated as zero; simulation time increments exactly one fixed step per update; render once each tick with `0 <= alpha < 1`.
- [ ] **Step 2: Run** `bun run test -- tests/core/GameLoop.test.ts`; expected: failing tests due to missing module.
- [ ] **Step 3: Implement** the accumulator loop with clamped input delta and simulation time incremented in fixed steps.
- [ ] **Step 4: Run** `bun run test -- tests/core/GameLoop.test.ts`; expected: all focused tests pass.
- [ ] **Step 5: Commit** `feat: add deterministic fixed-step game loop`.

## Task 2: Typed event contract and mutation-safe bus

**Files:**
- Create: `src/core/Events.ts`, `src/core/EventBus.ts`
- Test: `tests/core/EventBus.test.ts`, `tests/core/Events.type-test.ts`

**Interfaces:**
- Produces: `GameEvents`, `EventBus<Events extends object = GameEvents>`, `on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): () => void`, `emit<K extends keyof Events>(event: K, payload: Events[K]): void`.
- `GameEvents` contains the event names and payloads enumerated in `ARCHITECT.md` section 7.4; payloads remain explicit objects (use `Record<string, never>` for no-payload `player:died`).

- [ ] **Step 1: Write runtime tests** for ordered synchronous delivery, unsubscribe, idempotent unsubscribe, adding/removing listeners during emit (current snapshot unaffected; next emit reflects changes), and nested emit.
- [ ] **Step 2: Add type assertions** that valid event/payload compiles and invalid event names or payload properties fail using `@ts-expect-error`.
- [ ] **Step 3: Run focused tests and typecheck**; expected: missing exports and contract failures.
- [ ] **Step 4: Implement** per-event listener sets and snapshot iteration; avoid `any` and ensure unsubscribing a removed listener does not throw.
- [ ] **Step 5: Verify** with `bun run test -- tests/core/EventBus.test.ts` and `bun run typecheck`.
- [ ] **Step 6: Commit** `feat: add typed mutation-safe event bus`.

## Task 3: Game clock and service/scene contracts

**Files:**
- Create: `src/core/GameClock.ts`, `src/core/Services.ts`, `src/core/Scene.ts`
- Test: `tests/core/GameClock.test.ts`

**Interfaces:**
- Produces: `GameClock` with configurable `startTimeMs` and `dayLengthMs`, `advance(deltaMs: number): void`, and readonly `elapsedMs`, `timeOfDayMs`.
- Produces `Services` as a typed M1 registry for bus, input, clock; future service slots may be optional until those services exist, without dummy implementations.
- Produces `Scene` with readonly Pixi `view`, `blocksUpdate`, `blocksRender`, and `enter(params?: unknown)`, `exit()`, optional `pause()/resume()`, `update(dtSec: number)`, optional `render(alpha: number)`.

- [ ] **Step 1: Write GameClock tests** for configured start, deterministic advancement, wrap at day length, zero advance, and rejection/ignoring of negative or non-finite delta (settle one consistent validation policy and test it).
- [ ] **Step 2: Run focused test**; expected: fail because `GameClock` is absent.
- [ ] **Step 3: Implement** clock math without Date/performance/window access; day duration defaults must be clearly provisional.
- [ ] **Step 4: Add** service and scene interfaces without implementation-layer imports into core contracts except the scene's presentation `Container` type.
- [ ] **Step 5: Verify** focused tests and typecheck; add a test assertion that core clock imports no browser API by keeping it Node-executable.
- [ ] **Step 6: Commit** `feat: add game clock and engine contracts`.

## Task 4: Scene stack lifecycle

**Files:**
- Create: `src/core/SceneManager.ts`
- Test: `tests/core/SceneManager.test.ts`

**Interfaces:**
- Consumes: `Scene` from Task 3 and a Pixi `Container` root.
- Produces: `push(scene, params?)`, `pop(): void`, `replace(scene, params?)`, `update(dtSec)`, `render(alpha)`, `top(): Scene | undefined`, `size`.
- Scene transition calls return `Promise<void>` to support asynchronous `enter`; reject on lifecycle errors after restoring a consistent stack/view/lifecycle state.

- [ ] **Step 1: Write tests** for push/pause/enter order, pop/exit/remove/resume order, replace, empty pop, update/render blocking flags, asynchronous enter, failed enter rollback, and transition requested inside update.
- [ ] **Step 2: Run focused tests**; expected: fail because manager is absent.
- [ ] **Step 3: Implement** serialized queued transitions at a safe boundary; traverse a stable stack snapshot for updates/renders and observe `blocksUpdate`/`blocksRender` semantics from top downward.
- [ ] **Step 4: Verify** focused tests and typecheck; ensure failed callbacks do not leave duplicate views or an active scene absent from the stack.
- [ ] **Step 5: Commit** `feat: add lifecycle-safe scene stack`.

## Task 5: Game orchestration

**Files:**
- Create: `src/core/Game.ts`
- Test: `tests/core/Game.test.ts`

**Interfaces:**
- Consumes: `GameLoop`, `GameClock`, `EventBus`, `SceneManager`, and `Services` from prior tasks.
- Produces: `Game` with `start(initialScene)`, `tick(deltaMs)`, `destroy()`, and access to scene manager/services for composition/testing.
- Accept injected view root and services; no hidden singleton or browser dependency.

- [ ] **Step 1: Write tests** proving fixed updates advance GameClock and scene update in stable order, render interpolates once per tick, start enters initial scene, and destroy cleans up/blocks further ticks.
- [ ] **Step 2: Run focused tests**; expected: fail because `Game` is absent.
- [ ] **Step 3: Implement** orchestration; ensure game clock advances from GameLoop's fixed update callback exactly once per update.
- [ ] **Step 4: Verify** focused tests and typecheck.
- [ ] **Step 5: Commit** `feat: orchestrate core game services`.

## Task 6: Remappable keyboard input and timestamp buffer

**Files:**
- Create: `src/input/bindings.ts`, `src/input/InputBuffer.ts`, `src/input/InputManager.ts`, `src/input/KeyboardInputAdapter.ts`
- Test: `tests/input/InputBuffer.test.ts`, `tests/input/InputManager.test.ts`

**Interfaces:**
- Produces actions from ARCHITECT.md 10.1: `move_up`, `move_down`, `move_left`, `move_right`, `attack`, `dash`, `interact`, `use_item_1`, `use_item_2`, `use_item_3`, `bag`, `pause`.
- `InputManager` supports remapping and queries current down/pressed/released state without DOM access.
- `InputBuffer.push(action, pressedAtMs)`, `consume(action, nowMs, bufferWindowMs): BufferedPress | undefined`, and `clearExpired(nowMs, bufferWindowMs)`; buffer duration is an explicit input and not a balance constant baked in.
- Adapter accepts injected `Window`/event target and a simulation-time getter; `destroy()` removes listeners.

- [ ] **Step 1: Write tests** for timestamp ordering, consume once, expiry boundary, duplicate press, release state, remapping, remap collision policy (reject conflicting mapping), multiple events before a fixed tick, and adapter cleanup using a minimal fake event target or DOM-free injected callbacks.
- [ ] **Step 2: Run focused tests**; expected: fail because modules are absent.
- [ ] **Step 3: Implement** pure input state and buffer; preserve documented defaults (WASD/arrows, J/Z, K/Space, E, 1–3, I/Tab, Escape) without relying on key repeat as new presses.
- [ ] **Step 4: Implement** browser adapter that queues ordered key events and applies them at the next fixed update using the supplied simulation timestamp; no `Date.now()` or `performance.now()` in core.
- [ ] **Step 5: Verify** focused input tests, full test suite, typecheck, and lint.
- [ ] **Step 6: Commit** `feat: add remappable keyboard input`.

## Task 7: Scene scaffolds and browser boot integration

**Files:**
- Create: `src/scenes/BootScene.ts`, `MenuScene.ts`, `WorldScene.ts`, `PauseScene.ts`, `DialogScene.ts`
- Modify: `src/main.ts`, `src/core/Game.ts`, optionally `src/style.css`
- Test: browser smoke verification (no new browser-test dependency)

**Interfaces:**
- Consumes: Game and input adapter from earlier tasks.
- Produces a menu-first boot flow; development-only documented keyboard navigation reaches World, pushes Pause/Dialog overlays, and pops overlays back to prior scene.
- `BootScene` transitions to `MenuScene`; each scaffold owns/destroys its Pixi view and registers/unregisters temporary input handling safely.

- [ ] **Step 1: Implement scene views** with restrained placeholder shapes/text only; do not introduce final palette, fonts, art assets, or gameplay.
- [ ] **Step 2: Integrate main bootstrap** with existing Pixi `Application`, ticker delta, and canvas; preserve internal 480×270 and existing resize/letterbox logic.
- [ ] **Step 3: Run dev server and browser smoke test** at desktop and smaller viewport: menu appears, documented transitions work, canvas fit remains intact, and console has no errors.
- [ ] **Step 4: Run production build and preview**; verify relative-base assets load and the same boot path works.
- [ ] **Step 5: Commit** `feat: boot game into navigable scene scaffolds`.

## Task 8: M1 docs, acceptance, and final gate

**Files:**
- Modify: `docs/MILESTONES.md`, `README.md` (only if new run/navigation instructions are needed)

- [ ] **Step 1: Mark M1.1–M1.8 complete only when the corresponding code and tests exist; keep M0.6–M0.7 and M2+ unchecked.**
- [ ] **Step 2: Run** `bun run test`, `bun run typecheck`, `bun run lint`, `bun run format:check`, `bun run build`; expected: all exit successfully.
- [ ] **Step 3: Review staged changes** to ensure `docs/implement/` and other plans are excluded.
- [ ] **Step 4: Commit** `docs: record M1 engine acceptance`.
