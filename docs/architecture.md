# Architecture

WIZBREACH is designed as a static, offline-capable browser game whose core is a
pure deterministic rules engine. The authoritative design and module layout are
in [`gdd.md`](./gdd.md) §5 and §10; this file summarizes the architecture and
current repository state.

## Current repository state

The repository contains the design package, a dependency-free Python 3
reference engine, the pure TypeScript rules engine under `src/rules/`, canonical
L1–L5 level content with validation and oracle-parity tests under
`src/content/`/`tests/content/`, and a TypeScript + Vite browser app with the
Stage 5–6 UX layer implemented: Level Select entry with saved-attempt Continue,
L1–L5 playable through the UI, plain Canvas2D isometric board, tap/optional-drag
controller, working Undo/Rewind/Retry, `wizbreach.v1` `localStorage`
persistence of best stars/unlocks/settings and an optional active attempt,
cosmetic Gilded Ward palette at 15/15, and full overlays/result cards.
`src/shell.ts` remains as a legacy static shell. Stage 7 audio/VFX/haptics/
reduced-motion runtime effects and accessibility polish, and the Stage 8 PWA
service worker plus Playwright E2E checks remain deferred to later stages.

| Area | Files | Contract |
|---|---|---|
| Design source of truth | `docs/gdd.md` | Normative rules (§5), levels and ghost previews (§7), UX/art/tech scope (§6, §9–§11) |
| Reference rules engine | `tools/sim.py` | State model, movement, Bolt/Gale/Swap/Ward, push priority, sequential enemy phase, Spitter LOS |
| Level content and tests | `tools/levels_data.py`, `tools/levels.py`, `tools/verify.py` | Canonical L1–L5 data; action notation `M/B/G/X/W/E`; exact ghost preview; replays all five 3★ walkthroughs |
| Solver | `tools/solver.py` | Breadth-first turn solver used for small-squad verification (L1–L2) |
| Browser rules engine | `src/rules/*.ts`, `tests/rules/` | Pure, immutable, DOM-free TypeScript rules core (R1 mechanics, R2 preview, R5 stars); shared enemy-phase resolver; ordered events/intents; unit, fuzz, and purity tests |
| Level content and validation | `src/content/levels/L1.json`–`L5.json`, `src/content/*.ts`, `vite.config.ts`, `tests/content/` | Canonical GDD §10.3 JSON validated on load and at Vite build start; `M/B/G/X/W/E` action parser; level-to-state builder; TypeScript replay, golden preview, build-validation, and Python oracle-parity tests |
| Browser app and Stage 5–6 UX layer | `index.html`, `src/main.ts`, `src/styles.css`, `src/content/reference.ts`, `src/state/*`, `src/render/*`, `src/ui/*`, `src/shell.ts` | Launches into Level Select (`SCR-LS`) with saved-star/unlock display and a Continue affordance for a valid active attempt, plays L1–L5 to 3★ through tap/optional-drag DOM/canvas UI, renders Pause/Settings/Rules Ledger/enemy cards/coach marks/quips/Victory/Defeat/Ward Secured, supports Undo/Rewind/Retry, applies the cosmetic Gilded palette at 15/15, and persists best stars/unlocks/settings/active attempt to `wizbreach.v1` (`< 50 KB`, silent fallback on corrupt/version mismatch) with no network calls; `shell.ts` remains a legacy static shell |
| Browser tooling and tests | `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `tests/` | Strict TypeScript + Vite build with content validation hook; ESLint + typescript-eslint; Vitest (jsdom for shell/game/HUD/overlay/result/tutorial/view-state, node for rules/content/iso/view-model/controller); base-path, build-output, rules, content, render, UI, session, campaign, and view-state tests |
| Project docs | `docs/README.md`, `docs/project-context.md`, `docs/requirements/` | Overview, factory context, living requirements |
| Pages preview / deploy | `site/index.html`, `.github/workflows/pages.yml` | Workflow builds and deploys `dist/` now that `package.json` exists; `site/index.html` remains only as the legacy fallback |
| Factory hooks | `scripts/factory/checks.sh`, `scripts/factory/e2e.sh`, `scripts/factory/post_merge.sh` | `checks.sh` auto-detects npm `test`/`lint` and runs `tools/verify.py`; `e2e.sh` skips because no `e2e` script exists yet; `post_merge.sh` dispatches Pages after auto-merge |

**Verification commands:** `npm test`, `npm run lint`, `npm run typecheck`,
`npm run build`, `VITE_BASE_PATH=/wizbreach/ npm run build`, and
`python3 tools/verify.py` from the repository root.
**No backend, no network calls, no RNG** in the rules or play loop. The only
storage boundary is `src/state/persist.ts` (`wizbreach.v1` `localStorage`).

## Browser architecture (v1)

See `docs/gdd.md` §10 and `docs/ux-concept.md` for full details and budgets.
Implemented today: `src/rules/`, `src/content/` (including pure `reference.ts`),
`src/state/store.ts` with Undo/Rewind attempt history, `src/state/session.ts`
seeded from loaded progression, `src/state/persist.ts` as the single
`wizbreach.v1` `localStorage` boundary, the pure isometric/view-model modules
under `src/render/`, the Canvas2D board/unit renderers with gilded Core palette
option, and the `src/ui/` controller, full HUD, Level Select with Continue,
Pause/Settings overlays, Rules Ledger, tutorial (enemy cards/coach marks/quips),
result cards, and the `app.ts` view-state machine mounted by `src/main.ts`.
`src/shell.ts` is retained as a legacy static shell. Stage 7 audio/VFX/haptics/
reduced-motion runtime effects and accessibility polish, and Stage 8 `sw.ts` /
E2E remain deferred.

```
src/
  rules/     pure TypeScript engine: types, geometry, push, spells, enemyPhase, engine, preview, stars
  content/   L1–L5 JSON + schema/ID validation, walkthrough parser, level builder, pure reference copy/share
  state/     store.ts immutable game store with Undo/Rewind attempt history; session.ts in-memory progression/settings seeded from save;
             persist.ts single localStorage boundary (wizbreach.v1)
  render/    iso.ts + viewModel.ts (pure), board.ts + units.ts (plain Canvas2D), theme.ts (board + gilded Core palettes); VFX/PixiJS deferred
  ui/        controller.ts input state machine, hud.ts HUD/preview drawer + Undo/Rewind, levelSelect.ts with Continue,
             overlays.ts, ledger.ts, tutorial.ts, resultCards.ts, dom.ts, app.ts composition/persistence lifecycle; audio deferred
  main.ts    composition root mounting the Stage 5–6 app into #app
  shell.ts   legacy static placeholder shell rendered into #app
  sw.ts      service-worker precache (future PWA stage)
