# WIZBREACH

Game design package for **WIZBREACH** — a super-reduced isometric mobile-browser tactics puzzle mixing *Tactical Breach Wizards*' knockback comedy with *Into the Breach*'s deterministic defense.

This repository is instantiated from the [`mode777/ai-factory`](https://github.com/mode777/ai-factory) template. Factory workflow documentation lives in the root [`README.md`](../README.md).

## Project docs

- **[gdd.md](./gdd.md)** — complete Game Design Document: exact rules, UI/controls, art/audio direction, technical design, and five levels with turn-by-turn 3★ walkthroughs.
- **[project-context.md](./project-context.md)** — project context for factory agents and contributors.
- **[architecture.md](./architecture.md)** — architecture summary and pointer to the GDD's technical design.
- **[ux-concept.md](./ux-concept.md)** — text-only UX concept: GDD-derived screen inventory, 360×640 wireframes, component IDs, interactive states, accessibility notes, and traceability.
- **[requirements/](./requirements/)** — living requirements folder for future work.
- **[reference/stitch-ux/](./reference/stitch-ux/)** — non-normative, illustrative Stitch UX specification archive (HTML mockups and design-system notes); source: <https://stratofold.alexklingenbeck.de/apps/public/stitch_wizbreach_ux_specification.zip>. [`gdd.md`](./gdd.md) remains the normative source of truth.
- **`../tools/`** — dependency-free Python reference rules engine used to machine-verify every walkthrough and preview.

| Tool | Purpose |
|---|---|
| `tools/sim.py` | Rules engine: movement, spells, push/collision algorithm, sequential enemy phase, Spitter LOS |
| `tools/levels_data.py` | Canonical level definitions for L1–L5 and reference walkthroughs |
| `tools/levels.py` | Action notation parser (`M/B/G/X/W/E`), state builder, exact ghost preview |
| `tools/verify.py` | Replays all five walkthroughs and checks win, full Core, and turn count ≤ Par |
| `tools/solver.py` | Turn-based BFS solver for small-squad verification (L1–L2) |

## Verify

Requires Python 3.10+; no third-party packages. Run from the repository root:

```bash
cd tools
python3 verify.py
```

Expected: all five levels report `PASS 3-STAR`, ending with `ALL PASS`.
