# M6 Validation Record

UI, HUD, audio, and accessibility validation for M6.1–M6.9 against
`docs/MILESTONES.md`, `docs/DESIGN.md`, `docs/ARCHITECT.md`, and the WP-02 UI
mock (`design-wp02/gen.py` + `design-wp02/png-wp04/`, the current iteration of
the mock and the source of truth for the UI). The mock folder is a local design
artifact and is **not** tracked in git, so the durable in-repo specs are
`src/ui/tokens.ts` and this file.

Everything below describes the shipped M6 implementation. Values marked
provisional (biome palettes in `DESIGN.md`, final fonts, final music) stay
open decisions; nothing here invents a final value for them.

## Implementation map

| Concern | Code |
|---|---|
| UI tokens (palette/type/metrics, radius 0) | `src/ui/tokens.ts` |
| Shared components (button, bar, chip, bag slot, toast, slider, toggle, keybind row, quest row, choice row, boss bar, prompt, panel/background/dim) | `src/ui/primitives.ts` |
| Pure HUD view models (no PixiJS) | `src/ui/hudModel.ts` |
| In-game HUD mounting | `src/ui/HudView.ts` |
| Screen shake (deterministic, reduced-motion factor) | `src/ui/screenShake.ts` |
| Settings storage (`atp:settings`, v1) | `src/save/SettingsStore.ts` |
| Audio manager (unlock gate, volumes, 4 tracks, SFX) | `src/audio/AudioManager.ts` |
| Key labels + key capture | `src/input/keyLabels.ts`, `src/input/KeyboardInputAdapter.ts` |
| Scenes | menu `src/scenes/MenuScene.ts`, world + HUD wiring `src/scenes/WorldScene.ts`, pause/inventory/quest log/dialog/notes/settings/game over under `src/scenes/` |

## Automated validation

- `tests/ui/hudModel.test.ts` — HP/stamina labels (`KRITIS`, `KURANG`, `HABIS`),
  clock phase/day/time format (`Malam · Hari 2 · 21:00`), perfect-dodge states
  (`DODGE SIAP`, `BARU TERPAKAI`, `DODGE 4.0s`), bag slot view model, boss bar
  low-HP warning, locked-interaction prompt text.
- `tests/ui/screenShake.test.ts` — zero before/after the shake window,
  deterministic offset for a given simulation time, decay, and the
  `REDUCED_SHAKE_FACTOR` (0.25) behaviour.
- `tests/save/SettingsStore.test.ts` — `atp:settings` key space separate from
  `atp:save:<slot>`, version stamping, round-trip of volumes/reduce-shake/remaps,
  clamping, conflicting remap refusal, corrupt-storage fallback, reset.
- `tests/audio/AudioManager.test.ts` — one track per MVP area, no `AudioContext`
  and no playback before a user gesture, remembered track started on unlock,
  track switching/stop, and safe behaviour when audio is unavailable.
- `tests/input/KeyboardInputAdapter.test.ts` — raw key capture for remapping
  (captured key does not also fire a game action; unbound keys still resolve).
- `tests/core/GameClock.test.ts` — day counter advanced from elapsed time.
- `tests/scenes/SceneScaffold.test.ts` — world scene mounts a `hud` container
  above the world view, no scaffold placeholder labels remain, overlay close
  actions, dialog advance/choices.

## Browser validation (`bun run dev`)

Checked with the Chrome DevTools harness against the running dev server.

- **Internal resolution.** At 480×270 the HUD reads cleanly: `HP 70/70` and
  `STAMINA 100/100` bars with a fixed label column and 120px track, chip clock
  `☾ Malam · Hari 1 · 21:00`, three 36px bag slots bottom-left, `DODGE SIAP`
  bottom-right, and the centred interaction prompt `E — Bicara`.