```

### Implemented rules engine (`src/rules/`)

- **Modules:** `types.ts` (immutable state, actions, events, enemy intents,
  results, star results), `geometry.ts` (coordinates, bounds, Manhattan
  distance, directions, unit lookups, BFS Move reachability), `push.ts` (§5.7
  push priority), `spells.ts` (Bolt, Gale, Swap, Ward legality and effects),
  `enemyPhase.ts` (ordering, greedy movement, Spitter LOS, sequential
  resolution, next-player-turn transition), `engine.ts` (public action/turn-flow
  reducer), `preview.ts` (exact ghost preview), and `stars.ts` (independent
  star checks).
- **Pure contract:** every function is deterministic, DOM-free, storage-free,
  RNG-free, and never mutates its inputs; actions return a discriminated
  `{ ok: true, state, events }` or `{ ok: false, state, code, error }` result
  with no partial state changes on rejection. Production rules modules import
  only other modules inside `src/rules/`; `tests/rules/purity.test.ts` enforces
  this at the source level.
- **Shared resolver and trace:** End Turn and `preview(state)` both call the
  same `resolveEnemyPhase` implementation, so the ordered `MOVE` / `SMASH` /
  `SPIT` / `BLOCKED` / `STUCK` intent descriptors, actual `totalCoreDamage`,
  events, and final state match resolution exactly. Player actions and enemy
  actions emit ordered typed events for animation and tests.
- **Tests:** `tests/rules/` covers geometry/movement, push branches, every
  spell, enemy ordering/greedy/LOS, turn flow and terminal stops, star
  combinations, a fixed-seed legal-state preview-equals-resolution fuzz
  corpus, and source purity. Stage 4 minimal rendering and UI consume these
  rules through `src/render/` and `src/ui/`.

### Implemented browser gameplay and Stage 5–6 UX layer (`src/content/reference.ts`, `src/state/`, `src/render/`, `src/ui/`, `src/main.ts`)

- **Shared pure reference copy (`src/content/reference.ts`):** GDD-derived
  spell cards/tooltips for Bolt/Gale/Swap/Ward, enemy cards for Mite/Spitter/
  Brute, five Rules Ledger tabs/rule text, exact GDD §6.4 L1–L3 coach marks
  (with no L4–L5 forced marks), Level Select mechanic hints, enemy-card copy,
  and the exact GDD §8 share-string formatter. Pure data + formatting only; it
  imports only rules types and never state/render/ui.
- **Session (`src/state/session.ts`):** fresh defaults unlock only L1, but
  `createSession({ progress })` seeds the clamped unlocked count (1–5), best
  records, and five settings from loaded save progression; `recordWin` unlocks
  the next level on any win while keeping max stars/best turns/Core;
  `totalStars` and `gildedWardUnlocked` (true only at 15/15); five settings
  (`music`, `sfx`, `haptics`, `reducedMotion`, `labels`); per-session
  seen-enemy and seen-coach flags; injectable clock and `HH:MM:SS` elapsed-time
  formatter; subscribe/notify; `getProgression()` exposes serializable
  `{ unlocked, best, settings }`. No storage or network imports; `persist.ts` is
  the single storage boundary.
- **Persistence (`src/state/persist.ts`):** only module touching
  `localStorage`, keyed `wizbreach.v1` with version `1` and schema
  `{ version, unlocked, best, settings, activeAttempt }` (GDD §10.4).
  Validation/defaulting clamps unlocked to 1–5, validates best records and
  settings fields, and validates an active attempt against canonical L1–L5
  levels (state shape, squad/walls/rifts/Core/initial enemy metadata, Undo/
  Rewind stacks, 0–2 charges/rewinds-used). Malformed JSON, version mismatch,
  missing/invalid fields, invalid attempts, storage exceptions, and writes that
  would reach the `< 50 KB` guard fall back silently to defaults (oversized
  attempts are dropped before fallback) with no console output.
- **Game store and controller (`src/state/store.ts`, `src/ui/controller.ts`):**
  initializes any canonical level via `levelToGameState(requireLevel(id))` (or a
  validated attempt snapshot), dispatches through pure `applyAction`, exposes
  state/preview/events, and locks permanently on terminal `won`/`lost`. The
  store owns attempt history: each successful Move/Cast pushes an Undo snapshot
  during the Player Phase (rejected actions never push); `undo()` restores exact
  board/budgets/HP/Ward/preview and is unlimited within the turn; End Turn
  clears Undo and pushes the start-of-turn snapshot onto the Rewind stack;
  `rewind()` (2 charges, `rewindsUsed` counter) restores `S_{T-1}` in Player
  Phase `T ≥ 2` or `S_T` from Defeat, clears Undo history, preserves earlier
  snapshots for repeated Rewinds, is disabled on Turn 1/no charges/enemy phase,
  and is refused on victory. Undo/Rewind never mutate stars. `exportAttempt()`
  and `restoreAttempt()` round-trip state/stacks/charges/rewinds-used and
  invalidate cached preview. Controller generalizes spell selection to
  Bolt/Gale/Swap/Ward, adds Swap/Ward targeting with legal commit, cancel, and
  illegal-tap refusal, adds Gale optional-drag state (start/update/end/cancel
  with direction inference and center cancel), delegates enabled Undo/Rewind to
  the store while clearing targeting/drag, and locks input at terminal state.
- **Pure view model and renderer (`src/render/viewModel.ts`, `board.ts`,
  `units.ts`, `theme.ts`):** pure selectors consume shared spell/enemy copy
  and cover all four spells, Swap legal unit targets, Ward legal Floor tiles,
  Gale trial trajectory derived from read-only `applyAction` (path, stopping
  point, collision/damage, Rift markers), preview drawer/intent labels, End
  Turn labels/lethal state, Undo/Rewind availability/disabled-reason/charge/
  rewinds-used labels, Labels flag/enemy ID data, and result/share stats using
  the attempt's rewinds-used count. Canvas2D drawing adds Swap/Ward highlight
  styles, trajectory markers, enemy ID tags gated by Labels (view flag and
  renderer override), and a `gilded` render option that swaps the Core prism/
  glow to `GILDED_CORE_COLORS` (cosmetic only). Legacy L1 rendering and iso
  geometry remain unchanged.
- **HUD and Level Select (`src/ui/hud.ts`, `src/ui/levelSelect.ts`):** full
  360×640 HUD with Help `?`/Pause, collapsible ordered preview drawer handle,
  current-squad strip, spell tray with shared one-line tooltips/disabled
  reasons, `Undo`/`Rewind N` bottom-bar controls rendered enabled/disabled from
  the view model with accurate accessible labels and disabled reasons, primary
  End Turn, 48×48 Gale arrows, tutorial/quip anchors, accessible names, and
  ≥44 px targets. Level Select renders five nodes (name, Par, 0–3 star slots,
  hint, lock state/reason `Clear L{n−1} to unlock`), header total stars `N / 15`,
  Gilded Ward status (`requires 15 / 15 stars` or unlocked), Help, Settings,
  and a Continue affordance only for a valid active attempt (level/turn
  accessible label, `data-level`/`data-turn`, handler).
- **App view-state machine and overlays (`src/ui/app.ts`, `overlays.ts`,
  `ledger.ts`, `tutorial.ts`, `resultCards.ts`, `dom.ts`, `src/main.ts`):**
  loads `wizbreach.v1` before creating the session/Level Select, seeds
  progression/settings and any valid active attempt, toggles the
  `.app-column.is-gilded` CSS class and renderer `gilded` option from
  `session.gildedWardUnlocked` (gold-trim CSS overrides in `styles.css`, no
  gameplay-state effect and no separate setting), creates a fresh store/
  controller per level start/retry/replay/next or restores one from the saved
  attempt on Continue, and records wins to the session. Active-attempt
  lifecycle: persisted after state-changing actions/undo/rewind/end-turn and
  settings changes; pause-retry writes a fresh initial attempt; cleared on
  victory, defeat-retry, and level change/replacement; preserved on Pause →
  Level Select; defeat-card Rewind restores the store and returns to gameplay
  with `resultShown` reset. Routes Pause (Player Phase only), Settings (five
  switches; Haptics disabled with hint under Reduced Motion), Rules Ledger
  (five semantic tabs, labeled case-insensitive search, spell/enemy cards with
  shared tooltips), tutorial (one-time enemy cards per type, L1–L3 one-line
  coach marks, ordered 2.5 s/first-tap quips with timer cleanup), Victory
  (L1–L4 Replay/Next/Level Select; L5 Continue; share stats include rewinds
  used), Defeat (`Rewind (N)` only while charges remain, Retry, Level Select),
  and Ward Secured (total stars, session elapsed time, Gilded Ward status,
  Level Select). Overlays preserve game state and return to their opener; Share
  uses Web Share API then clipboard and is disabled when neither exists.
  `src/main.ts` mounts this app; `src/shell.ts` remains legacy.
- **Behavioral contract:** no network requests, no console errors during play;
  the only storage activity is expected `wizbreach.v1` `localStorage` reads/
  writes through `persist.ts` (no unrelated keys, saved value `< 50 KB`).
  Corrupt/version-mismatched saves and invalid attempts fall back silently to
  defaults. Audio/VFX/haptics/reduced-motion runtime effects (Stage 7) and PWA/
  E2E (Stage 8) remain deferred.
- **Tests:** `tests/render/iso.test.ts` (picking/DPR),
  `tests/ui/viewModel.test.ts` (selectors/all spells/trajectory/labels/share/
  Undo-Rewind labels), `tests/ui/controller.test.ts` (selection/targeting/Gale
  drag/Undo-Rewind delegation/terminal locks), `tests/ui/hud.test.ts` (full HUD/
  preview drawer/controls/accessibility/Undo-Rewind states),
  `tests/ui/preview-parity.test.ts` (preview/End Turn parity),
  `tests/state/session.test.ts` (T1 session progression/settings/flags/clock/
  loaded progression/no storage), `tests/state/store.test.ts` (T1–T2 Undo
  snapshots/rewind charges/defeat/export-restore/preview equality),
  `tests/state/persist.test.ts` (T3–T4 `wizbreach.v1` round-trip/corrupt/
  version/invalid fields/invalid attempt/storage exceptions/50 KB guard),
  `tests/ui/levelSelect.test.ts` (T2 + Continue affordance),
  `tests/render/board.test.ts` (T6 highlights/trajectory/labels/gilded Core),
  `tests/ui/overlays.test.ts` (T7 Pause/Settings/Ledger integration),
  `tests/ui/tutorial.test.ts` (T8), `tests/ui/resultCards.test.ts` (T9 +
  Defeat Rewind(N)), `tests/game/l1-playthrough.test.ts` (T10 Level Select → L1
  3★ tap-only), `tests/game/campaign.test.ts` (T11 tap-only L1–L5 campaign to
  Ward Secured at 15/15), `tests/game/persistence.test.ts` (T3–T5 app reload/
  active-attempt lifecycle/Continue/defeat rewind/Gilded palette), and
  `tests/game/view-state.test.ts` (T12 360×640 view-state/target/CSS contract),
  plus base-path/build-output and content/rules suites.

### Implemented level content (`src/content/`)

- **JSON levels:** `src/content/levels/L1.json`–`L5.json` mirror
  `tools/levels_data.py` and `docs/gdd.md` §7 exactly (IDs, names, Par, Core
  tile/HP, squads, wizard/enemy starts, terrain, enemies, and reference
  walkthroughs), using the §10.3 schema with optional `quips.start` lines from
  §7. Level tuning and verified walkthroughs are unchanged.
- **Schema/types:** `types.ts` defines `LevelData`/`LevelQuips` and
  `ContentResult`/`ContentIssue` validation result types.
- **Validation:** `validate.ts` implements the GDD §10.3 rules: tile parsing and
  bounds, mutual disjointness and uniqueness of walls/rifts/Core/wizards/enemies,
  exact squad-to-wizard matching, enemy kind/base HP (Mite 1, Spitter 2, Brute
  4), unique enemy IDs, unique level IDs across the set, positive integer
  Par/Core HP, walkthrough grammar validation, and optional `quips` shape checks.
- **Action parser:** `walkthrough.ts` maps `M/B/G/X/W/E` reference lines to typed
  `src/rules` `Action` values, rejecting wrong opcodes, argument counts, tile
  coordinates, and directions with descriptive errors.
- **Loader and state builder:** `levels.ts` imports the five JSON files,
  validates the canonical set on load (failing closed with all issues), exports
  ordered `LEVELS` plus `getLevel`/`requireLevel`, and provides
  `levelToGameState(level)` to build the initial turn-1 `GameState` (wizards,
  enemies, walls, rifts, Core, full Core HP, empty Ward, squad, no terminal
  flags).
- **Build-time validation:** `vite.config.ts` registers `contentValidationPlugin`,
  whose `buildStart` hook calls the shared `assertCanonicalLevels` entry point,
  so invalid level data fails `npm run build`. The minimal L1 slice loads
  `requireLevel('L1')` through `src/state/store.ts`; `src/shell.ts` remains
  legacy.
- **Tests:** `tests/content/validate.test.ts` (T1), `walkthrough.test.ts` (T2),
  `replay.test.ts` (T4–T5 golden previews and 3★ replay), and
  `build-validation.test.ts` (T7) cover validation/parsing/replay/build wiring;
  `oracle-parity.test.ts` (T3/T6) invokes the unmodified Python `tools/` via a
  test-side bridge (`oracle_trace.py`) to compare canonical metadata, preview
  sequences, total Core damage, and post-action state along every reference
  walkthrough.

### Renderer decision

**Stage 4–6 use plain Canvas2D with zero new runtime dependencies.** A 5×5
board with roughly ten units, HP pips, highlights, trajectory markers, and
intent badges is tiny enough to draw directly with Canvas2D, keeping the bundle
lean and avoiding a WebGL context dependency. DPR is capped at 2 and the board
renders only on state or selection changes (no idle animation loop). The board
geometry lives in a pure `src/render/iso.ts` module (projection, padded ≥44 px
picking, DPR/CSS conversion) and state selectors live in a pure
`src/render/viewModel.ts` module, so the renderer stays a thin read-only
consumer of rules-derived state. Stage 5 adds Swap/Ward highlight styles, Gale
trajectory markers, and Labels-gated enemy ID tags within the same Canvas2D
path; Stage 6 adds a `gilded` render option that swaps the Core to
`GILDED_CORE_COLORS` (paired with the `.app-column.is-gilded` CSS gold-trim
overrides) without mutating state. React/overlays remain DOM elements.

**PixiJS and VFX are deferred to a later polish stage.** PixiJS batched sprites,
particles, shader FX, and screen-nudge variants can replace or augment the
Canvas2D draw path once the gameplay slice is complete; the pure iso/view-model
contracts are renderer-agnostic. No PixiJS dependency is added now.

### PWA decision

The PWA uses a **hand-written service worker** (`src/sw.ts` in a later stage)
rather than a Workbox build plugin. The build will generate the precache
manifest listing hashed shell assets, and caches will be versioned per build so
old entries are cleaned up on activation. Registration occurs **after the app
shell loads** and does not block initial render; the app remains usable while
registration happens. Service-worker implementation is deferred to the PWA
stage.

### Base path strategy

Vite `base` is resolved by `resolveBasePath` in `vite.config.ts`:

- `VITE_BASE_PATH=/wizbreach/` (with surrounding whitespace trimmed) is
  preserved and normalized to end with a trailing slash, so it becomes
  `/wizbreach/`; `/wizbreach` normalizes to `/wizbreach/`.
- Undefined, empty, or whitespace-only values fall back to the relative base
  `./`.
- `./` itself is preserved for local previews and relative hosting.

The build emits `/wizbreach/assets/...` URLs for the project-site base and
`./assets/...` URLs for the relative base. Source and build output must not
hard-code root-absolute `/assets/` URLs; the dev entry `/src/main.ts` in
`index.html` is rewritten by Vite according to `base`. The favicon is an inline
data URI to avoid a stray `/favicon.ico` request. `tests/base-path.test.ts` and
`tests/build-output.test.ts` cover both modes.

### Module boundaries and dependency direction

- **`src/rules/`** is a leaf module: pure TypeScript, DOM-free, immutable, and
  deterministic (no `Math.random()`). It owns state types, geometry, spells,
  push resolution, enemy phase, the `engine.ts` public action/turn-flow entry
  point, preview, and star evaluation. It must not import `content/`, `state/`,
  `render/`, `ui/`, or `audio/`, nor anything outside `src/rules/`.
- **`src/content/`** holds validated level data, the shared schema/ID validator,
  the reference walkthrough parser, and the level-to-state builder (plus the
  test-side Python oracle bridge under `tests/content/`). It may depend on
  `rules/` types/validators and pure geometry, but never on `state/`, `render/`,
  `ui/`, or `audio/`. Pure `content/reference.ts` owns GDD-derived copy
  (spell/enemy cards, ledger tabs, coach marks, Level Select hints, share-string
  formatter) and imports only `rules/types`; `render/` and `ui/` may consume it.
- **`src/state/`** owns the immutable game snapshot store (`store.ts`, locking
  on terminal state and holding Undo/Rewind attempt history/stacks/charges),
  the session store (`session.ts`: unlocks seeded from loaded progression, best
  stars, settings, seen flags, elapsed clock, serializable `getProgression()`),
  and `persist.ts`, the **only** module allowed to touch `localStorage`
  (`wizbreach.v1` schema validation/defaulting/attempt validation/size guard).
  `session.ts` and `store.ts` remain storage-free; `app.ts` coordinates them
  with `persist.ts`. `src/state/` may depend on `rules/`, `content/levels`, and
  pure `content/reference`.
- **`src/render/`**, **`src/ui/`**, and **`src/audio/`** may depend on `state/`,
  `rules/`, and pure `content/reference.ts` (and `ui/app.ts`/`ui/levelSelect.ts`
  on `content/levels` for canonical metadata). `render/` reads state and never mutates it
  (`iso.ts` and `viewModel.ts` are pure; `board.ts`/`units.ts` draw Canvas2D);
  `ui/` dispatches actions and never re-implements rules, and `ui/app.ts` is the
  only UI module that calls `persist.ts`; `audio/` (deferred) is a service
  invoked by `ui/` or `main.ts` and has no DOM/rules ownership. Neither
  `render/` nor `ui/` directly imports `localStorage`/storage/network APIs.
- **`src/ui/app.ts`** is the view-state machine/composition root: load the
  save before creating session/Level Select, seed progression/settings and any
  valid active attempt, create a fresh store/controller per level start/
  retry/replay/next or restore one from the saved attempt on Continue, persist
  store/session changes, toggle the gilded root class/render option, route
  Pause/Settings/Ledger/result overlays without mutating active board state,
  and clean up listeners/timers on destroy. Board input captures the
  active pointer (with window capture listeners as fallback) for the optional
  Gale drag and cancels on pointer cancel/lost capture, while `touch-action:
  none` keeps touch drags from triggering browser panning. **`src/main.ts`** merely
  imports styles and mounts the app into `#app`. **`src/sw.ts`** will be built
  separately and must not import DOM app modules.
