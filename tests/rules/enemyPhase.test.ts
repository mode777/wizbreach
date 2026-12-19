import { describe, expect, it } from 'vitest';
import {
  enemyActionOrder,
  resolveEnemyPhase,
  spitterHasLineOfSight,
} from '../../src/rules/enemyPhase';
import { makeState, tile } from './fixtures';

describe('enemy phase ordering and sequential resolution (T7)', () => {
  it('resolves Brutes, Spitters, then Mites with y-desc and x-asc tie-breaks', () => {
    const state = makeState({
      enemies: [
        { id: 'M_lo', kind: 'Mite', tile: 'B2' },
        { id: 'M_hi', kind: 'Mite', tile: 'B3' },
        { id: 'S_lo', kind: 'Spitter', tile: 'A1' },
        { id: 'S_hi', kind: 'Spitter', tile: 'E5' },
        { id: 'B_lo', kind: 'Brute', tile: 'C2' },
        { id: 'B_hi', kind: 'Brute', tile: 'D4' },
      ],
      core: 'E1',
      coreHp: 10,
    });

    const order = enemyActionOrder(state.enemies).map((enemy) => enemy.id);
    expect(order).toEqual(['B_hi', 'B_lo', 'S_hi', 'S_lo', 'M_hi', 'M_lo']);

    const result = resolveEnemyPhase(state);
    expect(result.intents.map((intent) => [intent.enemyId, intent.kind])).toEqual([
      ['B_hi', 'MOVE'],
      ['B_lo', 'MOVE'],
      ['S_hi', 'SPIT'],
      ['S_lo', 'SPIT'],
      ['M_hi', 'MOVE'],
      ['M_lo', 'MOVE'],
    ]);
    expect(result.intents[0]).toMatchObject({
      kind: 'MOVE',
      from: tile('D4'),
      to: tile('E4'),
    });
    expect(result.intents[1]).toMatchObject({
      kind: 'MOVE',
      from: tile('C2'),
      to: tile('D2'),
    });
    expect(result.intents[4]).toMatchObject({
      kind: 'MOVE',
      from: tile('B3'),
      to: tile('C3'),
    });
    // M_lo's horizontal target C2 was vacated by B_lo earlier in the phase.
    expect(result.intents[5]).toMatchObject({
      kind: 'MOVE',
      from: tile('B2'),
      to: tile('C2'),
    });
    expect(result.totalCoreDamage).toBe(2);
    expect(result.state.coreHp).toBe(8);
    expect(result.state.turn).toBe(2);
    expect(result.state.enemies.find((enemy) => enemy.id === 'B_hi')).toMatchObject({
      x: 5,
      y: 4,
    });
    expect(result.state.enemies.find((enemy) => enemy.id === 'M_lo')).toMatchObject({
      x: 3,
      y: 2,
    });
  });

  it('breaks same-type ties by higher y first and then lower x first', () => {
    const state = makeState({
      enemies: [
        { id: 'M_right', kind: 'Mite', tile: 'D2' },
        { id: 'M_left', kind: 'Mite', tile: 'B2' },
        { id: 'M_top', kind: 'Mite', tile: 'B4' },
      ],
      core: 'E5',
    });
    expect(enemyActionOrder(state.enemies).map((enemy) => enemy.id)).toEqual([
      'M_top',
      'M_left',
      'M_right',
    ]);
  });

  it('tries H first, then V, and stays put when both are blocked', () => {
    const hFirst = makeState({
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'B2' }],
      core: 'E1',
    });
    expect(resolveEnemyPhase(hFirst).intents[0]).toMatchObject({
      kind: 'MOVE',
      from: tile('B2'),
      to: tile('C2'),
    });

    const vFallback = makeState({
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'B2' }],
      walls: ['C2'],
      core: 'E1',
    });
    expect(resolveEnemyPhase(vFallback).intents[0]).toMatchObject({
      kind: 'MOVE',
      from: tile('B2'),
      to: tile('B1'),
    });

    const stuck = makeState({
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'B2' }],
      walls: ['C2', 'B1'],
      core: 'E1',
    });
    const stuckResult = resolveEnemyPhase(stuck);
    expect(stuckResult.intents[0]).toEqual({
      kind: 'STUCK',
      enemyId: 'M1',
      enemyKind: 'Mite',
    });
    expect(stuckResult.state.enemies[0]).toMatchObject({ x: 2, y: 2 });
  });

  it('attacks at start when adjacent, deals Mite 1 and Brute 2, and never attacks after moving', () => {
    const miteAdjacent = makeState({
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D1' }],
      core: 'E1',
      coreHp: 4,
    });
    const miteResult = resolveEnemyPhase(miteAdjacent);
    expect(miteResult.intents[0]).toEqual({
      kind: 'SMASH',
      enemyId: 'M1',
      enemyKind: 'Mite',
      damage: 1,
    });
    expect(miteResult.totalCoreDamage).toBe(1);
    expect(miteResult.state.coreHp).toBe(3);
    expect(miteResult.state.enemies[0]).toMatchObject({ x: 4, y: 1 });

    const bruteAdjacent = makeState({
      enemies: [{ id: 'B1', kind: 'Brute', tile: 'D1' }],
      core: 'E1',
      coreHp: 4,
    });
    const bruteResult = resolveEnemyPhase(bruteAdjacent);
    expect(bruteResult.intents[0]).toEqual({
      kind: 'SMASH',
      enemyId: 'B1',
      enemyKind: 'Brute',
      damage: 2,
    });
    expect(bruteResult.totalCoreDamage).toBe(2);
    expect(bruteResult.state.coreHp).toBe(2);

    const movesWithoutAttacking = makeState({
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'C1' }],
      core: 'E1',
      coreHp: 4,
    });
    const moveResult = resolveEnemyPhase(movesWithoutAttacking);
    expect(moveResult.intents[0]).toEqual({
      kind: 'MOVE',
      enemyId: 'M1',
      enemyKind: 'Mite',
      from: tile('C1'),
      to: tile('D1'),
    });
    expect(moveResult.totalCoreDamage).toBe(0);
    expect(moveResult.state.coreHp).toBe(4);
  });

  it('an earlier enemy occupying a tile changes a later enemy path sequentially', () => {
    const state = makeState({
      enemies: [
        { id: 'B1', kind: 'Brute', tile: 'C4' },
        { id: 'M1', kind: 'Mite', tile: 'B3' },
      ],
      walls: ['D4'],
      core: 'E1',
    });
    const result = resolveEnemyPhase(state);
    expect(result.intents[0]).toMatchObject({
      kind: 'MOVE',
      enemyId: 'B1',
      from: tile('C4'),
      to: tile('C3'),
    });
    expect(result.intents[1]).toMatchObject({
      kind: 'MOVE',
      enemyId: 'M1',
      from: tile('B3'),
      to: tile('B2'),
    });
  });
});

