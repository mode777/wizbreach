# Vertical slice requirements

**Status:** Design baseline checked in, browser baseline scaffolded
(TypeScript + Vite), the pure TypeScript rules engine implemented under
`src/rules/` (R1 rules, R2 preview contract, R5 star evaluation), canonical
L1–L5 level content implemented under `src/content/` with build-time validation,
TypeScript walkthrough replay, and Python/TypeScript oracle parity, and the
**Stage 5 browser app** implemented with a plain Canvas2D isometric board, tap
and optional-drag controller, Level Select entry view, L1–L5 playable through
the UI, and the full UX views/overlays (Pause, Settings, Rules Ledger,
first-time enemy cards, L1–L3 coach marks/quips, Victory, Defeat, Ward Secured).
The Python reference engine under `tools/` remains the executable spec for rules
and walkthroughs. Stage 5 progression/stars/onboarding/settings are session-only
in memory; Undo/Rewind controls render disabled/inert (history and charge
semantics are deferred to Stage 6), Gilded Ward status is displayed from session
stars but palette application is deferred, and persistence, audio/VFX runtime,
reduced-motion runtime effects, haptics, and PWA remain deferred to Stage 7.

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
- **R4 — Five authored levels.** Ship canonical L1–L5 JSON under
  `src/content/levels/` matching `../gdd.md` §7 and the §10.3 schema, validated
  against GDD §10.3 at build time, with reference walkthroughs that replay to
  3★ through the TypeScript rules engine.
- **R5 — Scoring and progression.** Three independent stars per level (win,
  win by Par, zero Core damage), 15 total, best result saved per level, linear
  level unlock, 15-star cosmetic Gilded Ward palette.
- **R6 — Reference verification.** `python3 tools/verify.py` from the repository
  root must report `PASS 3-STAR` for all five levels and `ALL PASS`; TypeScript
  and Python oracles must agree on previews, Core damage, and post-action state
  along every reference walkthrough. Any content or rules change keeps this
  true.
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
- **R9 — Browser app and Stage 5 UX contract.** Strict TypeScript + Vite
  builds a static app for both `VITE_BASE_PATH=/wizbreach/` and the relative
  `./` base, with passing `npm test`, `npm run lint`, `npm run typecheck`, and
  `npm run build` scripts. The app mounts into `#app`, makes no network requests
  or `localStorage` calls, and launches into Level Select (`SCR-LS`). All five
  levels (L1–L5) are playable to 3★ through tap-only DOM/canvas UI along their
  canonical JSON walkthroughs, exercising Move, Bolt, Gale, Swap, Ward, Mite,
  Spitter, and Brute; the full UX views/overlays (HUD, targeting/preview
  drawer, Pause, Settings, Rules Ledger, first-time enemy cards, L1–L3 coach
  marks and quips, Victory, Defeat, Ward Secured) render in the 360×640 portrait
  column with ≥44 px touch targets (48×48 Gale arrows) and zero console errors.
  Stage 5 contract: Undo and Rewind controls render disabled/inert (history and
  charge semantics are deferred to Stage 6); Retry and Replay reset the current
  level in memory; progression, best stars, unlocks, onboarding flags, and the
  five settings are session-only in memory (no storage); Gilded Ward locked/
  unlocked status is displayed from session stars (15/15) while palette
  application is deferred; audio/haptics/reduced-motion runtime effects remain
  stubs until Stage 7. Rules, content, level, and scoring requirements (R1–R8)
  are unchanged. Persistence across reloads, Undo/Rewind history, audio/VFX
  runtime, and the PWA service worker remain deferred to later stages.

## Acceptance criteria (v1)

- **AC1:** The production rules engine passes unit tests covering every bullet
  in `../gdd.md` §10.5, including preview-equals-resolution fuzzing.
- **AC2:** All five canonical levels load in L1–L5 order, validate against
  `../gdd.md` §10.3 (with build-time validation failing `npm run build` on
  invalid data), and replay their reference walkthroughs to 3 stars in the
  TypeScript engine with start-of-turn previews matching §7; reference
  walkthroughs pass content CI and match `docs/gdd.md` §7 / Appendix B, and
  TypeScript/Python oracle parity covers previews, Core damage, and post-action
  state.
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
- Done: browser shell scaffolded — `index.html`, `src/main.ts`, `src/shell.ts`,
  `src/styles.css`, strict `tsconfig.json`, `vite.config.ts` base-path
  resolution, `eslint.config.js`, `vitest.config.ts`, `package.json` +
  `package-lock.json`, and tests under `tests/`. `npm test`, `npm run lint`,
  `npm run typecheck`, and `npm run build` pass; both `/wizbreach/` and relative
  `./` builds emit loadable `dist/` shells.
