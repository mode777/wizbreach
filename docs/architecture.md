# Architecture

WIZBREACH is designed as a static, offline-capable browser game whose core is a
pure deterministic rules engine. The authoritative design and module layout are
in [`gdd.md`](./gdd.md) §5 and §10; this file summarizes the architecture and
current repository state.

## Current repository state

The repository currently contains the design package and a dependency-free
Python 3 reference engine; the browser implementation is not yet scaffolded.

| Area | Files | Contract |
|---|---|---|
| Design source of truth | `docs/gdd.md` | Normative rules (§5), levels and ghost previews (§7), UX/art/tech scope (§6, §9–§11) |
| Reference rules engine | `tools/sim.py` | State model, movement, Bolt/Gale/Swap/Ward, push priority, sequential enemy phase, Spitter LOS |
| Level content and tests | `tools/levels_data.py`, `tools/levels.py`, `tools/verify.py` | Canonical L1–L5 data; action notation `M/B/G/X/W/E`; exact ghost preview; replays all five 3★ walkthroughs |
| Solver | `tools/solver.py` | Breadth-first turn solver used for small-squad verification (L1–L2) |
| Project docs | `docs/README.md`, `docs/project-context.md`, `docs/requirements/` | Overview, factory context, living requirements |
| Pages preview / deploy | `site/index.html`, `.github/workflows/pages.yml` | Static placeholder landing page now; workflow builds `dist/` once the browser app exists |
| Factory hooks | `scripts/factory/checks.sh`, `scripts/factory/post_merge.sh` | `checks.sh` runs `tools/verify.py`; `post_merge.sh` dispatches the Pages deployment after auto-merge |

**Verification command:** `python3 tools/verify.py` from the repository root.
**No backend, no network calls, no RNG** in the rules or play loop.

## Planned browser architecture (v1)

See `docs/gdd.md` §10 for full details and budgets.

```
src/
  rules/     pure TypeScript engine: geometry, spells, push, enemyPhase, preview, stars
  content/   L1–L5 JSON + schema/ID validation at build time
  state/     immutable snapshots, undoStack, rewind charges, localStorage persistence
  render/    fixed isometric PixiJS/Canvas2D board, sprites, VFX, reduced-motion variants
  ui/        HUD, squad chips, spell tray, overlays, rules ledger, coach marks
  audio/     Web Audio SFX/music manager, mute, unlock-on-first-gesture
  main.ts    bootstrap + input/render loops
  sw.ts      service-worker precache
```

- **Rules core (`src/rules/`)** is DOM-free and deterministic. The UI dispatches
  actions and receives new state + animation events. The planned Node unit suite
  and fuzz tests verify legality, collisions, enemy ordering, LOS, stars, and
  preview-equals-resolution.
- **Ghost preview** is a clone of the current state run through the same enemy
  phase resolver; the End Turn badge and intent overlay consume its output.
- **Undo** uses per-action snapshots for the current player turn. **Rewind**
  restores the start of the latest completed player turn (or the defeat turn
  from the Defeat screen), costs one of two charges per attempt, and never
  affects stars.
- **Static delivery / GitHub Pages:** the game is published to GitHub Pages as
  a PWA at **https://mode777.github.io/wizbreach/** (project site, base path
  `/wizbreach/`). `localStorage` stores best stars/unlocks/settings and an
  optional active-attempt snapshot. No accounts, analytics by default, or
  server runtime.
- **Deployment pipeline:** `.github/workflows/pages.yml` runs on pushes to
  `main` and `workflow_dispatch`. It sets up Node 24, runs
  `actions/configure-pages` (whose `base_path` is exported as
  `VITE_BASE_PATH`), and then:
  - if `package.json` exists, installs dependencies, runs `npm run build`, and
    deploys `dist/`; or
  - if no browser app exists yet, stages and deploys the static placeholder
    `site/index.html`.
  The future Vite config must use `VITE_BASE_PATH` (or relative `./`) as its
  `base` so assets resolve under `/wizbreach/`. Factory auto-merges use
  `GITHUB_TOKEN`, which does not trigger `push` workflows, so
  `scripts/factory/post_merge.sh` explicitly dispatches `pages.yml` after each
  merged implementation PR.

## Boundaries and extension contracts

- **Content:** L1–L5 are authored, fixed-kit levels. Level data must satisfy the
  schema and tile/ID disjointness rules in `docs/gdd.md` §10.3. Reference
  walkthroughs in `tools/levels_data.py` and `docs/gdd.md` §7 must remain in
  sync and pass CI.
- **Rules:** any mechanic change requires updating `docs/gdd.md` §5, the Python
  reference (`tools/sim.py`) and affected level notes, plus the planned browser
  engine tests. Spells ignore terrain/LOS; Spitter LOS is blocked only by
  permanent Walls, Wards, and wizards; the enemy phase order is fixed.
- **Scope:** v1 excludes accounts, backend, ads/IAP, multiplayer, 3D, free
  camera, procedural campaign, upgrades, daily-seed mode, and extra levels.
  Daily Ward, extra packs, cosmetics, localization, and challenge modifiers are
  post-launch backlog only (`docs/gdd.md` §11.5).
- **Factory files** (`.github/`, `.opencode/`, `scripts/factory/`) are managed
  by the human owner and must not be modified by factory implementation changes
  unless the issue explicitly requests it.
