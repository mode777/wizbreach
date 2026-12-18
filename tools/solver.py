#!/usr/bin/env python3
"""Breadth-first solver over player turns for WIZBREACH levels."""
from __future__ import annotations
import sys, time, copy
from collections import deque
from sim import State, Wizard, Enemy, coord, parse_coord, manhattan, DIRS, reachable_tiles, do_move, do_cast, enemy_phase, SPELLS
from levels import make_state


def key_of(s: State):
    ws = tuple(sorted((n, w.x, w.y, w.moved, w.cast) for n, w in s.wizards.items()))
    es = tuple(sorted((e.eid, e.kind, e.x, e.y, e.hp) for e in s.enemies))
    return (ws, es, s.ward, s.core_hp, s.turn, s.won, s.lost)


def apply_quiet(s: State, action: tuple) -> State:
    ns = s.clone()
    ns.log = []
    kind = action[0]
    if kind == "M":
        do_move(ns, action[1], action[2])
    elif kind == "B":
        do_cast(ns, action[1], "Bolt", target=action[2])
    elif kind == "G":
        do_cast(ns, action[1], "Gale", target=action[2], dir=action[3])
    elif kind == "X":
        do_cast(ns, action[1], "Swap", target=action[2])
    elif kind == "W":
        do_cast(ns, action[1], "Ward", dest=action[2])
    else:
        raise ValueError(action)
    ns.log = []
    return ns


def gen_actions(s: State, blocked_spells=frozenset()):
    """Yield possible micro-actions for wizards that still have budgets."""
    acts = []
    enemies = list(s.enemies)
    for name, w in s.wizards.items():
        pos = (w.x, w.y)
        if not w.moved:
            dist = reachable_tiles(s, w)
            for (x, y), d in dist.items():
                if d > 0:
                    acts.append(("M", name, (x, y)))
        if not w.cast:
            allowed = [sp for sp in SPELLS[name] if sp not in blocked_spells]
            if "Bolt" in allowed:
                for e in enemies:
                    if manhattan(pos, (e.x, e.y)) <= 3:
                        acts.append(("B", name, e.eid))
            if "Gale" in allowed:
                for e in enemies:
                    if manhattan(pos, (e.x, e.y)) <= 3:
                        for d in DIRS:
                            acts.append(("G", name, e.eid, d))
            if "Swap" in allowed:
                for other, ow in s.wizards.items():
                    if other != name and other in s.squad and manhattan(pos, (ow.x, ow.y)) <= 3:
                        acts.append(("X", name, other))
                for e in enemies:
                    if manhattan(pos, (e.x, e.y)) <= 3:
                        acts.append(("X", name, e.eid))
            if "Ward" in allowed:
                for x in range(1, 6):
                    for y in range(1, 6):
                        if manhattan(pos, (x, y)) > 3:
                            continue
                        if (x, y) in s.walls or (x, y) in s.rifts or (x, y) == s.core or (x, y) == s.ward:
                            continue
                        if s.unit_positions().get((x, y)) is not None:
                            continue
                        acts.append(("W", name, (x, y)))
    return acts


def fmt_action(a):
    if a[0] == "M":
        return f"M {a[1]} {coord(*a[2])}"
    if a[0] == "B":
        return f"B {a[1]} {a[2]}"
    if a[0] == "G":
        return f"G {a[1]} {a[2]} {a[3]}"
    if a[0] == "X":
        return f"X {a[1]} {a[2]}"
    if a[0] == "W":
        return f"W {a[1]} {coord(*a[2])}"
    return str(a)


def solve(spec, max_turns=5, full_core=True, blocked_spells=frozenset(), max_states=400000, verbose=True):
    """Find a shortest win. Returns (turns, actions list) or None.
    actions include 'E' end-turn markers.
    full_core: only accept solutions where Core is at max HP at the win.
    """
    start = make_state(spec)
    t0 = time.time()
    # frontier maps key -> (state, path)
    frontier = {key_of(start): (start, [])}
    seen_global = set(frontier.keys())
    for turn in range(1, max_turns + 1):
        # closure of player micro-actions from all frontier states
        closure = {}  # key -> (state, path)
        q = deque()
        for k, (st, path) in frontier.items():
            closure[k] = (st, path)
            q.append(k)
        # Check if frontier itself already wins (not possible unless no enemies)
        expanded = 0
        while q:
            k = q.popleft()
            st, path = closure[k]
            if st.won or st.lost:
                continue
            if len(closure) > max_states:
                if verbose:
                    print(f"  [turn {turn}] closure cap hit at {len(closure)}")
                break
            for a in gen_actions(st, blocked_spells):
                ns = apply_quiet(st, a)
                if ns.lost:
                    continue
                nk = key_of(ns)
                if nk in closure:
                    continue
                npath = path + [a]
                closure[nk] = (ns, npath)
                if ns.won:
                    if (not full_core) or ns.core_hp == ns.core_max:
                        if verbose:
                            print(f"  SOLVED in {turn} turn(s), {len(closure)} closure states, {time.time()-t0:.2f}s")
                        return turn, npath
                    continue
                q.append(nk)
            expanded += 1
        # end turn from every non-terminal closure state
        next_frontier = {}
        wins_other = False
        for k, (st, path) in closure.items():
            if st.won or st.lost:
                continue
            ns = st.clone()
            ns.log = []
            enemy_phase(ns)
            ns.log = []
            if ns.lost:
                continue
            if ns.won:
                if (not full_core) or ns.core_hp == ns.core_max:
                    if verbose:
                        print(f"  SOLVED in {turn} turn(s) [enemy phase?], {len(closure)} closure states, {time.time()-t0:.2f}s")
                    return turn, path + [("E",)]
                wins_other = True
                continue
            if full_core and ns.core_hp < ns.core_max:
                continue
            nk = key_of(ns)
            if nk not in next_frontier:
                next_frontier[nk] = (ns, path + [("E",)])
        if verbose:
            print(f"  turn {turn}: closure={len(closure)} expanded={expanded} next_frontier={len(next_frontier)} elapsed={time.time()-t0:.2f}s")
        frontier = next_frontier
        if not frontier:
            if verbose:
                print(f"  no frontier left (other non-full-core wins existed={wins_other})")
            return None
    return None


if __name__ == "__main__":
    L1 = dict(
        name="L1 First Spark", core="E1", core_hp=3,
        wizards={"Gust": "C1"},
        enemies=[("M1", "Mite", "D1", 1), ("M2", "Mite", "B2", 1), ("M3", "Mite", "B3", 1)],
        walls=["A5", "E5"], rifts=[],
    )
    res = solve(L1, max_turns=3)
    if res:
        print(res[0], [fmt_action(a) for a in res[1]])
