# Vertical slice requirements

**Status:** Design baseline checked in, browser baseline scaffolded
(TypeScript + Vite), the pure TypeScript rules engine implemented under
`src/rules/` (R1 rules, R2 preview contract, R5 star evaluation), canonical
L1–L5 level content implemented under `src/content/` with build-time validation,
TypeScript walkthrough replay, and Python/TypeScript oracle parity, and the
**Stage 5–6 browser app** implemented with a plain Canvas2D isometric board, tap
and optional-drag controller, Level Select entry view with a saved-attempt
Continue affordance, L1–L5 playable through the UI, the full UX views/overlays
(Pause, Settings, Rules Ledger, first-time enemy cards, L1–L3 coach marks/quips,
Victory, Defeat, Ward Secured), working Undo/Rewind/Retry, `wizbreach.v1`
`localStorage` persistence of unlocks/stars/settings and active-attempt resume,
and the cosmetic Gilded Ward palette. Active-attempt semantics are clarified:
it is persisted after state-changing actions and settings changes; pause-retry
writes a fresh initial attempt; it is cleared on victory, defeat-retry, and
level change; it is preserved on Pause → Level Select; corrupt or
version-mismatched data silently falls back to defaults. The Python reference
engine under `tools/` remains the executable spec for rules and walkthroughs.
**Stage 7 polish** is implemented: local Web Audio music/SFX with
unlock-on-first-gesture, independent mute, pre-decode and silent fallback;
GDD §6.3 motion timelines with Reduced Motion crossfades; optional haptics;
color-independent canvas cues and numeric labels; focus-trapped dialogs,
roving-tab Ledger keyboard navigation and polite/assertive live regions;
responsive/reflow guards for all five target viewports and 200% text; and the
800 KB audio / 1.25 MB art+audio asset budgets with `npm run check:assets`.
Stage 8 PWA/offline caching, final load/TTI verification, Playwright E2E
automation, and deployment verification remain deferred.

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
- **R3 — Forgiveness tools.** During the Player Phase each successful Move/Cast
  pushes an Undo snapshot; free unlimited Undo restores the exact board,
  budgets, HP, Ward, and preview back to `S_T` and is unavailable at turn start,
  after End Turn, during enemy-phase resolution, or in a terminal state.
  Two Rewind charges per level attempt restore `S_{T-1}` during Player Phase
  `T ≥ 2` or `S_T` from the Defeat screen, clear Undo history, and walk back
  earlier snapshots on repeated use. Retry resets the attempt to its initial
  state with 2 charges and empty Undo history. Undo, Rewind, and Retry never
  affect stars; share strings report rewinds used.
- **R4 — Five authored levels.** Ship canonical L1–L5 JSON under
  `src/content/levels/` matching `../gdd.md` §7 and the §10.3 schema, validated
  against GDD §10.3 at build time, with reference walkthroughs that replay to
  3★ through the TypeScript rules engine.
- **R5 — Scoring and progression.** Three independent stars per level (win,
  win by Par, zero Core damage), 15 total, best result saved per level, linear
  level unlock (L1 first; any win unlocks the next), persisted across reloads
  in `wizbreach.v1` `localStorage` (best records only improve). At 15/15 stars
  the cosmetic Gilded Ward palette is applied as a gold-tinted Core/UI-trim
  class with no gameplay-state or rules effect, no separate toggle, and persists
  across reloads; it remains locked below 15/15.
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
- **R9 — Browser app and Stage 6 UX contract.** Strict TypeScript + Vite
  builds a static app for both `VITE_BASE_PATH=/wizbreach/` and the relative
  `./` base, with passing `npm test`, `npm run lint`, `npm run typecheck`, and
  `npm run build` scripts. The app mounts into `#app`, makes no network requests
  and no console errors, and launches into Level Select (`SCR-LS`). All five
  levels (L1–L5) are playable to 3★ through tap-only DOM/canvas UI along their
  canonical JSON walkthroughs, exercising Move, Bolt, Gale, Swap, Ward, Mite,
  Spitter, and Brute; the full UX views/overlays (HUD, targeting/preview
  drawer, Pause, Settings, Rules Ledger, first-time enemy cards, L1–L3 coach
  marks and quips, Victory, Defeat, Ward Secured) render in the 360×640 portrait
  column with ≥44 px touch targets (48×48 Gale arrows). Stage 6 contract:
  Undo/Rewind work through store attempt history and charges, Retry resets to a
  fresh initial attempt with 2 charges and empty Undo history, share strings
  report rewinds used, and progression/best records/unlocks/five settings plus
  a valid active attempt persist to the single `wizbreach.v1` `localStorage`
  boundary (saved value < 50 KB; corrupt/version-mismatched data falls back
  silently to defaults). Level Select renders saved stars/unlocks and a Continue
  affordance for a valid active attempt that resumes exact state, Undo/Rewind
  stacks, charges, and rewinds-used; Pause → Level Select preserves the attempt;
  starting another level clears/replaces it. Gilded Ward applies the cosmetic
  gold Core/UI-trim palette at 15/15 with no rules effect or separate toggle.
  Stage 7 audio/haptics/reduced-motion/accessibility polish, local asset
  budgets, focus/live-region infrastructure, and responsive/reflow guards are
  implemented (see the Stage 7 polish contract below). The Stage 8 PWA service
  worker, final load/TTI verification, Playwright E2E, and deployment
  verification remain deferred. Rules, content, level, and scoring
  requirements (R1–R8) are unchanged.