- The legacy **`src/shell.ts`** has no runtime dependency on gameplay, network,
  or storage APIs and is no longer mounted by `main.ts`.

### Tooling and deployment

- **Tooling:** strict TypeScript (`strict`, unused/implicit checks, `noEmit`,
  `moduleResolution: "bundler"`, ES2022 + DOM targets), Vite, ESLint flat
  config with typescript-eslint for `src/`, `tests/`, and config files, and
  Vitest with jsdom for the shell/HUD/playthrough tests and node for
  rules/content/iso/view-model/controller tests. `package-lock.json` is
  committed.
  `vite.config.ts` includes the build-start level-validation plugin so invalid
  canonical content fails `npm run build`. npm scripts are `dev`, `preview`,
  `test`, `lint`, `typecheck`, and `build` (`tsc --noEmit && vite build`). There
  is intentionally no `e2e` script yet, so `scripts/factory/e2e.sh` skips
  cleanly.
- **Static delivery / GitHub Pages:** the game is published to GitHub Pages as
  a PWA at **https://mode777.github.io/wizbreach/** (project site, base path
  `/wizbreach/`). `persist.ts` stores best stars/unlocks/settings and the
  optional active-attempt snapshot in `wizbreach.v1` `localStorage` (`< 50 KB`).
  No accounts, analytics by default, or server runtime.
