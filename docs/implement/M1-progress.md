# SDD ledger — plan: docs/superpowers/plans/2026-12-09-m1-core-engine.md

Workspace: current checkout on `main`, explicitly selected by user; commits local only unless push is separately approved.
Baseline: `cf6426e`.
Baseline test: `bun run test` → 1 test file, 2 tests passed.

Pre-flight interface checks:
- Task 1 → Task 5: GameLoop provides fixed updates and simTime; Game consumes loop updates to advance GameClock and scenes. Consistent; GameLoop update callback will pass `dtSec` and incremented simulation timestamp.
- Task 2 → Task 5: EventBus and GameEvents are registry services; consistent.
- Task 3 → Task 4/5: Scene owns Pixi Container view, Services carries bus/input/clock; manager root and Game injection align; service construction remains pure except presentation container boundary.
- Task 4 → Task 5/7: SceneManager transition methods are async; Game boot and scene navigation must await/catch lifecycle transitions.
- Task 6 → Task 5/7: InputManager remains pure, KeyboardInputAdapter queues and stamps against simulation time; Game/bootstrap applies queued inputs at fixed updates. Consistent.

Ruling: commit task-sized changes locally as the plan says, but do not push to shared `origin/main` without separate user confirmation — user explicitly chose checkout but did not approve publishing.

Task 1:
- RED: `bun run test -- tests/core/GameLoop.test.ts` failed because `src/core/GameLoop` did not exist.
- Implemented bounded fixed-step accumulator, negative/non-finite delta handling, sim time, and interpolation callback.
- First GREEN run found test expectation used floating-point division (`floor(250 / (1000/60))` yielded 14 although 15 exact fixed steps fit); adjusted test to assert the intended exact count 15.
- Verification: focused 4/4, full suite 6/6, typecheck, lint, format:check, build all pass.
- Commits: `e436d62` implementation/tests; `4e9fe85` corrected cap assertion and format/lint issue.
- Task 1: complete (tests `bun run test` → 2 files, 6 tests passed).

Task 2:
- RED: focused EventBus tests failed on missing module; typecheck also failed on missing event contract.
- GREEN: event runtime 4/4, full suite 10/10, typecheck, lint, format:check, build all pass.
- Commit: `cfefda3`.
- Task 2: complete.

Task 3:
- RED: focused GameClock test failed because module was absent.
- GREEN: focused 4/4, full suite 14/14, typecheck, lint, format:check, build all pass.
- Ruling: GameClock requires explicit `startTimeMs` and `dayLengthMs` instead of defaulting example values — avoids silently finalizing provisional design values.
- Ruling: Scene has a Pixi `Container` view as a presentation contract per ARCHITECT; GameClock and service interfaces remain Node-safe.
- Commit: `80fa000`.
- Task 3: complete.

Task 4:
- RED: SceneManager test failed because module was absent.
- GREEN: six lifecycle/traversal tests pass; suite 20/20, typecheck, lint, format:check, build all pass.
- Ruling: `pop()` returns `Promise<void>` to make queued transitions awaitable and deterministic for callers — cost if wrong: minor public-interface mismatch from initial plan's void signature.
- Ruling: failed enter of replace restores prior stack/views; those exit callbacks may have released state but previous top is resumed for a consistent navigable state — cost if wrong: callers must tolerate exit→resume on rollback.
- Commit: `1f0c300`.
- Task 4: complete.

Task 5:
- RED: focused Game tests failed because module was absent.
- GREEN: focused 2/2, suite 22/22, typecheck, lint, format:check, build pass.
- Commit: `370953e`.
- Task 5: complete.

Task 6:
- RED: focused input tests failed because InputBuffer/InputManager modules were absent.
- Implemented documented default bindings, pure InputManager, timestamped buffer, browser adapter queue, blur/release cleanup.
- GREEN: focused input 7/7, suite 29/29, typecheck, lint, format:check, build pass.
- Ruling: `KeyboardInputAdapter` timestamps all browser events applied during a fixed update with that update's simulation time; it queues event order and does not use wall time, consistent with deterministic simulation and design spec. Cost if wrong: multiple real-time presses between ticks share a timestamp.
- Commit: `c79a1f5`.
- Task 6: complete.

Task 7:
- Initial browser smoke sequence exposed a documentation/behavior mismatch: dialog and pause overlays advertised controls processed by the blocked underlying WorldScene, so they did not close themselves. Reproduced after waiting for fixed updates; corrected overlay labels/handling and added a regression test checking shown action + callback.
- Verified dev navigation menu → world → dialog → world → pause → world → menu via browser keyboard dispatch; desktop and 360×640 canvas fit checked. Production preview loaded built relative assets (200 responses), rendered menu, and reported no console warnings/errors.
- GREEN: suite 32/32, typecheck, lint, format:check, production build pass.
- Task 7: complete.

Task 8:
- Marked M1.1–M1.8 complete in `docs/MILESTONES.md`; added M1 scaffold key instructions in README. M0.6–M0.7 and M2+ remain pending.
- Final verification: `bun run test` 32/32; `bun run typecheck`; `bun run lint`; `bun run format:check`; `bun run build`; production preview smoke test. `git diff --cached --check` clean.
- Commit: `8a5caa2` (Task 7; includes the related M1 checklist and README navigation update).

Final review:
- Reviewed the Task 7 diff, scene control labels/handlers, lifecycle ownership, and input timestamp path. Fixed the dialog/pause unreachable-control mismatch before commit; no further blocking findings.
- Planning artifacts remain untracked and excluded from implementation commits.
- Branch `main` is 8 commits ahead of `origin/main`; no push performed or authorized.
