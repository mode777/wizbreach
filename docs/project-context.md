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
oracle-parity tests, and shared GDD-derived reference copy, plus a TypeScript +
Vite browser app implementing the Stage 5 UX layer: launches into Level Select,
plays L1–L5 through tap/optional-drag DOM/canvas UI, and renders the full
UX views/overlays (Pause, Settings, Rules Ledger, first-time enemy cards,
coach marks/quips, Victory, Defeat, Ward Secured) with a plain Canvas2D
isometric board. Progression, stars, unlocks, onboarding flags, and settings are
session-only in memory. Undo/Rewind controls render disabled/inert (history/
charge semantics deferred to Stage 6); Gilded Ward status is displayed from
session stars but palette application is deferred; persistence, audio/VFX/
reduced-motion runtime effects, haptics, and PWA remain deferred to later
stages.

**v1 scope:** 5 handcrafted levels, 3 wizards, 4 spells, 3 enemy types,
15 stars, Undo/Rewind, portrait browser UX, static PWA with no backend.
**Out of scope for v1:** multiplayer, 3D, procedural campaign, upgrades,
daily-seed mode, accounts, ads/IAP, localization beyond English.

## Stack and layout

- **Stage 5 browser app:** strict TypeScript + Vite with ESLint +
  typescript-eslint and Vitest/jsdom. Files:
  - `index.html` — `#app` mount point, inline data-URI favicon, module entry.
  - `src/main.ts`, `src/ui/app.ts`, `src/styles.css` — composition root
    mounting the Stage 5 app into `#app` (Level Select boot, view-state machine,
    360×640 portrait column/in-column overlays); `src/shell.ts` remains a legacy
    static shell test fixture unused by `main.ts`.
  - `src/rules/` — pure, immutable, DOM-free TypeScript rules engine:
    `types.ts`, `geometry.ts`, `push.ts`, `spells.ts`, `enemyPhase.ts`,
    `engine.ts`, `preview.ts`, `stars.ts`. It is deterministic (no RNG/DOM) and
    imports only modules inside `src/rules/`.
  - `src/content/` — canonical L1–L5 JSON under `levels/` plus shared
    `types.ts`, `validate.ts` (GDD §10.3 schema/ID validation), `walkthrough.ts`
    (`M/B/G/X/W/E` parser), `levels.ts` (load-time validation, ordered
    `LEVELS`/lookup helpers, `levelToGameState`), and pure `reference.ts`
    (GDD-derived spell/enemy cards, ledger tabs, coach marks, Level Select
    hints, enemy-card copy, exact share-string formatter). Wired into a Vite
    build-start validation hook in `vite.config.ts`.
  - `src/state/store.ts` — immutable per-level snapshot store dispatching through
    `applyAction`, exposing state/preview/events, locking on terminal state; no
    Undo/Rewind/history or persistence.
  - `src/state/session.ts` — in-memory Stage 5 session store: L1 unlock
    progression, best stars, five settings, seen-enemy/coach flags, injectable
    clock/elapsed time, subscribe/notify; no `localStorage`, storage, or network
    imports (`persist.ts` deferred).
  - `src/render/` — `iso.ts` (pure 5×5 isometric projection, padded ≥44 px
    picking, CSS/DPR mapping), `viewModel.ts` (pure rules-derived selectors for
    all four spells, Swap/Ward target lists, Gale trial trajectory, preview
    intents/End Turn labels, live stars, Labels flag/enemy ID data, share/stats),
    `board.ts`/`units.ts`/`theme.ts` (plain Canvas2D board, units, HP pips,
    highlights, trajectory markers, Labels-gated enemy ID tags, intent badges;
    DPR capped at 2; no PixiJS dependency).
  - `src/ui/` — `dom.ts` shared DOM/target helpers; `controller.ts` tap/input
    state machine (selection, all spells, Swap/Ward targeting, Gale optional
    drag with direction inference/center cancel, disabled Undo/Rewind guards,
    terminal locks); `hud.ts` 360×640 HUD (top bar, Help/Pause, current-squad
    strip, all-spell tray with shared tooltips/disabled reasons, collapsible
    ordered preview drawer, disabled/inert `Undo`/`Rewind 2`, exact End Turn
    prediction/lethal state, 48×48 Gale arrows, accessible labels/≥44 px
    controls); `levelSelect.ts` entry view; `overlays.ts` Pause/Settings;
    `ledger.ts` Rules Ledger; `tutorial.ts` enemy cards/coach marks/quips;
    `resultCards.ts` Victory/Defeat/Ward Secured + Web Share/clipboard handling.
  - `tests/` — Vitest tests for base-path resolution, production build output
    in both base modes, shell mount behavior, the rules engine under
    `tests/rules/` (unit, fixed-seed preview fuzz, source purity), level content
    under `tests/content/` (validation, action parsing, TypeScript walkthrough
    replay/golden previews, build validation, and Python-oracle parity invoking
    `tools/`), session under `tests/state/`, and the browser app under
    `tests/render/`, `tests/ui/`, and `tests/game/` (iso/picking, view model,
    controller, full HUD, Level Select, overlays/ledger, tutorial, result cards,
    preview parity, Level Select → L1 playthrough, L1–L5 campaign, and
    view-state/CSS contract).
  - `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`,
    `vitest.config.ts`, `eslint.config.js` — tooling and build config.
  - Deferred: Stage 6 Undo/Rewind history/charge semantics (controls render
    disabled/inert), persistence/reload-safe progression/settings, Gilded Ward
    palette application, audio/VFX/haptics/reduced-motion runtime effects, and
    PWA service worker.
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
  Stage 5 app uses a **plain Canvas2D** renderer with zero new runtime
  dependencies, tap-only input plus optional Gale drag, in-memory session
  progression/settings/onboarding, and full DOM overlays/result cards. Stage 6
  Undo/Rewind history/charges, `localStorage` persistence, Gilded Ward palette
  application, audio/VFX/haptics/reduced-motion runtime effects, a hand-written
  PWA service worker, and PixiJS polish are deferred to later stages. No
  backend. Published as a static **GitHub Pages** project site at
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
- **Browser game:** the app launches into Level Select and is side-effect free
  on launch and play (no network or `localStorage`/storage calls, zero console
  errors); `src/shell.ts` is a legacy static shell. The rules engine in
  `src/rules/` stays pure, immutable, and DOM-free; UI/render code never
  reimplements gameplay rules and dispatches through the engine; ghost preview
  (including the Gale trial trajectory) uses the same read-only/sequential
  resolver as End Turn; canonical L1–L5 JSON in `src/content/levels/` is
  validated on load and at Vite build start; `src/content/reference.ts` is pure
  shared copy consumed by render/ui and never imports state/render/ui; Stage 5
  progression/stars/unlocks/settings/onboarding are in memory only; Undo/Rewind
  controls remain disabled/inert until Stage 6; Gilded Ward status is displayed
  from session stars without palette application; no analytics by default; no
  backend or account system; portrait-first 360×640 baseline; performance
  budgets in `docs/gdd.md` §10.6.
- **Never weaken or remove checks, tests, or verified-walkthrough assertions.**
- **Factory files** live in `.github/`, `.opencode/`, and `scripts/factory/`.
  Implementation changes must not modify them unless the human-authored issue
  explicitly asks to change the factory itself.