- **Deployment pipeline:** `.github/workflows/pages.yml` runs on pushes to
  `main` and `workflow_dispatch`. It sets up Node 24, runs
  `actions/configure-pages` (whose `base_path` is exported as
  `VITE_BASE_PATH`), and then, because `package.json` exists, installs
  dependencies from `package-lock.json`, runs `npm run build`, and deploys
  `dist/`. The `site/index.html` placeholder staging branch remains only as a
  legacy fallback if `package.json` is removed. Factory auto-merges use
  `GITHUB_TOKEN`, which does not trigger `push` workflows, so
  `scripts/factory/post_merge.sh` explicitly dispatches `pages.yml` after each
  merged implementation PR.

### Implemented gameplay contracts (v1)

- **Rules core (`src/rules/`)** is DOM-free, immutable, and deterministic. The
  UI dispatches actions through `engine.ts` and receives new state plus ordered
  events for animation. Unit tests, the fixed-seed preview-equals-resolution
  fuzz corpus, and the source purity scan under `tests/rules/` verify legality,
  collisions, enemy ordering, LOS, stars, and preview exactness.
- **Ghost preview** runs the same enemy-phase resolver used by End Turn on the
  current state without mutating it; the End Turn badge and intent overlay
  consume its ordered descriptors, `totalCoreDamage`, and final state.
