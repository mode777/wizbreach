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
Vite browser app implementing the Stage 5–6 UX layer: launches into Level
Select, plays L1–L5 through tap/optional-drag DOM/canvas UI, renders the full
UX views/overlays (Pause, Settings, Rules Ledger, first-time enemy cards,
coach marks/quips, Victory, Defeat, Ward Secured) with a plain Canvas2D
isometric board, and supports working Undo/Rewind/Retry, `wizbreach.v1`
`localStorage` persistence of best stars/unlocks/settings, active-attempt resume
via Level Select Continue, and the cosmetic Gilded Ward palette at 15/15.
Active-attempt semantics: persisted after state-changing actions and settings
changes; pause-retry writes a fresh initial attempt; cleared on victory,
defeat-retry, and level change; preserved on Pause → Level Select;
corrupt/version-mismatched data silently falls back to defaults. **Stage 7
polish is implemented**: GDD §6.3 motion timelines with non-gating Canvas2D
playback and Reduced Motion crossfades, local Web Audio music/SFX with
unlock-on-first-gesture, independent mute, pre-decode and silent fallback,
optional haptics, color-independent visual cues/numeric labels, focus-trapped
dialogs/roving Ledger tabs/live regions, responsive/reflow guards for the five
target viewports and 200% text, and 800 KB audio / 1.25 MB art+audio budgets
checked by `npm run check:assets`. Stage 8 PWA/offline caching, final load/TTI
verification, Playwright E2E, and deployment verification remain deferred.

**v1 scope:** 5 handcrafted levels, 3 wizards, 4 spells, 3 enemy types,
15 stars, Undo/Rewind, portrait browser UX, static PWA with no backend.
**Out of scope for v1:** multiplayer, 3D, procedural campaign, upgrades,
daily-seed mode, accounts, ads/IAP, localization beyond English.

## Stack and layout

