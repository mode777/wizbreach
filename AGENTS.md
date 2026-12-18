# Agent guidance

This repository builds **WIZBREACH**, a deterministic isometric tactics puzzle.
Follow these instructions before editing.

## Required reading

1. Read [docs/gdd.md](docs/gdd.md) — the authoritative design and normative
   rules (§5), levels and walkthroughs (§7), and technical scope (§10).
2. Read [docs/project-context.md](docs/project-context.md) — project stack,
   conventions, commands, and boundaries.
3. **For any UI, UX, visual, layout, onboarding, or asset work, you MUST read:**
   - [docs/reference/stitch-ux/stitch_wizbreach_ux_specification/](docs/reference/stitch-ux/stitch_wizbreach_ux_specification/) — the **actual HTML mocks** for every screen (Level Select, gameplay HUD/targeting, coach marks/quips, first-time enemy card, pause, settings, rules ledger, victory, defeat, Ward Secured) and the design tokens/components in
     [wizbreach_design_system.md](docs/reference/stitch-ux/stitch_wizbreach_ux_specification/wizbreach_design_system.md).
   - [docs/ux-concept.md](docs/ux-concept.md) — the text UX specification,
     component IDs, states, wireframes, and GDD traceability.
   Implement from these mocks and design system; they are visual references, not
   production code. The GDD remains authoritative for rules, behavior, and
   scope; if a mock conflicts with the written UX/GDD, flag the discrepancy in
   the issue/PR instead of silently picking one.
4. Consult [docs/architecture.md](docs/architecture.md),
   [docs/requirements/](docs/requirements/), and
   [docs/factory-hooks.md](docs/factory-hooks.md) as relevant to the change.

## Rules and verification

- **Keep rules deterministic.** There is no RNG in combat; enemy actions are a
  full simulation of the enemy phase in fixed order (Brute → Spitter → Mite,
  top-to-bottom, left-to-right). The Python reference engine in `tools/` must
  mirror `docs/gdd.md` §5 exactly.
- **Keep the Python reference engine and 3★ walkthroughs in sync.** Any change
  to levels, enemy stats, spells, or rules must update `tools/levels_data.py`,
  the maps/ghost previews/walkthroughs in `docs/gdd.md` §7, and Appendix B
  together so all five levels still pass 3★ verification.
- **Run `python3 tools/verify.py` from the repository root** after relevant
  edits (and `python3 -m py_compile tools/*.py` when editing Python). Expected
  output is `PASS 3-STAR` for L1–L5 and `ALL PASS`.
- **Keep docs and tools consistent.** Verify design-note claims (alternatives,
  forced moves, reachability) against the reference engine before adding them.
- **Keep action notation stable.** The walkthrough notation `M/B/G/X/W/E` is
  shared by `docs/gdd.md` and `tools/levels.py`; do not rename or change its
  meaning.
- **Python tools use the standard library only** (Python 3.10+) unless an issue
  explicitly changes the stack.

## Scope boundaries

- Respect v1 scope in `docs/gdd.md` §2/§11 and
  `docs/requirements/vertical-slice.md`: 5 levels, 3 wizards, 4 spells, 3 enemy
  types, 15 stars, Undo/Rewind, portrait PWA, no backend.
- Do not implement v1 non-goals (multiplayer, 3D, procedural campaign, upgrades,
  daily-seed mode, accounts, ads/IAP, localization beyond English, extra
  levels) unless an approved plan explicitly requests a scope change.
- When browser code is added, keep the rules engine pure and DOM-free, reuse the
  same resolver for ghost preview, and stay within the GDD §10 budgets.

## Integrity and factory files

- **Never weaken or remove checks, tests, or verified-walkthrough assertions.**
  Add or update tests for code/behavior changes; documentation-only changes do
  not need tests.
- **Do not modify factory-managed files** (`.github/`, `.opencode/`, `.agents/`,
  and `scripts/factory/`) unless the human-authored issue explicitly requests
  changes to the factory itself.
