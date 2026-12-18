# Vertical slice requirements

**Status:** Design baseline checked in. Browser implementation is not yet
scaffolded; the Python reference engine under `tools/` is the executable spec
for rules and walkthroughs.

The full design is in [`../gdd.md`](../gdd.md). This file tracks the living
requirements for the v1 vertical slice; update it when scope changes.

## Required outcomes

- **R1 — Deterministic rules.** Implement the 5×5 rules exactly as specified in
  `../gdd.md` §5: one Move (≤2 tiles) and one Cast per wizard per turn; Bolt,
  Gale, Swap, Ward; push priority and collisions; Brute Heavy; fixed enemy phase
  order (Brute → Spitter → Mite; high y then low x); Spitter LOS blocked only by
  permanent Walls, Wards, and wizards. No RNG in the production rules engine.
- **R2 — Exact ghost preview.** After every player action, Undo, Rewind, and at
  turn start, show the exact per-enemy actions and predicted Core damage by
  simulating the full enemy phase on a copy of the current state.
- **R3 — Forgiveness tools.** Free unlimited Undo within the current Player
  Phase. Two Rewind charges per level attempt restoring the start of the latest
  completed player turn (or the defeat turn from the Defeat screen). Retry resets
  the attempt. None of these reduce stars.
- **R4 — Five authored levels.** Ship L1–L5 exactly as designed (`../gdd.md`
  §7): maps, Core HP, squad composition, enemies, Par values, and the verified
  reference solutions.
- **R5 — Scoring and progression.** Three independent stars per level (win,
  win by Par, zero Core damage), 15 total, best result saved per level, linear
  level unlock, 15-star cosmetic Gilded Ward palette.
- **R6 — Reference verification.** `python3 tools/verify.py` from the repository
  root must report `PASS 3-STAR` for all five levels and `ALL PASS`. Any content
  or rules change keeps this true.
- **R7 — Mobile browser constraints.** Portrait-first 360×640 baseline, fixed
  isometric board, tap/tap-again (optional drag for Gale), one-handed, static
  PWA with offline play after first load, no backend/accounts, no analytics by
  default, zero network requests during play. Published to GitHub Pages at
  `https://mode777.github.io/wizbreach/` (project base path `/wizbreach/`;
  Vite `base` from `VITE_BASE_PATH` or `./`). Performance budgets in
  `../gdd.md` §10.6 apply.
- **R8 — Accessibility and onboarding.** Tap-only path for every action, 44 px
  minimum targets, colorblind-safe shape plus color cues, reduced-motion mode,
  sound-independent feedback, contextual coach marks in L1–L3 and an in-game
  rules ledger.

## Acceptance criteria (v1)

- **AC1:** The production rules engine passes unit tests covering every bullet
  in `../gdd.md` §10.5, including preview-equals-resolution fuzzing.
- **AC2:** All five levels load, validate, and are completable with 3 stars;
  reference walkthroughs pass content CI and match `docs/gdd.md` §7 / Appendix B.
- **AC3:** Undo, Rewind, Retry, star persistence, and level unlocks work across
  reloads; Rewinds/Undo never change earned stars.
- **AC4:** Portrait phone, tablet, and desktop layouts show no overlapping HUD
  or horizontal scroll; cold load ≤ 1.5 MB compressed and TTI ≤ 2.5 s on the
  mid-tier 4G profile; offline after first load.
- **AC5:** No P0/P1 defects; zero console errors; zero gameplay network calls.

## Out of scope for v1

Multiplayer, 3D/free camera, procedural campaign, upgrade drafting, daily-seed
mode, accounts/cloud saves, ads/IAP, localization beyond English, extra levels,
voice, cutscenes, level editor. See `../gdd.md` §11.5 for post-launch backlog.

## Current state

- Done: complete GDD (`docs/gdd.md`), project context, architecture summary.
- Done: Python reference engine and walkthrough verifier (`tools/`); all five
  reference solutions pass 3★ checks.
- Done: public repo with GitHub Pages enabled (Actions workflow
  `.github/workflows/pages.yml`, post-merge dispatch); placeholder landing
  page at `https://mode777.github.io/wizbreach/` from `site/index.html`.
- Done: factory setup via `scripts/factory/setup-repo.sh --protect` — all
  `factory:*` labels, `main` branch protection (PR + 1 approval +
  `factory/gate`, no force pushes/deletions), Actions PR creation enabled,
  `checks.sh` runs `python3 tools/verify.py`, `post_merge.sh` dispatches Pages.
- Done: `OPENCODE_API_KEY` repository Actions secret set; factory agent
  workflows can run.
- Done: epic/roadmap workflow layer (Epic issue template, `factory:epic` label,
  `/factory roadmap`, `/factory materialize`, read-only Roadmap Planner,
  idempotent child-issue materialization, normal-flow guards for epics).
- Not started: browser app implementation (`src/`), PWA, art/audio assets,
  production tests, E2E checks. `scripts/factory/checks.sh` currently runs the
  Python reference verification only.