- Done: pure TypeScript rules engine under `src/rules/` implements R1 rules
  (immutable state/action APIs, geometry and BFS move reachability, Bolt, Gale,
  Swap, Ward, §5.7 push/collision resolution, sequential enemy phase, Spitter
  LOS, turn flow), the R2 exact ghost preview from the shared enemy-phase
  resolver, and R5 star evaluation, with unit, fixed-seed preview-fuzz, and
  source-purity tests under `tests/rules/`.
- Done: public repo with GitHub Pages enabled (Actions workflow
  `.github/workflows/pages.yml`, post-merge dispatch). Because `package.json`
  exists, Pages now installs dependencies, runs `npm run build`, and deploys
  `dist/`; `site/index.html` remains only as a legacy fallback.
- Done: factory setup via `scripts/factory/setup-repo.sh --protect` — all
  `factory:*` labels, `main` branch protection (PR + 1 approval +
  `factory/gate`, no force pushes/deletions), Actions PR creation enabled,
  `checks.sh` runs `python3 tools/verify.py` and auto-detects npm `test`/`lint`,
  `e2e.sh` skips cleanly (no `e2e` script yet), and `post_merge.sh` dispatches
  Pages.
- Done: `OPENCODE_API_KEY` repository Actions secret set; factory agent
  workflows can run.
- Done: epic/roadmap workflow layer (Epic issue template, `factory:epic` label,
  `/factory roadmap`, `/factory materialize`, read-only Roadmap Planner,
  idempotent child-issue materialization, normal-flow guards for epics).
- Done: canonical L1–L5 JSON content under `src/content/levels/`, shared
  `types.ts`/`validate.ts`/`walkthrough.ts`/`levels.ts` modules implementing the
  GDD §10.3 validator, `M/B/G/X/W/E` action parser, and level-to-state builder;
  Vite build-start validation in `vite.config.ts`; and TypeScript replay,
  golden-preview, build-validation, and Python-oracle parity tests under
  `tests/content/`.
- Done: Stage 4 minimal playable L1 slice — pure `src/render/iso.ts`
  isometric projection/picking (≥92% board width, ≥60 px tiles, ≥44 px padded
  hit regions, DPR capped at 2) and pure `src/render/viewModel.ts` selectors;
  plain Canvas2D rendering in `src/render/board.ts` and `src/render/units.ts`;
  minimal `src/state/store.ts`; tap-only `src/ui/controller.ts` and
  `src/ui/hud.ts`; and tests under `tests/render/`, `tests/ui/`, and
  `tests/game/`. `src/shell.ts` remains as a legacy static shell.
- Done: Stage 5 browser app — pure GDD-derived copy/data in
  `src/content/reference.ts` (spell/enemy cards, ledger tabs, coach marks,
  Level Select hints, share-string formatter); in-memory session store in
  `src/state/session.ts` (L1 unlock progression, best stars, five settings,
  seen enemy/coach flags, injectable clock elapsed time; no storage/network);
  extended pure `viewModel`/`controller` for Bolt/Gale/Swap/Ward, Swap and Ward
  targeting, Gale optional drag with trial ghost trajectory, preview drawer,
  enemy Labels flag, and disabled/inert Undo/Rewind guards; renderer Swap/Ward
  highlights, trajectory markers, and Labels-gated enemy ID tags; full 360×640
  HUD and Level Select, Pause, Settings, Rules Ledger, tutorial (enemy cards,
  L1–L3 coach marks, quips), Victory/Defeat/Ward Secured result cards with
  Web Share/clipboard handling, and `src/ui/app.ts` view-state machine mounted
  from `src/main.ts`; tests under `tests/state/`, `tests/ui/`, `tests/render/`,
  and `tests/game/`.
- Not started / deferred: Stage 6 Undo/Rewind history and charge semantics
  (controls render disabled/inert in Stage 5); persistence/`localStorage` and
  reload-safe records/settings; Gilded Ward palette application (status is
  displayed from session stars); audio/VFX/reduced-motion runtime effects
  (settings toggle in memory only; reduced-motion class hook present) and
  haptics; PWA service worker; Playwright E2E checks.
