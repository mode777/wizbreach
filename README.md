# WIZBREACH

A super-reduced isometric mobile-browser tactics puzzle that mixes *Tactical
Breach Wizards*' knockback comedy with *Into the Breach*'s deterministic
defense. Three astral-projected wizards defend a Ward Core on a 5×5 board using
Bolt, Gale, Swap, and Ward. Enemy actions are fully telegraphed, outcomes are
deterministic, and each level is a 2–3 turn puzzle.

## Project documentation

- **[docs/gdd.md](docs/gdd.md)** — complete Game Design Document: normative
  rules, UI/controls, art/audio direction, technical design, and all five
  levels with verified 3★ walkthroughs.
- **[docs/README.md](docs/README.md)** — design package overview, browser
  commands, and tool index.
- **[docs/project-context.md](docs/project-context.md)** — project context,
  stack, conventions, and boundaries for agents and contributors.
- **[docs/architecture.md](docs/architecture.md)** — current repository state,
  renderer/PWA/base-path/module-boundary decisions, and planned architecture.
- **[docs/requirements/](docs/requirements/)** — living requirements, including
  the [vertical slice requirements](docs/requirements/vertical-slice.md).
- **[docs/factory-hooks.md](docs/factory-hooks.md)** — factory hook script
  contracts (`checks.sh`, `e2e.sh`, `post_merge.sh`) and customization guide.

## Current repository state

The repository contains the design package, a dependency-free Python 3.10+
reference rules engine under `tools/` that verifies the rules and all five 3★
walkthroughs, a pure TypeScript rules engine under `src/rules/` (R1 rules, R2
ghost preview, R5 star evaluation), canonical L1–L5 JSON level content under
`src/content/` with GDD §10.3 validation, walkthrough parsing/replay, and
Python-oracle parity tests, and a TypeScript (strict) + Vite browser app that
launches directly into the **Stage 4 minimal playable L1 slice** (`index.html`,
`src/main.ts`, `src/styles.css`) with a plain Canvas2D isometric board, pure
projection/view-model modules, minimal state store, and a tap-only 360×640 HUD/
controller. Launch and play make no network requests or `localStorage` calls;
`src/shell.ts` remains as a legacy static shell. Undo/Rewind/Retry, L2–L5 UI,
full UX overlays/onboarding/ledger/settings, persistence, audio/VFX, and PWA
layers are not yet implemented.

| Tool | Purpose |
|---|---|
| `tools/sim.py` | Reference rules engine: movement, spells, push/collision resolution, sequential enemy phase, Spitter line of sight |
| `tools/levels_data.py` | Canonical level definitions for L1–L5 and reference walkthroughs |
| `tools/levels.py` | Action notation parser (`M/B/G/X/W/E`), state builder, exact ghost preview |
| `tools/verify.py` | Replays all five walkthroughs and checks win, full Core, and turn count ≤ Par |
| `tools/solver.py` | Turn-based BFS solver for small-squad verification (L1–L2) |

## Browser project commands

Requires Node 24 (matching the Pages workflow). From the repository root:

```bash
npm ci
npm test
npm run lint
npm run typecheck
npm run build
VITE_BASE_PATH=/wizbreach/ npm run build
```

| Script | Purpose |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run preview` | Preview the production build |
| `npm test` | Run Vitest (base path, build output, shell mount, rules engine, content validation/replay/oracle parity, iso/view model/controller, HUD, L1 tap playthrough) |
| `npm run lint` | Run ESLint with typescript-eslint |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run build` | Typecheck, validate canonical level content in Vite build start, and build `dist/` via Vite (`tsc --noEmit && vite build`) |

There is intentionally no `e2e` script yet; `scripts/factory/e2e.sh` skips
cleanly.

## Verify

Requires Python 3.10+ and no third-party packages. Run from the repository
root:

```bash
python3 tools/verify.py
```

Expected: all five levels report `PASS 3-STAR`, ending with `ALL PASS`.
`npm test` additionally replays the TypeScript reference walkthroughs, checks
golden start-of-turn previews, and verifies TypeScript/Python oracle parity
against `tools/`.

## Browser stack and deployment

The browser game uses TypeScript (strict) + Vite. The current Stage 4 minimal
L1 slice uses a **plain Canvas2D** renderer with zero new runtime dependencies;
PixiJS/VFX polish, a hand-written PWA service worker (with a build-generated
precache manifest and versioned caches; registration after the app shell loads
without blocking render), and `localStorage` persistence are deferred to later
stages; no backend. These are recorded as architecture decisions in
[docs/architecture.md](docs/architecture.md); the current tree contains the
minimal L1 slice (`src/state/`, `src/render/`, `src/ui/`, `src/main.ts` with
tests under `tests/render/`, `tests/ui/`, and `tests/game/`), the pure,
DOM-free, immutable rules engine under `src/rules/` (with tests under
`tests/rules/`), canonical L1–L5 content under `src/content/` validated at
load/build time, and replay/oracle-parity tests under `tests/content/`. The
legacy static `src/shell.ts` shell is retained for its test only.

It is published as a static GitHub Pages project site at
**https://mode777.github.io/wizbreach/** (base path `/wizbreach/`). Vite `base`
resolves `VITE_BASE_PATH` (normalized with a trailing slash) or falls back to
`./`, with no hard-coded root-absolute `/assets/` URLs. Because `package.json`
exists, `.github/workflows/pages.yml` installs dependencies, runs
`npm run build`, and deploys `dist/`; `site/index.html` remains only as a
legacy fallback. Module layout, dependency direction, and budgets are in
[docs/architecture.md](docs/architecture.md) and [docs/gdd.md](docs/gdd.md)
§10.

## v1 scope

- 5 handcrafted levels, 3 wizards, 4 spells, 3 enemy types, 15 stars.
- Free Undo within the current turn and 2 Rewind charges per level attempt.
- Portrait-first 360×640 touch browser UX, static PWA, offline after first load.
- Published to GitHub Pages with no backend, accounts, or network calls during
  play.

**Non-goals for v1:** multiplayer, 3D/free camera, procedural campaign, meta
upgrades, daily-seed mode, accounts/cloud saves, ads/IAP, localization beyond
English, extra levels, voice, cutscenes, and a level editor. A full breakdown is
in [docs/gdd.md](docs/gdd.md) §2 and
[docs/requirements/vertical-slice.md](docs/requirements/vertical-slice.md).

## Factory workflow

This repository uses the lightweight GitHub AI factory for issue intake,
planning, implementation, automatic review, and human-gated PR approval. Hook
contracts and commands are documented in
[docs/factory-hooks.md](docs/factory-hooks.md); agent roles live in
`.opencode/agents/` and workflow definitions in `.github/workflows/`.

Large outcomes use the **Epic** issue template: apply `factory:epic` (never
`factory:<state>` labels) and comment `/factory roadmap` to generate a staged
roadmap comment. After review, `/factory materialize` creates one unlabeled
child issue per stage; apply `factory:intake` to a child to start its normal
Clarifier → Planner → Builder/Reviewer → human PR flow. See the
[ai-factory workflow docs](https://github.com/mode777/ai-factory#epics-and-staged-roadmaps)
for the full contract.