- **Stage 5–6 browser app:** strict TypeScript + Vite with ESLint +
  typescript-eslint and Vitest/jsdom. Files:
  - `index.html` — `#app` mount point, inline data-URI favicon, module entry.
  - `src/main.ts`, `src/ui/app.ts`, `src/styles.css` — composition root
    mounting the Stage 5–6 app into `#app` (save load, Level Select boot,
    view-state machine, persistence/attempt lifecycle, gilded root class,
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
  - `src/state/store.ts` — immutable per-level snapshot store dispatching
    through `applyAction`, exposing state/preview/events, locking on terminal
    state, and owning attempt history: per-turn Undo snapshots, start-of-turn
    snapshot, Rewind stack with 2 charges and rewinds-used counter, Undo/Rewind
    availability, and snapshot export/restore for persistence.
  - `src/state/session.ts` — session store seeded from loaded save progression
    (unlocked count clamped 1–5, best records, five settings), per-level best
    stars/records, seen-enemy/coach flags, injectable clock/elapsed time,
    subscribe/notify, and serializable `getProgression()`; no `localStorage`,
    storage, or network imports (`persist.ts` owns persistence).
  - `src/state/persist.ts` — the single `localStorage` boundary for
    `wizbreach.v1`: version-1 schema with unlocked count, best records, settings,
    optional active attempt; validation/defaulting, corrupt/version-mismatch
    silent fallback, storage-exception handling, canonical-level attempt
    validation, and a `< 50 KB` size guard.
  - `src/render/` — `iso.ts` (pure 5×5 isometric projection, padded ≥44 px
    picking, CSS/DPR mapping), `viewModel.ts` (pure rules-derived selectors for
    all four spells, Swap/Ward target lists, Gale trial trajectory, preview
    intents/End Turn labels, Undo/Rewind availability/charge/disabled-reason
    labels, live stars, Labels/reveal enemy ID data, share/stats with rewinds
    used), `motion.ts` (pure GDD §6.3 event vocabulary/timings and Reduced
    Motion crossfade transformation), `fx.ts` (injectable clock/rAF Canvas2D
    animation playback with cancel/finish cleanup and no state mutation),
    `board.ts`/`units.ts`/`theme.ts` (plain Canvas2D diorama board/units,
    raised Wall/open Rift spiral/mint Ward brick silhouettes, non-color intent
    icons + kind/numeric text, numeric HP/Core labels, shape+color targeting
    cues, Labels-gated/temporary enemy ID tags, gilded Core palette option;
    DPR capped at 2; no PixiJS dependency).
  - `src/audio/` — `manifest.ts` (local `?url` manifest for two music tracks
    and required SFX cues), `audio.ts` (single Web Audio manager unlocked on
    first gesture: pre-decode, menu/gameplay switching, independent
    music/SFX gains/mutes, blur/hidden suspension, silent fallback on
    missing/throwing/rejected APIs), `budget.ts` (pure 800 KB audio /
    1.25 MB art+audio evaluator), and local `.wav` assets under `assets/`.
  - `src/a11y/` — `preferences.ts` (injectable `matchMedia` Reduced Motion
    auto-enable adapter and best-effort battery-saver monitor failing closed),
    `haptics.ts` (10 ms select/cast taps, 25 ms double Core pulse, suppression
    under Reduced Motion/battery-saver/off/unsupported while retaining stored
    toggle), and `focus.ts` (dialog focus entry/Tab trap/Escape/restore).
  - `src/ui/` — `dom.ts` shared DOM/target helpers; `controller.ts` tap/input
    state machine (selection, all spells, Swap/Ward targeting, Gale optional
    drag with direction inference/center cancel, store-delegated Undo/Rewind
    clearing targeting/drag on restore, terminal locks); `hud.ts` 360×640 HUD
    (top bar, Help/Pause, current-squad strip, all-spell tray with shared
    tooltips/disabled reasons, collapsible ordered preview drawer,
    enabled/disabled `Undo`/`Rewind N` with accessible labels/reasons, exact End
    Turn prediction/lethal state, 48×48 Gale arrows, accessible labels/≥44 px
    controls); `levelSelect.ts` entry view with saved stars/unlocks and a
    Continue affordance for a valid active attempt; `overlays.ts`
    Pause/Settings; `ledger.ts` Rules Ledger; `tutorial.ts` enemy
    cards/coach marks/quips; `resultCards.ts` Victory/Defeat/Ward Secured
    (Defeat `Rewind (N)` only while charges remain) + Web Share/clipboard
    handling; `app.ts` boot/load save, session/Continue seeding, attempt
    lifecycle persistence, gilded root class, and view-state machine.
  - `tests/` — Vitest tests for base-path resolution, production build output
    in both base modes, shell mount behavior, the rules engine under
    `tests/rules/` (unit, fixed-seed preview fuzz, source purity), level content
    under `tests/content/` (validation, action parsing, TypeScript walkthrough
    replay/golden previews, build validation, and Python-oracle parity invoking
    `tools/`), state under `tests/state/` (session, game store Undo/Rewind
    history, and `wizbreach.v1` persistence), and the browser app under
    `tests/render/`, `tests/ui/`, and `tests/game/` (iso/picking, view model,
    controller, full HUD, Level Select, overlays/ledger, tutorial, result cards,
    preview parity, Level Select → L1 playthrough, app persistence/reload/active
    attempt/Gilded Ward, L1–L5 campaign, view-state/CSS contract, Stage 7
    motion/animation/audio/a11y/accessibility/responsive/budget suites under
    `tests/render/`, `tests/game/`, `tests/audio/`, `tests/a11y/`, and
    `tests/ui/`).
  - `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`,
    `vitest.config.ts`, `eslint.config.js` — tooling and build config.
  - `scripts/check-assets.mjs` — audits emitted `dist/` audio (≤ 800 KB) and
    art+audio (≤ 1.25 MB), falling back to source audio before a build; wired
    as `npm run check:assets`.
  - Deferred (Stage 8): PWA manifest/service worker and offline caching, final
    cold-load/TTI performance verification, Playwright E2E checks, and
    deployment verification.
- **Browser commands (Node 24, matching Pages):**
  - `npm ci` — install dependencies from the lockfile.
  - `npm run dev` / `npm run preview` — local dev server / preview built app.
  - `npm test` — Vitest run.
  - `npm run lint` — ESLint.
  - `npm run typecheck` — `tsc --noEmit`.
  - `npm run build` — typecheck + Vite production build to `dist/`
    (`tsc --noEmit && vite build`); the Vite build-start hook validates the
    canonical level set and fails on invalid content, and `assetsInlineLimit:
    0` emits local audio files.
  - `VITE_BASE_PATH=/wizbreach/ npm run build` — project-site base build with
    `/wizbreach/` asset prefixes. Without `VITE_BASE_PATH` (or with
    empty/whitespace), Vite `base` resolves to `./` relative URLs. Both modes
    resolve audio locally (`/wizbreach/assets/...` or `new URL(..., import.meta.url)`).
  - `npm run check:assets` — audit emitted audio/art assets against the 800 KB
    audio / 1.25 MB combined budgets (run after `npm run build`). There is no
    `e2e` script yet.
- **Reference engine:** Python 3.10+ standard library only under `tools/`
  (`sim.py`, `levels.py`, `levels_data.py`, `verify.py`, `solver.py`).
  Reference check: `python3 tools/verify.py` from the repository root.
- **Browser game architecture:** TypeScript (strict) + Vite. The implemented
  Stage 5–7 app uses a **plain Canvas2D** renderer with zero new runtime
  dependencies, tap-only input plus optional Gale drag, working
  Undo/Rewind/Retry history/charges, `wizbreach.v1` `localStorage`
  progression/settings/active-attempt persistence through `src/state/persist.ts`,
  cosmetic Gilded Ward palette CSS + Core render option, full DOM
  overlays/result cards, and Stage 7 audio/motion/haptics/a11y polish. A
  hand-written PWA service worker and offline caching (Stage 8), Playwright E2E,
  final load/TTI verification, and PixiJS polish remain deferred. No backend.
  Published as a static **GitHub Pages** project site at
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
- **Browser game:** the app launches into Level Select and makes zero network
  requests and logs zero console errors; its only storage boundary is
  `src/state/persist.ts` reading/writing the expected `wizbreach.v1`
  `localStorage` key (schema-validated, corrupt/version-mismatched data falls
  back silently to defaults, saved value `< 50 KB`); `src/shell.ts` is a legacy
  static shell. The rules engine in `src/rules/` stays pure, immutable, and
  DOM/storage-free; UI/render code never reimplements gameplay rules and
  dispatches through the engine; ghost preview (including the Gale trial
  trajectory) uses the same read-only/sequential resolver as End Turn;
  canonical L1–L5 JSON in `src/content/levels/` is validated on load and at Vite
  build start; `src/content/reference.ts` is pure shared copy consumed by
  render/ui and never imports state/render/ui; Undo/Rewind/Retry use the store's
  attempt history and never change stars; active-attempt lifecycle and saved
  progression/settings work across reloads with Level Select Continue; 15/15
  applies the cosmetic Gilded Ward palette with no rules effect or separate
  toggle; no analytics by default; no backend or account system; portrait-first
  360×640 baseline; performance budgets in `docs/gdd.md` §10.6.
- **Never weaken or remove checks, tests, or verified-walkthrough assertions.**
- **Factory files** live in `.github/`, `.opencode/`, and `scripts/factory/`.
  Implementation changes must not modify them unless the human-authored issue
  explicitly asks to change the factory itself.
