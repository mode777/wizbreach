# Architecture

WIZBREACH is designed as a static, offline-capable browser game whose core is a
pure deterministic rules engine. The authoritative design and module layout are
in [`gdd.md`](./gdd.md) §5 and §10; this file summarizes the architecture and
current repository state.

## Current repository state

The repository contains the design package, a dependency-free Python 3
reference engine, and a scaffolded TypeScript + Vite browser shell. The shell
mounts static placeholder content only; the TypeScript rules engine, content,
gameplay UI, renderer, audio, and PWA service worker are still deferred to later
stages.

| Area | Files | Contract |
|---|---|---|
| Design source of truth | `docs/gdd.md` | Normative rules (§5), levels and ghost previews (§7), UX/art/tech scope (§6, §9–§11) |
| Reference rules engine | `tools/sim.py` | State model, movement, Bolt/Gale/Swap/Ward, push priority, sequential enemy phase, Spitter LOS |
| Level content and tests | `tools/levels_data.py`, `tools/levels.py`, `tools/verify.py` | Canonical L1–L5 data; action notation `M/B/G/X/W/E`; exact ghost preview; replays all five 3★ walkthroughs |
| Solver | `tools/solver.py` | Breadth-first turn solver used for small-squad verification (L1–L2) |
| Browser shell | `index.html`, `src/main.ts`, `src/shell.ts`, `src/styles.css` | Static placeholder mount into `#app`; no gameplay calls, network requests, or `localStorage` writes |
| Browser tooling and tests | `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `tests/` | Strict TypeScript + Vite build; ESLint + typescript-eslint; Vitest (jsdom for shell); base-path and build-output tests |
| Project docs | `docs/README.md`, `docs/project-context.md`, `docs/requirements/` | Overview, factory context, living requirements |
| Pages preview / deploy | `site/index.html`, `.github/workflows/pages.yml` | Workflow builds and deploys `dist/` now that `package.json` exists; `site/index.html` remains only as the legacy fallback |
| Factory hooks | `scripts/factory/checks.sh`, `scripts/factory/e2e.sh`, `scripts/factory/post_merge.sh` | `checks.sh` auto-detects npm `test`/`lint` and runs `tools/verify.py`; `e2e.sh` skips because no `e2e` script exists yet; `post_merge.sh` dispatches Pages after auto-merge |

**Verification commands:** `npm test`, `npm run lint`, `npm run typecheck`,
`npm run build`, `VITE_BASE_PATH=/wizbreach/ npm run build`, and
`python3 tools/verify.py` from the repository root.
**No backend, no network calls, no RNG** in the rules or play loop.

## Browser architecture (v1)

See `docs/gdd.md` §10 for full details and budgets. The planned module layout
is below; of these paths, only `src/main.ts` and `src/shell.ts` exist today.

```
src/
  rules/     pure TypeScript engine: geometry, spells, push, enemyPhase, preview, stars
  content/   L1–L5 JSON + schema/ID validation at build time
  state/     immutable snapshots, undoStack, rewind charges, localStorage persistence
  render/    fixed isometric PixiJS/Canvas2D board, sprites, VFX, reduced-motion variants
  ui/        HUD, squad chips, spell tray, overlays, rules ledger, coach marks
  audio/     Web Audio SFX/music manager, mute, unlock-on-first-gesture
  main.ts    bootstrap + input/render loops (currently mounts the static shell)
  shell.ts   static placeholder shell rendered into #app
  sw.ts      service-worker precache (future PWA stage)
```

### Renderer decision

**PixiJS is the primary renderer, with Canvas2D as the fallback.** PixiJS
provides batched WebGL sprites, particles, and simple shader/FX support while
keeping one compact sprite atlas for a 5×5 board and roughly ten units. The
tradeoff is extra bundle weight and a WebGL context dependency, so the renderer
must detect WebGL failure and fall back to a plain Canvas2D path that keeps the
board readable and fully playable. For this scale Canvas2D alone would be
viable; PixiJS is chosen for VFX polish and the fallback limits the risk.
Renderer code is deferred to a later stage and `src/render/` is not implemented
yet.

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

- **`src/rules/`** is a leaf module: pure TypeScript, DOM-free, and
  deterministic (no `Math.random()`). It owns state types, geometry, spells,
  push resolution, enemy phase, preview, and star evaluation. It must not import
  `content/`, `state/`, `render/`, `ui/`, or `audio/`.
- **`src/content/`** holds validated level data and schema validation. It may
  depend on `rules/` types/validators, but never on `state/`, `render/`, `ui/`,
  or `audio/`.
- **`src/state/`** owns immutable snapshots, the undo stack, rewind charges, and
  persistence. It may depend on `rules/` and `content/`; `persist.ts` is the
  only state module allowed to touch `localStorage`.
- **`src/render/`**, **`src/ui/`**, and **`src/audio/`** may depend on `state/`
  and `rules/`. `render/` reads state and never mutates it; `ui/` dispatches
  actions and never re-implements rules; `audio/` is a service invoked by `ui/`
  or `main.ts` and has no DOM/rules ownership.
- **`src/main.ts`** is the composition root: it bootstraps dependencies and
  starts input/render loops. **`src/sw.ts`** will be built separately and must
  not import DOM app modules.
- The scaffolded **`src/shell.ts`** has no runtime dependency on gameplay,
  network, or storage APIs.

### Tooling and deployment

- **Tooling:** strict TypeScript (`strict`, unused/implicit checks, `noEmit`,
  `moduleResolution: "bundler"`, ES2022 + DOM targets), Vite, ESLint flat
  config with typescript-eslint for `src/`, `tests/`, and config files, and
  Vitest with jsdom for the shell test. `package-lock.json` is committed.
  npm scripts are `dev`, `preview`, `test`, `lint`, `typecheck`, and `build`
  (`tsc --noEmit && vite build`). There is intentionally no `e2e` script yet, so
  `scripts/factory/e2e.sh` skips cleanly.
- **Static delivery / GitHub Pages:** the game is published to GitHub Pages as
  a PWA at **https://mode777.github.io/wizbreach/** (project site, base path
  `/wizbreach/`). `localStorage` will store best stars/unlocks/settings and an
  optional active-attempt snapshot. No accounts, analytics by default, or
  server runtime.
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

### Planned gameplay contracts (v1)

- **Rules core (`src/rules/`)** is DOM-free and deterministic. The UI dispatches
  actions and receives new state + animation events. The Node unit suite and
  fuzz tests will verify legality, collisions, enemy ordering, LOS, stars, and
  preview-equals-resolution.
- **Ghost preview** is a clone of the current state run through the same enemy
  phase resolver; the End Turn badge and intent overlay consume its output.
- **Undo** uses per-action snapshots for the current player turn. **Rewind**
  restores the start of the latest completed player turn (or the defeat turn
  from the Defeat screen), costs one of two charges per attempt, and never
  affects stars.

## Boundaries and extension contracts

- **Content:** L1–L5 are authored, fixed-kit levels. Level data must satisfy the
  schema and tile/ID disjointness rules in `docs/gdd.md` §10.3. Reference
  walkthroughs in `tools/levels_data.py` and `docs/gdd.md` §7 must remain in
  sync and pass CI.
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
