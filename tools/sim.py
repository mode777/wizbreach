#!/usr/bin/env python3
"""Reference rules engine for WIZBREACH (5x5 vertical slice).

Coordinates: x=1..5 (A..E), y=1..5 (bottom..top).
"""
from __future__ import annotations
from dataclasses import dataclass, field, replace
from typing import Optional
import copy

DIRS = {"N": (0, 1), "E": (1, 0), "S": (0, -1), "W": (-1, 0)}
WIZARD_ORDER = ["Gust", "Slipp", "Bram"]
SPELLS = {
    "Gust": ("Bolt", "Gale"),
    "Slipp": ("Bolt", "Swap"),
    "Bram": ("Bolt", "Ward"),
}
ENEMY_ORDER = {"Brute": 0, "Spitter": 1, "Mite": 2}


def coord(x: int, y: int) -> str:
    if not (1 <= x <= 5 and 1 <= y <= 5):
        return f"off-board({x},{y})"
    return "ABCDE"[x - 1] + str(y)


def parse_coord(s: str) -> tuple[int, int]:
    return ("ABCDE".index(s[0]) + 1, int(s[1]))


@dataclass(frozen=True)
class Wizard:
    name: str
    x: int
    y: int
    moved: bool = False
    cast: bool = False


@dataclass(frozen=True)
class Enemy:
    eid: str
    kind: str
    x: int
    y: int
    hp: int
    max_hp: int


@dataclass
class State:
    wizards: dict[str, Wizard]
    enemies: tuple[Enemy, ...]
    walls: frozenset[tuple[int, int]]
    rifts: frozenset[tuple[int, int]]
    core: tuple[int, int]
    core_hp: int
    core_max: int
    ward: Optional[tuple[int, int]]
    turn: int
    squad: tuple[str, ...]
    won: bool = False
    lost: bool = False
    log: list[str] = field(default_factory=list)

    def clone(self) -> "State":
        return copy.deepcopy(self)

    def enemy(self, eid: str) -> Optional[Enemy]:
        for e in self.enemies:
            if e.eid == eid:
                return e
        return None

    def unit_positions(self) -> dict[tuple[int, int], str]:
        out = {}
        for w in self.wizards.values():
            out[(w.x, w.y)] = "W:" + w.name
        for e in self.enemies:
            out[(e.x, e.y)] = "E:" + e.eid
        return out

    def in_bounds(self, x: int, y: int) -> bool:
        return 1 <= x <= 5 and 1 <= y <= 5

    def blocked_for_wizard_move(self, x: int, y: int) -> bool:
        if not self.in_bounds(x, y):
            return True
        if (x, y) in self.walls or (x, y) == self.ward or (x, y) in self.rifts:
            return True
        if (x, y) == self.core:
            return True
        return (x, y) in self.unit_positions()

    def blocked_for_enemy_step(self, x: int, y: int) -> bool:
        if not self.in_bounds(x, y):
            return True
        if (x, y) in self.walls or (x, y) == self.ward or (x, y) in self.rifts:
            return True
        if (x, y) == self.core:
            return True
        return (x, y) in self.unit_positions()

    def damage_enemy(self, eid: str, amount: int, reason: str = "") -> None:
        new = []
        for e in self.enemies:
            if e.eid == eid:
                hp = e.hp - amount
                if hp <= 0:
                    self.log.append(f"    {eid} ({e.kind}) dies{(' — ' + reason) if reason else ''}.")
                else:
                    self.log.append(f"    {eid} ({e.kind}) takes {amount}, now {hp} HP{(' — ' + reason) if reason else ''}.")
                    new.append(replace(e, hp=hp))
            else:
                new.append(e)
        self.enemies = tuple(new)
        self.check_end()

    def check_end(self) -> None:
        if self.core_hp <= 0:
            self.lost = True
        elif not self.enemies:
            self.won = True


