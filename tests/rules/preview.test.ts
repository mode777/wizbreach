import { describe, expect, it } from 'vitest';
import { applyAction } from '../../src/rules/engine';
import { preview } from '../../src/rules/preview';
import type { GameState } from '../../src/rules/types';
import { deepFreeze, makeState, tile } from './fixtures';

describe('exact ghost preview (AC6)', () => {
  it('does not mutate or depend on input state and is repeatable', () => {
    const state = deepFreeze(
      makeState({
        wizards: [{ name: 'Gust', tile: 'B2' }],
        enemies: [
          { id: 'B1', kind: 'Brute', tile: 'C4' },
          { id: 'S1', kind: 'Spitter', tile: 'E5' },
          { id: 'M1', kind: 'Mite', tile: 'B3' },
          { id: 'M2', kind: 'Mite', tile: 'D1' },
        ],
        core: 'E1',
        coreHp: 5,
        turn: 2,
      }),
    );
    const snapshot = JSON.stringify(state);
    const first = preview(state);
    const second = preview(state);
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(second).toEqual(first);
    expect(first.intents.map((intent) => intent.kind)).toEqual([
      'MOVE',
      'SPIT',
      'MOVE',
      'SMASH',
    ]);
    expect(first.totalCoreDamage).toBe(2);
    expect(first.coreHpAfter).toBe(3);
    expect(first.lethal).toBe(false);
    expect(first.events.length).toBeGreaterThan(0);
  });

  it('matches actual End Turn resolution exactly for state, events, and damage', () => {
    const state = makeState({
      wizards: [{ name: 'Bram', tile: 'B4' }],
      enemies: [
        { id: 'B1', kind: 'Brute', tile: 'C4' },
        { id: 'S1', kind: 'Spitter', tile: 'E5' },
        { id: 'M1', kind: 'Mite', tile: 'D2' },
      ],
      core: 'E1',
      coreHp: 5,
      turn: 1,
    });
    const ghost = preview(state);
    const actual = applyAction(state, { type: 'endTurn' });
    expect(actual.ok).toBe(true);
    if (!actual.ok) {
      return;
    }
    expect(ghost.finalState).toEqual(actual.state);
    expect(ghost.events).toEqual(actual.events);
    expect(ghost.totalCoreDamage).toBe(1);
    expect(ghost.finalState.coreHp).toBe(4);
  });

  it('reports a safe total of zero when no enemy will damage the Core', () => {
    const state = makeState({
      wizards: [{ name: 'Gust', tile: 'C3' }],
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'C4' }],
      core: 'E1',
      coreHp: 3,
    });
    const result = preview(state);
    expect(result.totalCoreDamage).toBe(0);
    expect(result.lethal).toBe(false);
    expect(result.intents).toEqual([
      { kind: 'BLOCKED', enemyId: 'S1', enemyKind: 'Spitter' },
    ]);
  });

  it('clamps overkill damage to remaining Core HP and stops descriptors at defeat', () => {
    const state = makeState({
      enemies: [
        { id: 'B1', kind: 'Brute', tile: 'D1' },
        { id: 'S1', kind: 'Spitter', tile: 'E5' },
      ],
      core: 'E1',
      coreHp: 1,
      turn: 4,
    });
    const result = preview(state);
    expect(result.intents).toEqual([
      {
        kind: 'SMASH',
        enemyId: 'B1',
        enemyKind: 'Brute',
        damage: 2,
      },
    ]);
    expect(result.events).toContainEqual({
      type: 'coreDamaged',
      enemyId: 'B1',
      amount: 1,
      nominal: 2,
      hpBefore: 1,
      hpAfter: 0,
    });
    expect(result.totalCoreDamage).toBe(1);
    expect(result.coreHpAfter).toBe(0);
    expect(result.lethal).toBe(true);
    expect(result.finalState.lost).toBe(true);
    expect(result.finalState.turn).toBe(4);
    expect(result.finalState.ward).toBeNull();
    expect(result.intents.some((intent) => intent.enemyId === 'S1')).toBe(false);
    expect(tile('E1')).toEqual({ x: 5, y: 1 });
  });

  it('reports zero damage and no intents for an already-terminal state', () => {
    const state: GameState = makeState({
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D1' }],
      core: 'E1',
      won: true,
    });
    const result = preview(state);
    expect(result.intents).toEqual([]);
    expect(result.totalCoreDamage).toBe(0);
    expect(result.finalState).toBe(state);
  });
});
