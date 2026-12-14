# Asset Credits

This file tracks placeholder art, typefaces, audio, and third-party assets used
by the project.

| Asset / source                                                                | Author                                                   | License / terms                                                         | Usage                              | Status                            |
| ----------------------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------- | --------------------------------- |
| Regara prototype and grass reference tile drawn in `src/scenes/WorldScene.ts` | A Traveler Pledge project prototype (in-repository code) | Original project placeholder; no external source or third-party license | M0.7 browser readability prototype | Temporary; not approved final art |
| "Press Start 2P" display family named in `src/ui/tokens.ts`                   | Unverified (A-02)                                        | **Unverified — do not assume a license**                                | UI display type in the FigCraft mock | Placeholder only; no font file is bundled |
| "VT323" body family named in `src/ui/tokens.ts`                               | Unverified (A-02)                                        | **Unverified — do not assume a license**                                | UI body type in the FigCraft mock  | Placeholder only; no font file is bundled |
| Synthesized area motifs (guild/forest/demon/cave) and 9 combat/UI SFX in `src/audio/AudioManager.ts` | Generated in-repository code                             | Original project placeholder; no external samples                       | M6.7 placeholder music and SFX     | Temporary; replaced one-for-one when composed tracks land |
| FigCraft UI mock `design-wp02/gen.py` and `design-wp02/png-wp04/`              | A Traveler Pledge project design artifact                | Original project artifact (untracked in git)                            | Visual source of truth for M6 UI (spec recorded in `src/ui/tokens.ts`) | Reference only; not shipped as an asset |

No third-party image, sprite, tileset, or audio sample is currently credited
here. Add a row before integrating any externally sourced asset, including its
creator, source URL, license, required attribution, and the exact files that use
it. Do not treat generated or downloaded assets as cleared for release until
their terms are checked.

## Fonts (A-02, unresolved)

The mock names **Press Start 2P** and **VT323**. Neither font file ships with the
repository; `src/ui/tokens.ts` lists the families first and falls back to a
monospace family so text always renders. Their licences have **not** been
verified, so this document makes no licence claim. Before bundling either font,
record its author, source, licence, and required attribution in the table above.
