import { describe, expect, it } from 'vitest';
import { applyAction, endTurn } from '../../src/rules/engine';
import type { Action, GameState } from '../../src/rules/types';
import { deepFreeze, makeState, tile } from './fixtures';

function apply(state: GameState, action: Action): GameState {
  const result = applyAction(state, action);
  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.state;
}

describe('player action budgets and turn flow (T2, T9)', () => {
  it('allows one Move and one Cast per wizard in either order and interleaves wizards', () => {
    const start = makeState({
      wizards: [
        { name: 'Gust', tile: 'B2' },
        { name: 'Slipp', tile: 'A1' },
        { name: 'Bram', tile: 'C1' },
      ],
      enemies: [{ id: 'B1', kind: 'Brute', tile: 'C3' }],
      core: 'E5',
    });

    let state = apply(start, {
      type: 'bolt',
      wizard: 'Gust',
      target: 'B1',
    });
    expect(state.wizards.Gust).toMatchObject({ cast: true, moved: false });
    state = apply(state, { type: 'move', wizard: 'Gust', to: tile('C2') });
    expect(state.wizards.Gust).toMatchObject({
      x: 3,
      y: 2,
      moved: true,
      cast: true,
    });

    state = apply(state, { type: 'move', wizard: 'Bram', to: tile('D1') });
    state = apply(state, { type: 'move', wizard: 'Slipp', to: tile('B1') });
    state = apply(state, { type: 'bolt', wizard: 'Slipp', target: 'B1' });
    state = apply(state, { type: 'bolt', wizard: 'Bram', target: 'B1' });

    expect(state.enemies[0]?.hp).toBe(1);
    expect(state.won).toBe(false);
    expect(state.lost).toBe(false);
    for (const name of ['Gust', 'Slipp', 'Bram']) {
      expect(state.wizards[name]).toMatchObject({ moved: true, cast: true });
    }

    expect(applyAction(state, { type: 'move', wizard: 'Gust', to: tile('B3') })).toMatchObject({
      ok: false,
      code: 'already-moved',
    });
    expect(applyAction(state, { type: 'bolt', wizard: 'Slipp', target: 'B1' })).toMatchObject({
      ok: false,
      code: 'already-cast',
    });
  });

  it('rejects zero-step and unreachable Moves and illegal casts atomically', () => {
    const state = deepFreeze(
      makeState({
        wizards: [
          { name: 'Gust', tile: 'B2' },
          { name: 'Bram', tile: 'E4' },
        ],
        enemies: [{ id: 'M1', kind: 'Mite', tile: 'C4' }],
        walls: ['C2'],
        core: 'E1',
      }),
    );
    const before = JSON.stringify(state);

    for (const action of [
      { type: 'move', wizard: 'Gust', to: tile('B2') },
      { type: 'move', wizard: 'Gust', to: tile('D2') },
      { type: 'move', wizard: 'Gust', to: tile('C2') },
      { type: 'gale', wizard: 'Bram', target: 'M1', direction: 'N' },
      { type: 'ward', wizard: 'Bram', tile: tile('E1') },
      { type: 'swap', wizard: 'Gust', target: 'M1' },
      { type: 'bolt', wizard: 'Gust', target: 'M9' },
    ] satisfies Action[]) {
      const result = applyAction(state, action);
      expect(result.ok).toBe(false);
      expect(result.state).toBe(state);
      expect(result.events).toEqual([]);
    }
    expect(JSON.stringify(state)).toBe(before);
  });

  it('advances the turn, refreshes budgets, and expires Ward at the next player turn start', () => {
    const state = makeState({
      wizards: [{ name: 'Bram', tile: 'B2', moved: true, cast: true }],
      enemies: [
        { id: 'S1', kind: 'Spitter', tile: 'E5' },
        { id: 'M1', kind: 'Mite', tile: 'D1' },
      ],
      core: 'E1',
      coreHp: 4,
      ward: 'E4',
      turn: 1,
    });

    const result = applyAction(state, { type: 'endTurn' });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.state.turn).toBe(2);
    expect(result.state.ward).toBeNull();
    expect(result.state.wizards.Bram).toMatchObject({ moved: false, cast: false });
    expect(result.state.coreHp).toBe(3);
    expect(result.state.lost).toBe(false);

    const blocked = result.events.findIndex(
      (event) => event.type === 'enemyBlocked' && event.enemyId === 'S1',
    );
    const expiry = result.events.findIndex(
      (event) => event.type === 'wardRemoved' && event.reason === 'expiry',
    );
    expect(blocked).toBeGreaterThanOrEqual(0);
    expect(expiry).toBeGreaterThan(blocked);
    expect(result.events.some((event) => event.type === 'turnStarted' && event.turn === 2)).toBe(
      true,
    );
  });

  it('stops mid-phase on defeat without refreshing, advancing the turn, or expiring Ward', () => {
    const state = makeState({
      wizards: [{ name: 'Bram', tile: 'B2', moved: true, cast: true }],
      enemies: [
        { id: 'B1', kind: 'Brute', tile: 'D1' },
        { id: 'S1', kind: 'Spitter', tile: 'E5' },
      ],
      core: 'E1',
      coreHp: 1,
      ward: 'E4',
      turn: 3,
    });
    const result = endTurn(state);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.state.lost).toBe(true);
    expect(result.state.won).toBe(false);
    expect(result.state.turn).toBe(3);
    expect(result.state.ward).toEqual(tile('E4'));
    expect(result.state.wizards.Bram).toMatchObject({ moved: true, cast: true });
    expect(
      result.events.some(
        (event) => event.type === 'enemySpit' || event.type === 'enemyBlocked',
      ),
    ).toBe(false);
  });

  it('ends play immediately on victory and rejects further actions and End Turn', () => {
    const state = makeState({
      wizards: [
        { name: 'Gust', tile: 'C1' },
        { name: 'Bram', tile: 'A5' },
      ],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D1' }],
      core: 'E5',
    });
    const won = apply(state, { type: 'bolt', wizard: 'Gust', target: 'M1' });
    expect(won.won).toBe(true);
    expect(won.enemies).toHaveLength(0);

    for (const action of [
      { type: 'move', wizard: 'Bram', to: tile('A4') },
      { type: 'bolt', wizard: 'Bram', target: 'M1' },
      { type: 'endTurn' },
    ] satisfies Action[]) {
      const rejected = applyAction(won, action);
      expect(rejected).toMatchObject({ ok: false, code: 'game-over' });
      expect(rejected.state).toBe(won);
      expect(rejected.events).toEqual([]);
    }

    const lost = makeState({
      wizards: [{ name: 'Gust', tile: 'C1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D1' }],
      core: 'E5',
      coreHp: 0,
      lost: true,
    });
    expect(applyAction(lost, { type: 'endTurn' })).toMatchObject({
      ok: false,
      code: 'game-over',
    });
    expect(
      applyAction(lost, { type: 'move', wizard: 'Gust', to: tile('C2') }),
    ).toMatchObject({ ok: false, code: 'game-over' });
  });
});