describe('Spitter line of sight (T8)', () => {
  it('requires alignment and ignores Rifts and all other enemies', () => {
    const aligned = makeState({
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'E5' }],
      core: 'E1',
    });
    const spitter = aligned.enemies[0]!;
    expect(spitterHasLineOfSight(aligned, spitter)).toBe(true);

    const unaligned = makeState({
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'D4' }],
      core: 'E1',
    });
    expect(spitterHasLineOfSight(unaligned, unaligned.enemies[0]!)).toBe(false);

    const withRift = makeState({
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'E5' }],
      rifts: ['E3'],
      core: 'E1',
    });
    expect(spitterHasLineOfSight(withRift, withRift.enemies[0]!)).toBe(true);

    for (const blocker of [
      { id: 'M1', kind: 'Mite' as const, tile: 'E3' },
      { id: 'B1', kind: 'Brute' as const, tile: 'E3' },
      { id: 'S2', kind: 'Spitter' as const, tile: 'E3' },
    ]) {
      const state = makeState({
        enemies: [
          { id: 'S1', kind: 'Spitter', tile: 'E5' },
          blocker,
        ],
        core: 'E1',
      });
      expect(spitterHasLineOfSight(state, state.enemies[0]!)).toBe(true);
    }
  });

  it('is blocked by permanent Walls, Wards, and wizards', () => {
    const wall = makeState({
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'E5' }],
      walls: ['E3'],
      core: 'E1',
    });
    expect(spitterHasLineOfSight(wall, wall.enemies[0]!)).toBe(false);

    const ward = makeState({
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'E5' }],
      ward: 'E3',
      core: 'E1',
    });
    expect(spitterHasLineOfSight(ward, ward.enemies[0]!)).toBe(false);

    const wizard = makeState({
      wizards: [{ name: 'Gust', tile: 'E3' }],
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'E5' }],
      core: 'E1',
    });
    expect(spitterHasLineOfSight(wizard, wizard.enemies[0]!)).toBe(false);
  });

  it('uses the board at the moment the Spitter acts and stops on lethal Core damage', () => {
    const state = makeState({
      enemies: [
        { id: 'B1', kind: 'Brute', tile: 'D3' },
        { id: 'S1', kind: 'Spitter', tile: 'E5' },
        { id: 'M1', kind: 'Mite', tile: 'D1' },
      ],
      core: 'E1',
      coreHp: 1,
    });
    const result = resolveEnemyPhase(state);
    // Brute moves into E3 before the Spitter acts; enemies do not block LOS.
    expect(result.intents).toHaveLength(2);
    expect(result.intents[0]).toMatchObject({
      kind: 'MOVE',
      enemyId: 'B1',
      to: tile('E3'),
    });
    expect(result.intents[1]).toEqual({
      kind: 'SPIT',
      enemyId: 'S1',
      enemyKind: 'Spitter',
      damage: 1,
    });
    expect(result.state.lost).toBe(true);
    expect(result.state.coreHp).toBe(0);
    // The Mite never acts and no next player turn starts.
    expect(result.intents.some((intent) => intent.enemyId === 'M1')).toBe(false);
    expect(result.state.turn).toBe(1);
  });

  it('marks unaligned Spitters as BLOCKED and does not move them', () => {
    const state = makeState({
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'C4' }],
      core: 'E1',
      coreHp: 3,
    });
    const result = resolveEnemyPhase(state);
    expect(result.intents[0]).toEqual({
      kind: 'BLOCKED',
      enemyId: 'S1',
      enemyKind: 'Spitter',
    });
    expect(result.totalCoreDamage).toBe(0);
    expect(result.state.coreHp).toBe(3);
    expect(result.state.enemies[0]).toMatchObject({ x: 3, y: 4 });
  });
});

describe('enemy phase terminal and next-turn behavior (T9)', () => {
  it('stops remaining enemies on defeat without expiring Ward or starting the next turn', () => {
    const state = makeState({
      wizards: [{ name: 'Bram', tile: 'B2' }],
      enemies: [
        { id: 'B1', kind: 'Brute', tile: 'D1' },
        { id: 'S1', kind: 'Spitter', tile: 'E5' },
      ],
      core: 'E1',
      coreHp: 1,
      ward: 'E4',
      turn: 3,
    });
    const result = resolveEnemyPhase(state);
    expect(result.intents).toHaveLength(1);
    expect(result.intents[0]).toMatchObject({ kind: 'SMASH', enemyId: 'B1' });
    expect(result.state.lost).toBe(true);
    expect(result.state.turn).toBe(3);
    expect(result.state.ward).toEqual(tile('E4'));
    expect(
      result.events.some(
        (event) => event.type === 'wardRemoved' && event.reason === 'expiry',
      ),
    ).toBe(false);
  });
});
