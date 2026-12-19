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
direction, and scope. The repository contains the design docs, a
dependency-free Python reference engine in `tools/` that verifies the rules and
all five 3★ walkthroughs, a pure TypeScript rules engine in `src/rules/`
(R1 rules, R2 preview contract, R5 star evaluation), canonical L1–L5 JSON level
content in `src/content/` with GDD §10.3 validation, walkthrough parsing/replay,
and oracle-parity tests, and a TypeScript + Vite browser app that launches
directly into the minimal playable L1 “First Spark” slice with a plain Canvas2D
isometric board and tap-only HUD/controller. Undo/Rewind/Retry, L2–L5 UI, full
UX overlays/onboarding/ledger/settings, persistence, audio/VFX, and PWA remain
deferred.

**v1 scope:** 5 handcrafted levels, 3 wizards, 4 spells, 3 enemy types,
15 stars, Undo/Rewind, portrait browser UX, static PWA with no backend.
**Out of scope for v1:** multiplayer, 3D, procedural campaign, upgrades,
daily-seed mode, accounts, ads/IAP, localization beyond English.

## Stack and layout

- **Minimal L1 browser slice:** strict TypeScript + Vite with ESLint +
  typescript-eslint and Vitest/jsdom. Files:
  - `index.html` — `#app` mount point, inline data-URI favicon, module entry.
  - `src/main.ts`, `src/styles.css` — composition root launching L1 directly
    into `#app` and 360×640 portrait layout; `src/shell.ts` remains a legacy
    static shell test fixture unused by `main.ts`.
  - `src/rules/` — pure, immutable, DOM-free TypeScript rules engine:
    `types.ts`, `geometry.ts`, `push.ts`, `spells.ts`, `enemyPhase.ts`,
    `engine.ts`, `preview.ts`, `stars.ts`. It is deterministic (no RNG/DOM) and
    imports only modules inside `src/rules/`.
  - `src/content/` — canonical L1–L5 JSON under `levels/` plus shared
    `types.ts`, `validate.ts` (GDD §10.3 schema/ID validation), `walkthrough.ts`
    (`M/B/G/X/W/E` parser), and `levels.ts` (load-time validation, ordered
    `LEVELS`/lookup helpers, `levelToGameState`). Wired into a Vite build-start
    validation hook in `vite.config.ts`; the L1 slice loads `requireLevel('L1')`
    through the state store.
  - `src/state/store.ts` — minimal immutable store dispatching through
    `applyAction`, exposing state/preview/events, locking on terminal state; no
    Undo/Rewind/Retry, persistence, or `localStorage`.
  - `src/render/` — `iso.ts` (pure 5×5 isometric projection, padded ≥44 px
    picking, CSS/DPR mapping), `viewModel.ts` (pure rules-derived selectors,
    preview intents/End Turn labels, stars), `board.ts`/`units.ts`/`theme.ts`
    (plain Canvas2D board, units, HP pips, highlights, intent badges; DPR capped
    at 2; no PixiJS dependency).
  - `src/ui/` — `controller.ts` tap/input state machine (selection, legal moves,
    Bolt/Gale targeting and directions, cancel, End Turn, disabled-control and
    terminal locks) and `hud.ts` 360×640 HUD (top bar, squad chip, spell tray,
    ordered intent preview, End Turn prediction/lethal state, 48×48 Gale
    direction buttons, accessible labels/≥44 px controls, minimal victory card).
  - `tests/` — Vitest tests for base-path resolution, production build output
    in both base modes, shell mount behavior, the rules engine under
    `tests/rules/` (unit, fixed-seed preview fuzz, source purity), level content
    under `tests/content/` (validation, action parsing, TypeScript walkthrough
    replay/golden previews, build validation, and Python-oracle parity invoking
    `tools/`), and the L1 slice under `tests/render/`, `tests/ui/`, and
    `tests/game/` (iso/picking, view model, controller, HUD/jsdom, tap-only
    playthrough, preview parity).
  - `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`,
    `vitest.config.ts`, `eslint.config.js` — tooling and build config.
  - Deferred: Undo/Rewind/Retry, L2–L5 UI, full UX overlays/onboarding/ledger/
    settings, persistence, audio/VFX, and PWA service worker.
- **Browser commands (Node 24, matching Pages):**
  - `npm ci` — install dependencies from the lockfile.
  - `npm run dev` / `npm run preview` — local dev server / preview built app.
  - `npm test` — Vitest run.
  - `npm run lint` — ESLint.
  - `npm run typecheck` — `tsc --noEmit`.
  - `npm run build` — typecheck + Vite production build to `dist/`
    (`tsc --noEmit && vite build`); the Vite build-start hook validates the
    canonical level set and fails on invalid content.
  - `VITE_BASE_PATH=/wizbreach/ npm run build` — project-site base build with
    `/wizbreach/` asset prefixes. Without `VITE_BASE_PATH` (or with
    empty/whitespace), Vite `base` resolves to `./` relative URLs. There is no
    `e2e` script yet.
- **Reference engine:** Python 3.10+ standard library only under `tools/`
  (`sim.py`, `levels.py`, `levels_data.py`, `verify.py`, `solver.py`).
  Reference check: `python3 tools/verify.py` from the repository root.
- **Browser game architecture:** TypeScript (strict) + Vite. The implemented
  Stage 4 minimal L1 slice uses a **plain Canvas2D** renderer with zero new
  runtime dependencies and tap-only input; PixiJS/VFX polish, a hand-written
  PWA service worker, and `localStorage` persistence are deferred to later
  stages. No backend. Published as a static **GitHub Pages** project site at
  **https://mode777.github.io/wizbreach/** (base path `/wizbreach/`).
  Renderer, PWA registration timeline, base-path strategy, and module
  dependency boundaries are recorded in `docs/architecture.md`; module details
  and budgets are in `docs/gdd.md` §10.
- **Pages deploy:** `.github/workflows/pages.yml` sets up Node 24 and exports
  the project base path as `VITE_BASE_PATH`. Because `package.json` now exists,
  it installs dependencies, runs `npm run build`, and deploys `dist/`; the
  placeholder landing page in `site/index.html` remains only as a legacy
  fallback.
- Living requirements docs live in `docs/requirements/`.
- Architecture docs live in `docs/architecture.md`.
- Deterministic project checks live in `scripts/factory/checks.sh` and run
  `python3 tools/verify.py` plus auto-detected npm scripts (`npm test` and
  `npm run lint`). `npm run typecheck` and `npm run build` are run separately
  (the Pages workflow runs the build).
- E2E checks live in `scripts/factory/e2e.sh` and auto-detect an npm `e2e`
  script; no `e2e` script exists yet, so it prints its skip message and exits
  cleanly without factory file edits.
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
- **Browser game:** the app launches directly into the minimal playable L1
  slice, side-effect free on launch and play (no network or `localStorage`
  calls, zero console errors); `src/shell.ts` is a legacy static shell. The
  rules engine in `src/rules/` stays pure, immutable, and DOM-free; UI/render
  code never reimplements gameplay rules and dispatches through the engine;
  ghost preview uses the same enemy-phase resolver as End Turn; canonical L1–L5
  JSON in `src/content/levels/` is validated on load and at Vite build start;
  no analytics by default; no backend or account system; portrait-first
  360×640 baseline; performance budgets in `docs/gdd.md` §10.6.
- **Never weaken or remove checks, tests, or verified-walkthrough assertions.**
- **Factory files** live in `.github/`, `.opencode/`, and `scripts/factory/`.
  Implementation changes must not modify them unless the human-authored issue
  explicitly asks to change the factory itself.
