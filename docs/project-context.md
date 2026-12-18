# Project context

This repository uses the lightweight GitHub AI factory (from the `ai-factory`
template). Issues are clarified, planned in an issue comment, implemented,
reviewed automatically, and gated by human PR approval.

## Project

**WIZBREACH** is a super-reduced isometric mobile-browser tactics puzzle that
mixes *Tactical Breach Wizards*' knockback comedy with *Into the Breach*'s
deterministic defense. Three astral-projected wizards defend a Ward Core on a
5×5 board using Bolt, Gale, Swap, and Ward. Enemy actions are fully
telegraphed, outcomes are deterministic, and each level is a 2–3 turn puzzle.

The complete Game Design Document is **[`docs/gdd.md`](./gdd.md)** and is the
source of truth for rules, level layouts, walkthroughs, UX, art/audio
direction, and scope. The current repository contains the design docs plus a
dependency-free Python reference engine in `tools/` that verifies the rules
and all five 3★ walkthroughs.

**v1 scope:** 5 handcrafted levels, 3 wizards, 4 spells, 3 enemy types,
15 stars, Undo/Rewind, portrait browser UX, static PWA with no backend.
**Out of scope for v1:** multiplayer, 3D, procedural campaign, upgrades,
daily-seed mode, accounts, ads/IAP, localization beyond English.

## Stack and layout

- **Current implementation:** Python 3.10+ standard library only under `tools/`
  (`sim.py`, `levels.py`, `levels_data.py`, `verify.py`, `solver.py`).
  Reference check: `python3 tools/verify.py` from the repository root.
- **Planned browser game:** TypeScript (strict) + Vite + PixiJS (Canvas2D
  fallback) + PWA service worker + `localStorage`; no backend. Published as a
  static **GitHub Pages** project site at
  **https://mode777.github.io/wizbreach/** (base path `/wizbreach/`). The Vite
  build must set `base` from `VITE_BASE_PATH` (exported by the Pages workflow)
  or `'./'`. See `docs/gdd.md` §10 for the planned `src/rules/`,
  `src/render/`, `src/ui/`, and `src/state/` modules and budgets.
- **Pages deploy:** `.github/workflows/pages.yml` deploys the built game from
  `dist/` when `package.json` exists; until then it stages the placeholder
  landing page in `site/index.html`.
- Living requirements docs live in `docs/requirements/`.
- Architecture docs live in `docs/architecture.md`.
- Deterministic project checks live in `scripts/factory/checks.sh` and run
  `python3 tools/verify.py` (extend with browser test/lint/typecheck commands
  as the app is implemented).
- E2E checks live in `scripts/factory/e2e.sh` and run automatically after
  checks pass.
- Project post-merge actions live in `scripts/factory/post_merge.sh`; it
  dispatches `pages.yml` so auto-merged factory PRs redeploy GitHub Pages.
- Epic roadmap workflow: `.github/workflows/factory-roadmap.yml`,
  `.opencode/agents/factory-roadmap.md`, `scripts/factory/roadmap_format.py`,
  `roadmap_template.md`, `validate_roadmap.py`, `materialize_roadmap.py`.
  Epics use the Epic issue template plus `factory:epic` (never state labels);
  `/factory roadmap` posts a validated roadmap comment, `/factory materialize`
  creates/reuses one unlabeled child issue per stage. Start a child with
  `factory:intake`.
- Hook contracts are documented in `docs/factory-hooks.md`.

## Conventions and boundaries

- **Rules are normative and deterministic.** `docs/gdd.md` §5 defines exact
  mechanics. The Python reference engine in `tools/` must mirror them. There is
  no RNG in combat; enemy intents are an exact full simulation of the enemy
  phase in the fixed order Brute → Spitter → Mite, top-to-bottom, left-to-right.
- **Walkthroughs are verified content.** Any change to levels, enemy stats,
  spells, or rules must keep `python3 tools/verify.py` at `ALL PASS` for L1–L5
  (3★: win within Par, full Core). Update `tools/levels_data.py`, the maps /
  ghost previews / walkthroughs in `docs/gdd.md` §7, and Appendix B together.
- **Docs and tools stay in sync.** Design-note claims (alternatives, forced
  moves, reachability) must be checked against the reference engine before
  being added.
- **Python tools:** standard library only; keep the action notation
  `M/B/G/X/W/E` stable. Run `python3 -m py_compile tools/*.py` when editing.
- **Browser game (when added):** rules engine stays pure and DOM-free; ghost
  preview uses the same resolver as the enemy phase; no analytics by default;
  no backend or account system; portrait-first 360×640 baseline; performance
  budgets in `docs/gdd.md` §10.6.
- **Never weaken or remove checks, tests, or verified-walkthrough assertions.**
- **Factory files** live in `.github/`, `.opencode/`, and `scripts/factory/`.
  Implementation changes must not modify them unless the human-authored issue
  explicitly asks to change the factory itself.