def manhattan(a, b):
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def reachable_tiles(state: State, w: Wizard):
    """Tiles reachable by a single Move (up to 2 orthogonal steps). Includes current tile at dist 0."""
    start = (w.x, w.y)
    dist = {start: 0}
    frontier = [start]
    while frontier:
        nxt = []
        for x, y in frontier:
            d = dist[(x, y)]
            if d == 2:
                continue
            for dx, dy in DIRS.values():
                nx, ny = x + dx, y + dy
                if (nx, ny) in dist:
                    continue
                if state.blocked_for_wizard_move(nx, ny):
                    continue
                dist[(nx, ny)] = d + 1
                nxt.append((nx, ny))
        frontier = nxt
    return dist


def resolve_gale(state: State, actor: str, target_id: str, direction: str) -> None:
    e = state.enemy(target_id)
    assert e is not None, f"no target {target_id}"
    dx, dy = DIRS[direction]
    max_steps = 1 if e.kind == "Brute" else 2
    state.log.append(f"  {actor} casts Gale on {target_id} toward {direction} (max {max_steps}).")
    ex, ey = e.x, e.y
    for step in range(max_steps):
        nx, ny = ex + dx, ey + dy
        # Board edge and permanent walls are solid.
        if not state.in_bounds(nx, ny) or (nx, ny) in state.walls:
            state.log.append(f"    {target_id} hits {'the board edge' if not state.in_bounds(nx, ny) else 'a wall'} at {coord(nx, ny)}.")
            state.damage_enemy(target_id, 1, "collision")
            return
        # Ward wall: breaks and stops the target.
        if (nx, ny) == state.ward:
            state.log.append(f"    {target_id} smashes Bram's ward at {coord(nx, ny)}.")
            state.ward = None
            state.damage_enemy(target_id, 1, "ward collision")
            return
        # Rift: instant removal.
        if (nx, ny) in state.rifts:
            state.log.append(f"    {target_id} falls into the rift at {coord(nx, ny)}.")
            state.enemies = tuple(x for x in state.enemies if x.eid != target_id)
            state.check_end()
            return
        # Core: solid.
        if (nx, ny) == state.core:
            state.log.append(f"    {target_id} slams into the Ward Core at {coord(nx, ny)}.")
            state.damage_enemy(target_id, 1, "core collision")
            return
        occ = state.unit_positions().get((nx, ny))
        if occ is not None:
            # Friendly/enemy unit collision: target always takes 1; enemy colliding partner takes 1.
            if occ.startswith("E:"):
                other_id = occ[2:]
                other = state.enemy(other_id)
                state.log.append(f"    {target_id} collides with {other_id} at {coord(nx, ny)}.")
                # Apply simultaneously.
                dead_target = (state.enemy(target_id).hp - 1) <= 0
                dead_other = (other.hp - 1) <= 0
                new_enemies = []
                for x in state.enemies:
                    if x.eid == target_id:
                        nh = x.hp - 1
                        if nh > 0:
                            new_enemies.append(replace(x, hp=nh))
                        else:
                            state.log.append(f"    {target_id} ({x.kind}) dies — collision.")
                    elif x.eid == other_id:
                        nh = x.hp - 1
                        if nh > 0:
                            new_enemies.append(replace(x, hp=nh))
                        else:
                            state.log.append(f"    {other_id} ({x.kind}) dies — collision.")
                    else:
                        new_enemies.append(x)
                state.enemies = tuple(new_enemies)
                state.check_end()
            else:
                state.log.append(f"    {target_id} collides with {occ[2:]} at {coord(nx, ny)}.")
                state.damage_enemy(target_id, 1, "unit collision")
            return
        # Empty floor: move one step.
        idx = next(i for i, x in enumerate(state.enemies) if x.eid == target_id)
        state.enemies = state.enemies[:idx] + (replace(e, x=nx, y=ny),) + state.enemies[idx + 1:]
        ex, ey = nx, ny
        state.log.append(f"    {target_id} slides to {coord(nx, ny)}.")


def do_move(state: State, actor: str, dest: tuple[int, int]) -> None:
    w = state.wizards[actor]
    assert actor in state.squad, f"{actor} not in squad"
    assert not w.moved, f"{actor} already moved"
    dist = reachable_tiles(state, w)
    assert dest in dist, f"{coord(*dest)} not reachable by {actor} in one Move: {sorted(coord(*t) for t in dist)}"
    assert dist[dest] > 0
    state.wizards[actor] = replace(w, x=dest[0], y=dest[1], moved=True)
    state.log.append(f"  {actor} moves to {coord(*dest)}.")


