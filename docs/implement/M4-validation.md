# M4 Validation Record

Combat and AI validation for M4.1–M4.11 against `docs/MILESTONES.md` and
ARCHITECT §11. All numbers below are the current provisional content values;
readability adjustments in M4.11 touched presentation only, never gameplay data.

## Automated validation

- `tests/combat/AttackInstance.test.ts` — windup/active/recovery boundaries,
  locked hitbox geometry for all facings (reach = owner edge to hitbox centre,
  so adjacent targets are hittable), cancelled attacks.
- `tests/combat/DamageCalc.test.ts` — PRD formula at stub-RNG extremes and
  midpoint, minimum damage 1, seeded-RNG determinism.
- `tests/combat/ThreatEvaluator.test.ts` — press-timestamp windows: inclusive
  outer boundary, last valid press at hit−1ms, parry window narrower than dodge.
- `tests/systems/PlayerControlSystem.test.ts` — idle/move/attack/dash/hurt/dead
  transitions, dash stamina + press-time cooldown, perfect-dodge iframes/slow/
  cooldown, parry cancel + knockback + stagger, normal attack otherwise.
- `tests/systems/CombatSystem.test.ts`, `tests/systems/StatusEffectSystem.test.ts`,
  `tests/combat/StatusEffects.test.ts` — one hit per attack, invulnerability,
  friendly fire off, hurt/dead routing, DoT ticks, ignore/refresh stacking.
- `tests/systems/EnemyAISystem.test.ts` — idle/patrol/chase/windup/attack/recover/
  stagger/dead cycle, deaggro, engaged definition, slowed movement speed.

## Readability (M4.11)

Automated contrast (`tests/combat/TelegraphReadability.test.ts`, WCAG ratio)
against every placeholder tile colour (light tan cave, mid greens, dark slate
demon I, mauve demon II):

- White and black telegraph outlines both measure **≥ 3:1** against every
  placeholder ground/decor colour, so telegraph edges stay legible on light
  and dark backgrounds independent of fill colour.
- Fill colours (enemy red, player yellow) measure ≥ 1.25:1 against all grounds;
  they are never the only signal — telegraphs also pulse during windup, flash
  solid white-bordered during active, and differ by shape (`line` vs `flash`).
- Presentation adjustment made for this milestone: telegraphs now draw a black
  outer outline under the white inner outline and pulse over a wider alpha
  range during windup. No gameplay values changed.

Browser inspections (480×270 internal, integer-scaled canvas):

- **Forest (mid-green ground):** slime windup telegraph captured as a pulsing
  red rectangle with a light border on the locked hitbox; player slash produced
  a white hit flash and damage numbers on the slime.
- **Demon I (dark slate ground):** player (teal/brown) and demon grunts
  (red-brown) stay visually distinct; a grunt repeatedly landed hits that
  knocked the player back while standing still. Telegraph-on-slate legibility
  is covered by the automated outline contrast ratios above (the 450ms windup
  window was not captured in the demon screenshots despite several attempts;
  the identical rendering path was captured in the forest).

## Known limitations (not M4 defects)

- Sprites are placeholder block figures tinted per kind (player teal, slime
  green, demons red-brown); final sprite/tileset work belongs to the asset
  pipeline milestone, and telegraph contrast must be rechecked then.
- Dash stamina has no passive regeneration because no regeneration value
  exists in the content data yet (tuning decision deferred to playtest).
- Enemy steering is direct (no A*); maps are authored so corridors keep the
  direct routes valid, as proven by the M3 navigation BFS.
