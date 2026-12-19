# WIZBREACH

Game design package and scaffolded browser shell for **WIZBREACH** — a super-reduced isometric mobile-browser tactics puzzle mixing *Tactical Breach Wizards*' knockback comedy with *Into the Breach*'s deterministic defense.

This repository is instantiated from the [`mode777/ai-factory`](https://github.com/mode777/ai-factory) template. Factory workflow documentation lives in the root [`README.md`](../README.md).

The browser shell is scaffolded with strict TypeScript + Vite and currently mounts static placeholder content into `#app`. The pure TypeScript rules engine and canonical L1–L5 level content (validated JSON, walkthrough parser/replay, and TypeScript/Python oracle parity) are implemented; gameplay UI, renderer, audio, and PWA layers are not implemented yet.

## Project docs

- **[gdd.md](./gdd.md)** — complete Game Design Document: exact rules, UI/controls, art/audio direction, technical design, and five levels with turn-by-turn 3★ walkthroughs.
- **[project-context.md](./project-context.md)** — project context for factory agents and contributors.
- **[architecture.md](./architecture.md)** — current repository state, recorded browser architecture decisions (renderer, PWA, base path, module boundaries), and pointer to the GDD's technical design.
- **[ux-concept.md](./ux-concept.md)** — text-only UX concept: GDD-derived screen inventory, 360×640 wireframes, component IDs, interactive states, accessibility notes, and traceability.
- **[requirements/](./requirements/)** — living requirements folder for future work.
- **[reference/stitch-ux/](./reference/stitch-ux/)** — non-normative, illustrative Stitch UX specification archive (HTML mockups and design-system notes); source: <https://stratofold.alexklingenbeck.de/apps/public/stitch_wizbreach_ux_specification.zip>. [`gdd.md`](./gdd.md) remains the normative source of truth.
- **`../src/`** and **`../tests/`** — scaffolded browser shell (`main.ts`, `shell.ts`, `styles.css`), pure TypeScript rules engine under `src/rules/`, canonical L1–L5 JSON and validation/parser/state-builder modules under `src/content/`, and their Vitest tests under `tests/`. `tests/content/` covers schema/ID validation, walkthrough parsing, TypeScript replay, golden previews, build-time validation, and TypeScript/Python oracle parity.
- **`../tools/`** — dependency-free Python reference rules engine used to machine-verify every walkthrough and preview.

| Tool | Purpose |
|---|---|
| `tools/sim.py` | Rules engine: movement, spells, push/collision algorithm, sequential enemy phase, Spitter LOS |
| `tools/levels_data.py` | Canonical level definitions for L1–L5 and reference walkthroughs |
| `tools/levels.py` | Action notation parser (`M/B/G/X/W/E`), state builder, exact ghost preview |
| `tools/verify.py` | Replays all five walkthroughs and checks win, full Core, and turn count ≤ Par |
| `tools/solver.py` | Turn-based BFS solver for small-squad verification (L1–L2) |

## Browser project commands

Requires Node 24 (matching GitHub Pages). From the repository root:

```bash
npm ci
npm test
npm run lint
npm run typecheck
npm run build
VITE_BASE_PATH=/wizbreach/ npm run build
```

`npm run dev` starts the Vite dev server and `npm run preview` serves the built
app. `npm run build` typechecks, runs the Vite build-start level-content
validation, and writes `dist/`; with no `VITE_BASE_PATH` it uses relative `./`
asset URLs, while `VITE_BASE_PATH=/wizbreach/` prefixes them with
`/wizbreach/`. There is no `e2e` script yet.

## Verify

Requires Python 3.10+; no third-party packages. Run from the repository root:

```bash
python3 tools/verify.py
```

Expected: all five levels report `PASS 3-STAR`, ending with `ALL PASS`.