- **Integer scaling.** `resizeCanvas` picks `floor(min(innerWidth/480, innerHeight/270))`
  for scales ≥ 1 (so 1440×810 renders 3×, 960×540 renders 2×) and a fractional
  fit below that; canvas CSS size is always an exact multiple of the internal
  buffer, so no resampling blur appears at integer scales. Letterbox colour is
  the `canvas` token (`#0B0F0D`).
- **Panels.** Pause (`Jeda`), inventory (`Tas — tekan I / Tab` with bag slots,
  equipment summary, item detail, and an explicit "M7" campfire strip), quest
  log (shape + prefix rows), and settings (`Pengaturan`) all use the same
  tokens: 4px spacing grid, `borderMuted` 1px frames, display 16 for titles,
  body 14 / meta 12 for rows, radius 0.
- **Dialog.** The panel grows to fit wrapped choices (rows are stacked from
  their measured height, not a fixed 20px line), and the interact prompt is
  hidden while a dialog or the note reader owns the input, matching the mock's
  FIX 6.
- **Settings.** Music/SFX sliders, fullscreen and reduce-shake toggles
  (`YA`/`TIDAK` text plus a checkbox glyph), two-column keybind grid, danger
  reset. Listening state renders `TEKAN` plus the notice
  `Tekan tombol… (Esc batal)`; remapping `Bawah` to `G` updated the row live in
  the browser (persistence across reloads is asserted by
  `tests/save/SettingsStore.test.ts`). Conflicts are refused with
  `Sudah dipakai: <aksi>` and the previous binding is kept.
- **Screen shake.** Applied only as a `WorldView` pixel offset (HUD, panels, and
  telegraphs do not move); reduced mode keeps 25% of the amplitude, not 0.

Contrast was computed from the tokens’ relative luminance (WCAG formula) for
every UI foreground colour against the human (`surface`/`canvas`), demon
(`worldAlt`) and cave (`world`/`worldDeep`) backgrounds: `fg` 9.47–16.77,
`metadata` 4.97–8.10, `accent` 6.49–10.59, `onAccent` on `accent` 10.59,
`onDanger` on `danger` 5.25. All text/label pairs therefore clear the AA
large-text ratio (3:1) and the body pairs clear 4.5:1. `borderMuted`
(2.72–4.44) is only used for 1px panel frames and slot borders — never for
text or status meaning, so its lower ratio does not carry information. The
combat telegraph (`CombatFeedbackView`) already pairs dark outer + white inner
outlines with a fill colour, so it survives the shake offset and the
reduced-motion setting.

## Not covered by M6 (documented, not implemented)

- **S-11 Game Over** stays explicitly labelled provisional (D-44): the panel
  exists (`GameOverScene`) but its final copy/flow is undecided.
- **S-09 save/load** is M7. The pause and inventory panels show the disabled
  rows (`⊘ Simpan — M7`, campfire `Simpan — tersedia di M7`) instead of hiding
  them, so the missing capability is visible rather than implied.
- **Boss HP bar** component exists and is tested (`bossHudModel`) but no boss
  enemy is in MVP content yet, so nothing mounts it; wire `HudModel.boss` when
  the cave boss lands (M8.2).
- **Locked-interaction prompt** (`interactionPromptLabel(key, target, true)` →
  `⊘ Pintu terkunci — butuh kunci`) exists but no MVP interactable carries a
  lock flag (doors auto-transition), so the locked variant is not produced in
  game yet. It stays because the mock shows it and the flag is a small content
  change, not a UI one.
- **Fonts are placeholders.** `Press Start 2P` and `VT323` are named in
  `src/ui/tokens.ts` with a monospace fallback; no font file is bundled and
  their licences are unverified (A-02), so no licence is claimed — see
  `CREDITS.md`.
- **Music/SFX are synthesized in code** (`AudioManager`), not third-party
  samples, so no attribution applies yet. Each of the 4 area motifs and the 9
  SFX is a single named seam (`trackForArea`, `playSfx`) to be replaced
  one-for-one by composed tracks.