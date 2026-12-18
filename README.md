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
- **[docs/README.md](docs/README.md)** — design package overview and tool index.
- **[docs/project-context.md](docs/project-context.md)** — project context,
  stack, conventions, and boundaries for agents and contributors.
- **[docs/architecture.md](docs/architecture.md)** — current and planned
  architecture summary.
- **[docs/requirements/](docs/requirements/)** — living requirements, including
  the [vertical slice requirements](docs/requirements/vertical-slice.md).
- **[docs/factory-hooks.md](docs/factory-hooks.md)** — factory hook script
  contracts (`checks.sh`, `e2e.sh`, `post_merge.sh`) and customization guide.

## Current repository state

The repository contains the design package, a GitHub Pages placeholder landing
page (`site/index.html`), and a dependency-free Python 3.10+ reference rules
engine under `tools/` that verifies the rules and all five 3★ walkthroughs. The
browser game (`src/`) is not yet scaffolded.

| Tool | Purpose |
|---|---|
| `tools/sim.py` | Reference rules engine: movement, spells, push/collision resolution, sequential enemy phase, Spitter line of sight |
| `tools/levels_data.py` | Canonical level definitions for L1–L5 and reference walkthroughs |
| `tools/levels.py` | Action notation parser (`M/B/G/X/W/E`), state builder, exact ghost preview |
| `tools/verify.py` | Replays all five walkthroughs and checks win, full Core, and turn count ≤ Par |
| `tools/solver.py` | Turn-based BFS solver for small-squad verification (L1–L2) |

## Verify

Requires Python 3.10+ and no third-party packages. Run from the repository root:

```bash
python3 tools/verify.py
```

Expected: all five levels report `PASS 3-STAR`, ending with `ALL PASS`.

## Planned stack and deployment

The v1 browser game is planned as TypeScript (strict) + Vite + PixiJS with a
Canvas2D fallback, a PWA service worker, and `localStorage` persistence; no
backend. It is published as a static GitHub Pages project site at
**https://mode777.github.io/wizbreach/** (base path `/wizbreach/`; the Vite
build sets `base` from `VITE_BASE_PATH` or `'./'`). The Pages workflow deploys
the built game from `dist/` once `package.json` exists, and currently stages
`site/index.html`. See [docs/gdd.md](docs/gdd.md) §10 and
[docs/architecture.md](docs/architecture.md) for module layout and budgets.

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
