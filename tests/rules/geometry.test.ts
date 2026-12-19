import { describe, expect, it } from 'vitest';
import {
  DIRECTION_DELTAS,
  areAdjacent,
  directionDelta,
  formatCoord,
  inBounds,
  manhattan,
  parseCoord,
  reachableTiles,
  sameCoord,
  tryParseCoord,
  unitAt,
} from '../../src/rules/geometry';
import { makeState, tile } from './fixtures';

describe('coordinates and distance (T1)', () => {
  it('parses and formats tiles A1..E5', () => {
    expect(parseCoord('C4')).toEqual({ x: 3, y: 4 });
    expect(parseCoord('A1')).toEqual({ x: 1, y: 1 });
    expect(parseCoord('E5')).toEqual({ x: 5, y: 5 });
    expect(parseCoord('b3')).toEqual({ x: 2, y: 3 });
    expect(formatCoord({ x: 3, y: 4 })).toBe('C4');
    expect(formatCoord({ x: 5, y: 1 })).toBe('E1');
    expect(tryParseCoord('F1')).toBeNull();
    expect(tryParseCoord('A6')).toBeNull();
    expect(tryParseCoord('')).toBeNull();
    expect(() => parseCoord('Z9')).toThrow();
  });

  it('checks bounds and computes Manhattan distance and adjacency', () => {
    expect(inBounds({ x: 1, y: 1 })).toBe(true);
    expect(inBounds({ x: 5, y: 5 })).toBe(true);
    expect(inBounds({ x: 0, y: 3 })).toBe(false);
    expect(inBounds({ x: 3, y: 6 })).toBe(false);
    expect(inBounds(2, 4)).toBe(true);
    expect(inBounds(2, 0)).toBe(false);

    expect(manhattan({ x: 1, y: 1 }, { x: 5, y: 5 })).toBe(8);
    expect(manhattan({ x: 2, y: 3 }, { x: 2, y: 4 })).toBe(1);
    expect(areAdjacent({ x: 2, y: 3 }, { x: 2, y: 4 })).toBe(true);
    expect(areAdjacent({ x: 2, y: 3 }, { x: 3, y: 4 })).toBe(false);
    expect(sameCoord(tile('C3'), { x: 3, y: 3 })).toBe(true);
    expect(sameCoord(tile('C3'), { x: 3, y: 4 })).toBe(false);
  });

  it('defines cardinal direction vectors', () => {
    expect(DIRECTION_DELTAS).toEqual({
      N: { x: 0, y: 1 },
      E: { x: 1, y: 0 },
      S: { x: 0, y: -1 },
      W: { x: -1, y: 0 },
    });
    expect(directionDelta('N')).toEqual({ x: 0, y: 1 });
    expect(directionDelta('E')).toEqual({ x: 1, y: 0 });
    expect(directionDelta('S')).toEqual({ x: 0, y: -1 });
    expect(directionDelta('W')).toEqual({ x: -1, y: 0 });
  });
});