- **Undo/Rewind (Stage 6, implemented):** Undo uses per-action snapshots for
  the current player turn, is unlimited within the turn, clears on End Turn,
  and is unavailable at turn start/terminal/enemy-phase states. Rewind restores
  the start of the latest completed player turn (or `S_T` from the Defeat
  screen), costs one of two charges per attempt, clears Undo history while
  preserving earlier snapshots for repeated Rewinds, is disabled on Turn 1/no
  charges/enemy phase, refused on victory, and never affects stars. Retry resets
  the attempt to a fresh initial state with 2 charges and empty Undo history.
- **Persistence and Gilded Ward (Stage 6, implemented):** `persist.ts` is the
  single `localStorage` boundary (`wizbreach.v1`: best stars, unlocks, five
  settings, optional active attempt) with validation/defaulting, silent corrupt/
  version-mismatch fallback, storage-exception handling, canonical-level attempt
  validation, and a `< 50 KB` guard. Active attempt persists after state-changing
  actions/undo/rewind/end-turn/settings, is written fresh on pause-retry, clears
  on victory/defeat-retry/level change, and is preserved on Pause → Level
  Select; Level Select Continue resumes exact state/stacks/charges/rewinds-used.
  At 15/15 the cosmetic Gilded Ward palette applies through the
  `.app-column.is-gilded` CSS trim and the renderer gilded Core option with no
  rules or gameplay-state effect and no separate toggle. Audio/VFX, haptics,
  and reduced-motion runtime effects (currently a setting plus CSS hook) remain
  deferred to Stage 7; PWA/E2E remain deferred to Stage 8.

