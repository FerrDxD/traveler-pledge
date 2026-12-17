# Asset pipeline proposal (M0.6)

> **Status: draft for collaborator review.** This proposal is not a record of agreement. M0.6 remains open until the asset collaborator reviews and confirms the format and workflow.

## Proposed source and export flow

1. Author pixel art in Aseprite (or an equivalent editor confirmed by the collaborator).
2. Keep the editable source file outside the runtime import path or in a clearly named source-art directory; commit it only if the collaborator wants source files versioned in this repository.
3. Export runtime assets as PNG with transparency where needed. Export a JSON frame/animation map alongside sprite sheets; use stable, lowercase aliases and explicit frame names.
4. Keep sprites and tiles aligned to the 16 px world grid. The 480×270 internal resolution and current 16×16 tile are prototype references, not a final character-size or atlas-layout decision.
5. Put exported runtime files under `public/assets/`, grouped by `boot`, `core`, and area. Register each runtime image in the matching bundle in `src/assets/manifest.ts`; keep area-only art out of boot bundles.
6. Validate atlas dimensions against the documented 2048×2048 maximum, check transparent padding and frame boundaries, and preview exports in the game at integer browser scales before accepting them.
7. Record creator, source, license, attribution text, and affected files in `CREDITS.md` before adding any externally sourced or generated art.

## Open for collaborator confirmation

- Preferred editor and whether editable source files belong in git.
- PNG plus JSON frame metadata versus another exporter/runtime format.
- Naming and folder conventions for animations, tiles, and area bundles.
- Atlas packing limits, padding/extrusion, and animation metadata details.
- Source-file ownership, license and attribution process for contributed art.

This is a practical proposal to unblock a prototype; it does not imply the collaborator has approved it. M2.7 atlas conversion remains pending until the runtime format is confirmed.