describe('BFS move reachability (T1)', () => {
  it('reaches orthogonal tiles up to two steps and includes the start at distance 0', () => {
    const state = makeState({
      wizards: [{ name: 'Gust', tile: 'C3' }],
      core: 'E5',
    });
    const reachable = reachableTiles(state, 'Gust');
    expect(reachable.get('C3')).toBe(0);
    expect(reachable.get('C4')).toBe(1);
    expect(reachable.get('D3')).toBe(1);
    expect(reachable.get('C2')).toBe(1);
    expect(reachable.get('B3')).toBe(1);
    expect(reachable.get('C5')).toBe(2);
    expect(reachable.get('E3')).toBe(2);
    expect(reachable.get('A3')).toBe(2);
    expect(reachable.has('D5')).toBe(false);
    expect(reachable.has('E4')).toBe(false);
    expect(Math.max(...reachable.values())).toBe(2);
  });

  const blockerCases: Array<[string, () => ReturnType<typeof makeState>, string]> = [
    [
      'wall',
      () =>
        makeState({
          wizards: [{ name: 'Gust', tile: 'C3' }],
          walls: ['C4'],
          core: 'E5',
        }),
      'C4',
    ],
    [
      'Ward',
      () =>
        makeState({
          wizards: [{ name: 'Gust', tile: 'C3' }],
          ward: 'C4',
          core: 'E5',
        }),
      'C4',
    ],
    [
      'Rift',
      () =>
        makeState({
          wizards: [{ name: 'Gust', tile: 'C3' }],
          rifts: ['C4'],
          core: 'E5',
        }),
      'C4',
    ],
    [
      'Core',
      () =>
        makeState({
          wizards: [{ name: 'Gust', tile: 'C3' }],
          core: 'C4',
        }),
      'C4',
    ],
    [
      'wizard',
      () =>
        makeState({
          wizards: [
            { name: 'Gust', tile: 'C3' },
            { name: 'Slipp', tile: 'C4' },
          ],
          core: 'E5',
        }),
      'C4',
    ],
    [
      'enemy',
      () =>
        makeState({
          wizards: [{ name: 'Gust', tile: 'C3' }],
          enemies: [{ id: 'M1', kind: 'Mite', tile: 'C4' }],
          core: 'E5',
        }),
      'C4',
    ],
  ];

  it.each(blockerCases)('treats %s as both a destination blocker and a passthrough blocker', (_name, build, blockedTile) => {
    const state = build();
    const reachable = reachableTiles(state, 'Gust');
    expect(reachable.has(blockedTile)).toBe(false);
    expect(reachable.has('C5')).toBe(false);
    expect(reachable.has('D3')).toBe(true);
  });

  it('never passes through an ally or enemy to reach the far side', () => {
    const allies = makeState({
      wizards: [
        { name: 'Gust', tile: 'B1' },
        { name: 'Slipp', tile: 'C1' },
      ],
      core: 'E5',
    });
    const allyReach = reachableTiles(allies, 'Gust');
    expect(allyReach.has('C1')).toBe(false);
    expect(allyReach.has('D1')).toBe(false);

    const enemies = makeState({
      wizards: [{ name: 'Gust', tile: 'B1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'C1' }],
      core: 'E5',
    });
    const enemyReach = reachableTiles(enemies, 'Gust');
    expect(enemyReach.has('C1')).toBe(false);
    expect(enemyReach.has('D1')).toBe(false);
  });

  it('does not leave the board', () => {
    const state = makeState({
      wizards: [{ name: 'Gust', tile: 'A1' }],
      core: 'E5',
    });
    const reachable = reachableTiles(state, 'Gust');
    expect(reachable.get('B1')).toBe(1);
    expect(reachable.get('A2')).toBe(1);
    expect(reachable.get('C1')).toBe(2);
    expect(reachable.get('A3')).toBe(2);
    expect(reachable.get('B2')).toBe(2);
    expect(reachable.size).toBe(6);
    for (const key of reachable.keys()) {
      expect(tryParseCoord(key)).not.toBeNull();
    }
  });

  it('can start from a wizard state or coordinate and resolves occupants', () => {
    const state = makeState({
      wizards: [
        { name: 'Gust', tile: 'B2' },
        { name: 'Slipp', tile: 'D4' },
      ],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'B3' }],
      core: 'E1',
    });
    const reachable = reachableTiles(state, state.wizards.Gust!);
    expect(reachable.get('B1')).toBe(1);
    expect(reachable.has('B3')).toBe(false);
    expect(unitAt(state, tile('D4'))).toEqual({ kind: 'wizard', wizard: 'Slipp' });
    expect(unitAt(state, tile('B3'))).toEqual({
      kind: 'enemy',
      enemyId: 'M1',
      enemyKind: 'Mite',
    });
    expect(unitAt(state, tile('A1'))).toBeNull();
  });
});
