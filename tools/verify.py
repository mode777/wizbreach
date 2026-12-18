#!/usr/bin/env python3
"""Verify all five reference walkthroughs and print a compact proof transcript."""
from __future__ import annotations
from levels import make_state, preview_intents, run_walkthrough, apply_action, ghost_preview
from levels_data import LEVELS
from sim import pretty, coord


def check_level(spec, verbose=True):
    s = make_state(spec)
    if verbose:
        print("=" * 78)
        print(f"{spec['id']} — {spec['name']} (Par {spec['par']}, Core {spec['core_hp']})")
        print(pretty(s))
        intents, dmg = ghost_preview(s)
        print("Start-of-turn ghost preview:")
        for x in intents:
            print("  ", x)
        print(f"  Predicted Core damage if End Turn: {dmg}")
    turn = 1
    for a in spec["walkthrough"]:
        if verbose:
            print(f"  T{turn} > {a}")
        was_end = a == "E"
        apply_action(s, a)
        if s.won or s.lost:
            break
        if was_end:
            turn += 1
            if verbose:
                # print board after enemy phase
                print(pretty(s))
                intents, dmg = ghost_preview(s)
                print(f"Start of turn {turn} ghost preview:")
                for x in intents:
                    print("  ", x)
                print(f"  Predicted Core damage if End Turn: {dmg}")
    ok = s.won and s.core_hp == s.core_max and s.turn <= spec["par"]
    if verbose:
        print(f"RESULT: won={s.won} lost={s.lost} turn={s.turn} (par {spec['par']}) core={s.core_hp}/{s.core_max} enemies_left={len(s.enemies)} => {'PASS 3-STAR' if ok else 'FAIL'}")
        if not s.won:
            for line in s.log:
                print(line)
    return ok, s


if __name__ == "__main__":
    all_ok = True
    for spec in LEVELS:
        ok, _ = check_level(spec, verbose=True)
        all_ok &= ok
    print("=" * 78)
    print("ALL PASS" if all_ok else "SOME FAILED")