def do_cast(state: State, actor: str, spell: str, **kw) -> None:
    w = state.wizards[actor]
    assert actor in state.squad, f"{actor} not in squad"
    assert not w.cast, f"{actor} already cast"
    assert spell in SPELLS[actor], f"{actor} cannot cast {spell}"
    pos = (w.x, w.y)
    if spell == "Bolt":
        tid = kw["target"]
        e = state.enemy(tid)
        assert e is not None, f"no enemy {tid}"
        assert manhattan(pos, (e.x, e.y)) <= 3, f"{tid} out of range ({manhattan(pos, (e.x, e.y))})"
        state.log.append(f"  {actor} casts Bolt at {tid} ({coord(e.x, e.y)}).")
        state.wizards[actor] = replace(w, cast=True)
        state.damage_enemy(tid, 1, "Bolt")
    elif spell == "Gale":
        tid = kw["target"]
        direction = kw["dir"]
        e = state.enemy(tid)
        assert e is not None, f"no enemy {tid}"
        assert direction in DIRS
        assert manhattan(pos, (e.x, e.y)) <= 3, f"{tid} out of range ({manhattan(pos, (e.x, e.y))})"
        state.wizards[actor] = replace(w, cast=True)
        resolve_gale(state, actor, tid, direction)
    elif spell == "Swap":
        tid = kw["target"]
        assert tid != actor, "cannot swap with self"
        if tid in state.wizards:
            assert tid in state.squad, f"ally {tid} not present"
            t = state.wizards[tid]
            assert manhattan(pos, (t.x, t.y)) <= 3, "ally out of range"
            state.log.append(f"  {actor} casts Swap with {tid} ({coord(t.x, t.y)}).")
            state.wizards[actor] = replace(w, x=t.x, y=t.y, cast=True)
            state.wizards[tid] = replace(t, x=pos[0], y=pos[1])
        else:
            e = state.enemy(tid)
            assert e is not None, f"no unit {tid}"
            assert manhattan(pos, (e.x, e.y)) <= 3, f"{tid} out of range"
            state.log.append(f"  {actor} casts Swap with {tid} ({coord(e.x, e.y)}).")
            state.wizards[actor] = replace(w, x=e.x, y=e.y, cast=True)
            idx = next(i for i, x in enumerate(state.enemies) if x.eid == tid)
            state.enemies = state.enemies[:idx] + (replace(e, x=pos[0], y=pos[1]),) + state.enemies[idx + 1:]
    elif spell == "Ward":
        dest = kw["dest"]
        assert dest != pos or True
        x, y = dest
        assert state.in_bounds(x, y), "ward out of bounds"
        assert manhattan(pos, dest) <= 3, f"ward tile out of range ({manhattan(pos, dest)})"
        assert (x, y) not in state.walls, "ward on wall"
        assert (x, y) not in state.rifts, "ward on rift"
        assert (x, y) != state.core, "ward on core"
        assert state.unit_positions().get((x, y)) is None, "ward on unit"
        assert (x, y) != state.ward, "ward already there"
        if state.ward is not None:
            state.log.append(f"  {actor} casts Ward at {coord(x, y)}; old ward at {coord(*state.ward)} fades.")
        else:
            state.log.append(f"  {actor} casts Ward at {coord(x, y)}.")
        state.wizards[actor] = replace(w, cast=True)
        state.ward = (x, y)
    else:
        raise AssertionError(spell)
    state.check_end()


def _spitter_has_los(state: State, e: Enemy) -> bool:
    cx, cy = state.core
    if not (e.x == cx or e.y == cy):
        return False
    dx = (cx > e.x) - (cx < e.x)
    dy = (cy > e.y) - (cy < e.y)
    x, y = e.x + dx, e.y + dy
    while (x, y) != (cx, cy):
        if (x, y) in state.walls or (x, y) == state.ward:
            return False
        occ = state.unit_positions().get((x, y))
        if occ is not None and occ.startswith("W:"):
            return False
        x += dx
        y += dy
    return True


