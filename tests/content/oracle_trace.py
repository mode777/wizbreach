#!/usr/bin/env python3
"""Test-side Python oracle bridge for TypeScript content/oracle parity tests.

Uses the unmodified reference modules under `tools/` and emits JSON on stdout.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
TOOLS_DIR = REPO_ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from levels import apply_action, ghost_preview, make_state  # noqa: E402
from levels_data import LEVELS  # noqa: E402


def coord_name(coord) -> str:
    x, y = coord
    return "ABCDE"[x - 1] + str(y)


def serialize_level(spec: dict) -> dict:
    return {
        "id": spec["id"],
        "name": spec["name"],
        "par": spec["par"],
        "core": {"tile": spec["core"], "hp": spec["core_hp"]},
        "squad": list(spec["squad"]),
        "wizards": dict(spec["wizards"]),
        "walls": list(spec["walls"]),
        "rifts": list(spec["rifts"]),
        "enemies": [
            {"id": eid, "kind": kind, "tile": tile, "hp": hp}
            for eid, kind, tile, hp in spec["enemies"]
        ],
        "walkthrough": list(spec["walkthrough"]),
    }


def serialize_state(state) -> dict:
    return {
        "wizards": {
            name: {
                "x": wizard.x,
                "y": wizard.y,
                "moved": wizard.moved,
                "cast": wizard.cast,
            }
            for name, wizard in sorted(state.wizards.items())
        },
        "enemies": [
            {
                "id": enemy.eid,
                "kind": enemy.kind,
                "x": enemy.x,
                "y": enemy.y,
                "hp": enemy.hp,
                "maxHp": enemy.max_hp,
            }
            for enemy in sorted(state.enemies, key=lambda item: item.eid)
        ],
        "walls": sorted(coord_name(tile) for tile in state.walls),
        "rifts": sorted(coord_name(tile) for tile in state.rifts),
        "core": coord_name(state.core),
        "coreHp": state.core_hp,
        "coreMax": state.core_max,
        "ward": coord_name(state.ward) if state.ward is not None else None,
        "turn": state.turn,
        "squad": sorted(state.squad),
        "won": state.won,
        "lost": state.lost,
    }


def preview_payload(state) -> dict:
    lines, damage = ghost_preview(state)
    return {"lines": list(lines), "totalCoreDamage": damage}


def trace_level(spec: dict) -> dict:
    state = make_state(spec)
    actions = list(spec["walkthrough"])
    states = [serialize_state(state)]
    previews = [preview_payload(state)]
    for action in actions:
        apply_action(state, action)
        states.append(serialize_state(state))
        previews.append(preview_payload(state))
    return {
        "id": spec["id"],
        "actions": actions,
        "states": states,
        "previews": previews,
    }


def main() -> None:
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    payload = {}
    if mode in ("levels", "all"):
        payload["levels"] = [serialize_level(spec) for spec in LEVELS]
    if mode in ("trace", "all"):
        payload["traces"] = [trace_level(spec) for spec in LEVELS]
    json.dump(payload, sys.stdout, separators=(",", ":"))


if __name__ == "__main__":
    main()