## Boundaries and extension contracts

- **Content:** L1–L5 are authored, fixed-kit levels stored as canonical JSON in
  `src/content/levels/`, validated against the schema and tile/ID disjointness
  rules in `docs/gdd.md` §10.3 on load and at Vite build start. Reference
  walkthroughs in `tools/levels_data.py`, `docs/gdd.md` §7, and the JSON levels
  must remain in sync, replay to 3★ in both the Python and TypeScript engines,
  and keep oracle parity green in CI.
- **Rules:** any mechanic change requires updating `docs/gdd.md` §5, the Python
  reference (`tools/sim.py`) and affected level notes, plus the browser engine
  tests once implemented. Spells ignore terrain/LOS; Spitter LOS is blocked only
  by permanent Walls, Wards, and wizards; the enemy phase order is fixed.
- **Scope:** v1 excludes accounts, backend, ads/IAP, multiplayer, 3D, free
  camera, procedural campaign, upgrades, daily-seed mode, and extra levels.
  Daily Ward, extra packs, cosmetics, localization, and challenge modifiers are
  post-launch backlog only (`docs/gdd.md` §11.5).
- **Factory files** (`.github/`, `.opencode/`, `scripts/factory/`) are managed
  by the human owner and must not be modified by factory implementation changes
  unless the issue explicitly requests it.