## Stage 7 polish contract

- **Motion and Reduced Motion (GDD §6.3):** Every core feedback event maps to
  the GDD §6.3 vocabulary and timing: select 80 ms; Move 140 ms/tile; Bolt
  200 ms; Gale 160 ms cast + 110 ms/tile + 220 ms impact; Rift fall 320 ms;
  Swap 240 ms; Ward raise 180 ms and break 160 ms; enemy move/attack
  140/260 ms; victory/defeat result 600 ms; turn transition 150 ms. No step
  exceeds 600 ms. Reduced Motion substitutes opacity crossfades, removes
  slides, lifts, shake, and nudge, and disables haptics. Rules resolution and
  input are never gated by animation; tapping during the enemy phase completes
  or skips the remaining timeline without dispatching or changing state, and
  new actions/Undo/Rewind/overlay/destroy cancel stale animation.
- **Haptics:** Optional best-effort vibration emits 10 ms taps for selection
  and valid casts and a 25 ms double pulse for Core damage. Haptics are
  suppressed while Reduced Motion or best-effort battery-saver (unsupported
  battery APIs are treated as unavailable, not battery-saving) is active, while
  the stored Haptics toggle value is retained. Unsupported vibration APIs are
  silent no-ops.
- **Audio:** A single Web Audio manager unlocks on the first user gesture,
  pre-decodes the local manifest, starts/switches menu and gameplay music,
  plays the specified SFX cues, and mutes Music and SFX independently via
  separate gains. Missing AudioContext, failed resume/decode/fetch, or
  unsupported browsers leave gameplay fully playable and silent without
  console errors. All asset URLs come from Vite's local pipeline; there are no
  external/API/analytics/font requests, and audio suspends on blur/hidden.
- **Visual cues:** Terrain, wizards, enemies, HP/Core values, intents,
  targeting shapes, and Rift/Ward/Wall states remain distinguishable without
  color through silhouettes, shapes, patterns, and text. Numeric labels
  accompany HP/Core/stars/turn/End Turn/damage/intent values. Enemy IDs remain
  optional via the persistent Labels toggle and a non-persistent reveal.
- **Accessibility:** All controls have accessible names/states and at least
  44×44 CSS px targets (Gale arrows 48×48). Pause, Settings, Ledger, tutorial
  enemy cards, and result cards expose dialog semantics, move focus in, trap
  Tab/Shift+Tab, close on Escape, and restore focus to the invoking control
  (including nested Pause → Settings/Ledger). Ledger tabs support
  arrow/Home/End roving-tab navigation. Turn, preview, action, and result
  changes are announced via polite/assertive live regions, and the board
  exposes an accessible summary. Opening/closing overlays never dispatches a
  game action or mutates game state.
- **Responsive and reflow:** At 360×640, 390×844, 412×915, 768×1024, and
  1280×800 there is no overlapping HUD or horizontal scroll, with centered
  capped columns, wrapping bars/cards, scrollable overlays, safe areas, the
  portrait layout, and the bottom action bar retained. At 200% text, content
  reflows and wraps without clipping fixed-height/nowrap containers.
  `prefers-reduced-motion` auto-enables and persists Reduced Motion on load
  and on media-query changes.
- **Asset budgets (Stage 7 portion of GDD §9.2/§10.6):** Emitted local audio is
  at most 800 KB and emitted art + audio is at most 1.25 MB, enforced by the
  pure budget evaluator tests and `scripts/check-assets.mjs`
  (`npm run check:assets`). Existing rules/content/walkthrough behavior and
  save schema are unchanged.