def enemy_intent(state: State, e: Enemy) -> tuple[str, str]:
    """Return (kind, detail) for a single enemy evaluated against the current board."""
    if e.kind == "Spitter":
        if _spitter_has_los(state, e):
            return ("attack", "Core -1 (spit)")
        return ("none", "blocked")
    cx, cy = state.core
    if manhattan((e.x, e.y), (cx, cy)) == 1:
        dmg = 2 if e.kind == "Brute" else 1
        return ("attack", f"Core -{dmg}")
    dx = (cx > e.x) - (cx < e.x)
    dy = (cy > e.y) - (cy < e.y)
    cands = []
    if dx:
        cands.append((e.x + dx, e.y))
    if dy:
        cands.append((e.x, e.y + dy))
    for nx, ny in cands:
        if not state.blocked_for_enemy_step(nx, ny):
            return ("move", coord(nx, ny))
    return ("none", "stuck")


def enemy_phase(state: State) -> None:
    """Resolve all enemy actions sequentially on the post-player board.

    Order: Brute, Spitter, Mite; within same kind top-to-bottom then left-to-right.
    """
    state.log.append(f"  -- Enemy phase, turn {state.turn} --")
    order = sorted(
        list(state.enemies),
        key=lambda e: (ENEMY_ORDER[e.kind], -e.y, e.x, e.eid),
    )
    for e0 in order:
        if state.won or state.lost:
            break
        e = state.enemy(e0.eid)
        if e is None:
            continue
        if e.kind == "Spitter":
            if _spitter_has_los(state, e):
                state.core_hp = max(0, state.core_hp - 1)
                state.log.append(f"    {e.eid} (Spitter) spits at Core: Core -1 → {state.core_hp} HP.")
            else:
                state.log.append(f"    {e.eid} (Spitter) has no line of sight.")
        else:
            cx, cy = state.core
            if manhattan((e.x, e.y), (cx, cy)) == 1:
                dmg = 2 if e.kind == "Brute" else 1
                state.core_hp = max(0, state.core_hp - dmg)
                state.log.append(f"    {e.eid} ({e.kind}) attacks Core: Core -{dmg} → {state.core_hp} HP.")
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
                    if not state.blocked_for_enemy_step(nx, ny):
                        idx = next(i for i, x in enumerate(state.enemies) if x.eid == e.eid)
                        state.enemies = state.enemies[:idx] + (replace(e, x=nx, y=ny),) + state.enemies[idx + 1:]
                        state.log.append(f"    {e.eid} ({e.kind}) moves {coord(e.x, e.y)} → {coord(nx, ny)}.")
                        moved = True
                        break
                if not moved:
                    state.log.append(f"    {e.eid} ({e.kind}) is stuck.")
        state.check_end()
    if state.lost:
        return
    # Start of next player turn.
    state.turn += 1
    if state.ward is not None:
        state.log.append(f"  Bram's ward at {coord(*state.ward)} fades.")
        state.ward = None
    state.wizards = {n: replace(w, moved=False, cast=False) for n, w in state.wizards.items() if n in state.squad}


def pretty(state: State) -> str:
    lines = []
    units = state.unit_positions()
    for y in range(5, 0, -1):
        row = []
        for x in range(1, 6):
            if (x, y) in state.walls:
                ch = "###"
            elif (x, y) in state.rifts:
                ch = " ~~"
            elif (x, y) == state.core:
                ch = f" C{state.core_hp}"
            elif (x, y) == state.ward:
                ch = " WW"
            elif (x, y) in units:
                u = units[(x, y)]
                if u.startswith("W:"):
                    ch = " " + u[2][0] + u[2][-1]
                else:
                    e = state.enemy(u[2:])
                    ch = " " + e.kind[0] + e.eid[-1]
            else:
                ch = "  ."
            row.append(ch.rjust(3))
        lines.append(f"y={y} " + " ".join(row))
    lines.append("    " + "   ".join(" A  B  C  D  E"))
    return "\n".join(lines)
