#!/usr/bin/env python3
"""Level definitions + walkthrough runner for WIZBREACH."""
from __future__ import annotations
from dataclasses import replace
from sim import State, Wizard, Enemy, parse_coord, coord, do_move, do_cast, enemy_phase, pretty, enemy_intent, manhattan, ENEMY_ORDER, _spitter_has_los


def make_state(spec: dict) -> State:
    wizards = {}
    for name, pos in spec["wizards"].items():
        x, y = parse_coord(pos)
        wizards[name] = Wizard(name, x, y)
    enemies = []
    for eid, kind, pos, hp in spec["enemies"]:
        x, y = parse_coord(pos)
        enemies.append(Enemy(eid, kind, x, y, hp, hp))
    core = parse_coord(spec["core"])
    return State(
        wizards=wizards,
        enemies=tuple(enemies),
        walls=frozenset(parse_coord(p) for p in spec.get("walls", [])),
        rifts=frozenset(parse_coord(p) for p in spec.get("rifts", [])),
        core=core,
        core_hp=spec["core_hp"],
        core_max=spec["core_hp"],
        ward=None,
        turn=1,
        squad=tuple(spec["wizards"].keys()),
    )


def ghost_preview(state: State) -> tuple[list[str], int]:
    """Simulate the full enemy phase on a clone of the current board.

    Returns (one description per enemy action in resolution order, total Core damage).
    This is what the game's intent overlay displays.
    """
    # Simulate the enemy phase step by step to capture the exact action per enemy.
    sim2 = state.clone()
    sim2.log = []
    start_hp = state.core_hp
    lines = []
    order = sorted(
        list(sim2.enemies),
        key=lambda e: (ENEMY_ORDER[e.kind], -e.y, e.x, e.eid),
    )
    for e0 in order:
        if sim2.won or sim2.lost:
            break
        e = sim2.enemy(e0.eid)
        if e is None:
            continue
        if e.kind == "Spitter":
            if _spitter_has_los(sim2, e):
                sim2.core_hp = max(0, sim2.core_hp - 1)
                lines.append(f"{e.eid} Spitter at {coord(e.x, e.y)}: SPIT Core -1")
            else:
                lines.append(f"{e.eid} Spitter at {coord(e.x, e.y)}: BLOCKED (no LOS)")
        else:
            cx, cy = sim2.core
            if manhattan((e.x, e.y), (cx, cy)) == 1:
                dmg = 2 if e.kind == "Brute" else 1
                sim2.core_hp = max(0, sim2.core_hp - dmg)
                lines.append(f"{e.eid} {e.kind} at {coord(e.x, e.y)}: SMASH Core -{dmg}")
            else:
                dx = (cx > e.x) - (cx < e.x)
                dy = (cy > e.y) - (cy < e.y)
                cands = []
                if dx:
                    cands.append((e.x + dx, e.y))
                if dy:
                    cands.append((e.x, e.y + dy))
                moved = False
                for nx, ny in cands:
                    if not sim2.blocked_for_enemy_step(nx, ny):
                        idx = next(i for i, x in enumerate(sim2.enemies) if x.eid == e.eid)
                        sim2.enemies = sim2.enemies[:idx] + (replace(e, x=nx, y=ny),) + sim2.enemies[idx + 1:]
                        lines.append(f"{e.eid} {e.kind} at {coord(e.x, e.y)}: MOVE to {coord(nx, ny)}")
                        moved = True
                        break
                if not moved:
                    lines.append(f"{e.eid} {e.kind} at {coord(e.x, e.y)}: STUCK")
        sim2.check_end()
    return lines, start_hp - sim2.core_hp


def preview_intents(state: State) -> list[str]:
    """Ghost-preview intents (exact full enemy-phase simulation)."""
    return ghost_preview(state)[0]


def apply_action(state: State, action: str) -> None:
    """Actions:
    M <wizard> <tile>
    B <wizard> <enemy>            (Bolt)
    G <wizard> <enemy> <N|E|S|W>  (Gale)
    X <wizard> <unit>             (Swap; unit = wizard name or enemy id)
    W <wizard> <tile>             (Ward)
    E                              end turn
    """
    parts = action.split()
    if parts[0] == "M":
        do_move(state, parts[1], parse_coord(parts[2]))
    elif parts[0] == "B":
        do_cast(state, parts[1], "Bolt", target=parts[2])
    elif parts[0] == "G":
        do_cast(state, parts[1], "Gale", target=parts[2], dir=parts[3])
    elif parts[0] == "X":
        do_cast(state, parts[1], "Swap", target=parts[2])
    elif parts[0] == "W":
        do_cast(state, parts[1], "Ward", dest=parse_coord(parts[2]))
    elif parts[0] == "E":
        enemy_phase(state)
    else:
        raise ValueError(action)


def run_walkthrough(spec: dict, actions: list[str], verbose: bool = True) -> State:
    s = make_state(spec)
    if verbose:
        print("=" * 70)
        print(spec["name"])
        print(pretty(s))
        print("Intents:", "; ".join(preview_intents(s)))
    for a in actions:
        if verbose:
            print(f"> {a}")
        apply_action(s, a)
        if s.won or s.lost:
            if verbose:
                print(f"  [{('WIN' if s.won else 'LOSE')} at end of action]")
            break
    if verbose:
        print("-" * 70)
        for line in s.log:
            print(line)
        print(pretty(s))
        print(f"Result: {'WIN' if s.won else 'LOSE' if s.lost else 'ONGOING'} | turn={s.turn} core={s.core_hp}/{s.core_max} enemies={len(s.enemies)}")
    return s