- **Manual layout audit record:** The 360×640, 390×844, 412×915, 768×1024, and
  1280×800 builds were manually audited for no HUD overlap, no horizontal
  scroll, and 200% text reflow with no clipping; automated CSS/DOM guards live
  in `tests/game/responsive.test.ts` and `tests/ui/accessibility.test.ts`.
  Reduced-motion, audio-fallback, color-independent-cue, and focus/screen-reader
  audits were also exercised through the Stage 7 test suites.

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
- **AC3:** Undo, Rewind, Retry, `wizbreach.v1` persistence (`localStorage`
  round-trip of best stars, unlocks, five settings, and a valid active
  attempt), active-attempt lifecycle, Level Select Continue resume, and the
  cosmetic Gilded Ward palette work as specified; Rewinds/Undos never change
  earned stars; corrupt/version-mismatched saves fall back silently to defaults;
  saved data stays under 50 KB; no network requests or console errors.
- **AC4:** Portrait phone, tablet, and desktop layouts show no overlapping HUD
  or horizontal scroll; cold load ≤ 1.5 MB compressed and TTI ≤ 2.5 s on the
  mid-tier 4G profile; offline after first load.
- **AC5:** No P0/P1 defects; zero console errors; zero gameplay network calls.

## Out of scope for v1

Multiplayer, 3D/free camera, procedural campaign, upgrade drafting, daily-seed
mode, accounts/cloud saves, ads/IAP, localization beyond English, extra levels,
voice, cutscenes, level editor. See `../gdd.md` §11.5 for post-launch backlog.
Stage 8 PWA service-worker offline caching, final load/TTI verification,
Playwright E2E automation, and deployment verification are deferred beyond
Stage 7; Stage 7's audio/haptics/motion/accessibility polish and asset budgets
are implemented.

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
  Level Select hints, share-string formatter); session store in
  `src/state/session.ts` (L1 unlock progression, best stars, five settings,
  seen enemy/coach flags, injectable clock elapsed time; seeded from loaded
  progression without storage/network calls); extended pure
  `viewModel`/`controller` for Bolt/Gale/Swap/Ward, Swap and Ward targeting,
  Gale optional drag with trial ghost trajectory, preview drawer, enemy Labels
  flag; renderer Swap/Ward highlights, trajectory markers, and Labels-gated
  enemy ID tags; full 360×640 HUD and Level Select, Pause, Settings, Rules
  Ledger, tutorial (enemy cards, L1–L3 coach marks, quips),
  Victory/Defeat/Ward Secured result cards with Web Share/clipboard handling,
  and `src/ui/app.ts` view-state machine mounted from `src/main.ts`; tests
  under `tests/state/`, `tests/ui/`, `tests/render/`, and `tests/game/`.
- Done: Stage 6 persistence and forgiveness tools — `src/state/store.ts`
  attempt-history model (per-action Undo snapshots, start-of-turn snapshot,
  Rewind stack, 2 charges, rewinds-used, snapshot export/restore) wired through
  `controller`/HUD (enabled/disabled labels, disabled reasons) and Defeat card
  `Rewind (N)`; `src/state/persist.ts` as the sole `localStorage` boundary for
  `wizbreach.v1` (version-1 schema validation/defaulting, corrupt/version
  fallback, storage-exception handling, <50 KB guard, canonical attempt
  validation); active-attempt lifecycle in `app.ts` with Level Select Continue
  affordance (persisted after actions/undo/rewind/end-turn/settings, fresh on
  pause-retry, cleared on victory/defeat-retry/level-change, preserved on
  Pause → Level Select); Gilded Ward gold Core/UI-trim palette (renderer option
  + `.app-column.is-gilded` CSS at 15/15, cosmetic only, persisted); tests
  under `tests/state/` and `tests/game/`.
- Done: Stage 7 polish — pure GDD §6.3 motion timeline mapping in
  `src/render/motion.ts` and non-gating Canvas2D playback in `src/render/fx.ts`;
  local audio manifest/assets and single Web Audio manager in `src/audio/`
  (first-gesture unlock, pre-decode, menu/gameplay music, required SFX,
  independent gains/mutes, blur/hidden suspension, silent fallback); injectable
  Reduced Motion/battery-saver preferences and haptics in `src/a11y/`;
  tactile/visual cue upgrades (distinct silhouettes, terrain treatments,
  non-color intent shapes/kind text, numeric HP/Core/damage labels, shape+color
  targeting, Labels-gated/temporary enemy IDs); dialog focus traps/restore/
  Escape, Ledger roving tabs, live regions, accessible board summaries;
  responsive/reflow CSS and Reduced Motion crossfade CSS; 800 KB audio /
  1.25 MB art+audio budget evaluator and `scripts/check-assets.mjs`
  (`npm run check:assets`); tests T1–T9 under `tests/render/`, `tests/game/`,
  `tests/audio/`, `tests/a11y/`, and `tests/ui/`.
- Not started / deferred Stage 8: PWA manifest/service worker and offline
  caching, final cold-load/TTI performance verification, Playwright E2E
  automation, and deployment verification.
