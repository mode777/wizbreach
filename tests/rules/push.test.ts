import { describe, expect, it } from 'vitest';
import { formatCoord } from '../../src/rules/geometry';
import { pushBudgetFor, resolvePush } from '../../src/rules/push';
import { castGale } from '../../src/rules/spells';
import type { EnemyState, GameState } from '../../src/rules/types';
import { makeState, tile } from './fixtures';

function enemy(state: GameState, id: string): EnemyState | undefined {
  return state.enemies.find((item) => item.id === id);
}

describe('Gale push resolution (T4)', () => {
  it('uses push budget 2 for Mites/Spitters and 1 for Brutes', () => {
    expect(pushBudgetFor('Mite')).toBe(2);
    expect(pushBudgetFor('Spitter')).toBe(2);
    expect(pushBudgetFor('Brute')).toBe(1);

    const mite = makeState({
      wizards: [{ name: 'Gust', tile: 'C1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'C2' }],
      core: 'E1',
    });
    const miteResult = castGale(mite, 'Gust', 'M1', 'N');
    expect(miteResult.ok).toBe(true);
    if (miteResult.ok) {
      expect(enemy(miteResult.state, 'M1')?.y).toBe(4);
    }

    const brute = makeState({
      wizards: [{ name: 'Gust', tile: 'B3' }],
      enemies: [{ id: 'B1', kind: 'Brute', tile: 'C3' }],
      core: 'E1',
    });
    const bruteResult = castGale(brute, 'Gust', 'B1', 'N');
    expect(bruteResult.ok).toBe(true);
    if (bruteResult.ok) {
      expect(enemy(bruteResult.state, 'B1')?.y).toBe(4);
    }
  });

  it('moves across empty floor and ends naturally when the budget runs out', () => {
    const state = makeState({
      enemies: [{ id: 'M1', kind: 'Spitter', tile: 'C2' }],
      core: 'E5',
    });
    const result = resolvePush(state, 'M1', 'N', 2);
    expect(enemy(result.state, 'M1')).toMatchObject({ x: 3, y: 4, hp: 2 });
    expect(result.events.filter((event) => event.type === 'pushStep')).toHaveLength(2);
  });

  it('hits the board edge for 1 damage and stays on the last in-bounds tile', () => {
    const state = makeState({
      enemies: [{ id: 'B1', kind: 'Brute', tile: 'E4' }],
      core: 'A1',
    });
    const result = resolvePush(state, 'B1', 'E', 1);
    expect(enemy(result.state, 'B1')).toMatchObject({ x: 5, y: 4, hp: 3 });
    expect(result.events).toContainEqual({
      type: 'pushBlocked',
      enemyId: 'B1',
      obstacle: 'edge',
      tile: { x: 6, y: 4 },
    });
  });

  it('hits a permanent wall for 1 damage and stops', () => {
    const state = makeState({
      enemies: [{ id: 'B1', kind: 'Brute', tile: 'C3' }],
      walls: ['C4'],
      core: 'A1',
    });
    const result = resolvePush(state, 'B1', 'N', 1);
    expect(enemy(result.state, 'B1')).toMatchObject({ x: 3, y: 3, hp: 3 });
    expect(result.events).toContainEqual({
      type: 'pushBlocked',
      enemyId: 'B1',
      obstacle: 'wall',
      tile: tile('C4'),
    });
  });

  it('hits the Core without damaging the Core and stops the enemy there', () => {
    const state = makeState({
      enemies: [{ id: 'B1', kind: 'Brute', tile: 'D1' }],
      core: 'E1',
      coreHp: 4,
    });
    const result = resolvePush(state, 'B1', 'E', 1);
    expect(enemy(result.state, 'B1')).toMatchObject({ x: 4, y: 1, hp: 3 });
    expect(result.state.coreHp).toBe(4);
    expect(result.events).toContainEqual({
      type: 'pushBlocked',
      enemyId: 'B1',
      obstacle: 'core',
      tile: tile('E1'),
    });
    expect(result.state.won).toBe(false);
    expect(result.state.lost).toBe(false);
  });

  it('removes a Ward on collision and damages the pushed enemy', () => {
    const state = makeState({
      enemies: [{ id: 'B1', kind: 'Brute', tile: 'B3' }],
      ward: 'C3',
      core: 'E1',
    });
    const result = resolvePush(state, 'B1', 'E', 1);
    expect(enemy(result.state, 'B1')).toMatchObject({ x: 2, y: 3, hp: 3 });
    expect(result.state.ward).toBeNull();
    expect(result.events).toContainEqual({
      type: 'wardRemoved',
      tile: tile('C3'),
      reason: 'collision',
    });
  });

  it('destroys an enemy pushed into a Rift regardless of HP on step 1 or step 2', () => {
    const stepOne = makeState({
      enemies: [{ id: 'B1', kind: 'Brute', tile: 'A4' }],
      rifts: ['B4'],
      core: 'E1',
    });
    const firstResult = resolvePush(stepOne, 'B1', 'E', 1);
    expect(enemy(firstResult.state, 'B1')).toBeUndefined();
    expect(firstResult.events).toContainEqual({
      type: 'enemyDied',
      enemyId: 'B1',
      kind: 'Brute',
      tile: tile('B4'),
      reason: 'rift',
    });
    expect(firstResult.state.won).toBe(true);

    const stepTwo = makeState({
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'C2' }],
      rifts: ['C4'],
      core: 'E1',
    });
    const secondResult = resolvePush(stepTwo, 'S1', 'N', 2);
    expect(enemy(secondResult.state, 'S1')).toBeUndefined();
    expect(secondResult.events).toContainEqual({
      type: 'pushStep',
      enemyId: 'S1',
      from: tile('C2'),
      to: tile('C3'),
    });
    expect(secondResult.events).toContainEqual({
      type: 'enemyDied',
      enemyId: 'S1',
      kind: 'Spitter',
      tile: tile('C4'),
      reason: 'rift',
    });
  });

  it('collides with a wizard for 1 damage without hurting the wizard', () => {
    const state = makeState({
      wizards: [{ name: 'Gust', tile: 'C3' }],
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'C2' }],
      core: 'E1',
    });
    const result = resolvePush(state, 'S1', 'N', 2);
    expect(enemy(result.state, 'S1')).toMatchObject({ x: 3, y: 2, hp: 1 });
    expect(result.state.wizards.Gust).toMatchObject({ x: 3, y: 3 });
    expect(result.events).toContainEqual({
      type: 'pushBlocked',
      enemyId: 'S1',
      obstacle: 'unit',
      tile: tile('C3'),
    });
  });

  it('applies simultaneous damage to colliding enemies and never chain-pushes', () => {
    const state = makeState({
      enemies: [
        { id: 'S1', kind: 'Spitter', tile: 'C2' },
        { id: 'B1', kind: 'Brute', tile: 'C3' },
      ],
      core: 'E1',
    });
    const result = resolvePush(state, 'S1', 'N', 2);
    expect(enemy(result.state, 'S1')).toMatchObject({ x: 3, y: 2, hp: 1 });
    expect(enemy(result.state, 'B1')).toMatchObject({ x: 3, y: 3, hp: 3 });
    const blocked = result.events.find((event) => event.type === 'pushBlocked');
    expect(blocked).toMatchObject({ obstacle: 'unit', tile: tile('C3') });
    expect(result.events.filter((event) => event.type === 'pushStep')).toHaveLength(0);
  });

  it('removes both enemies when collision kills both simultaneously and triggers victory', () => {
    const state = makeState({
      enemies: [
        { id: 'M1', kind: 'Mite', tile: 'C2' },
        { id: 'M2', kind: 'Mite', tile: 'C3' },
      ],
      core: 'E1',
    });
    const result = resolvePush(state, 'M1', 'N', 2);
    expect(result.state.enemies).toHaveLength(0);
    expect(result.state.won).toBe(true);
    expect(result.events.filter((event) => event.type === 'enemyDied')).toHaveLength(2);
  });

  it('moves to the first tile then stops and takes damage on a second-step obstacle', () => {
    const state = makeState({
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'C2' }],
      walls: ['C4'],
      core: 'E1',
    });
    const result = resolvePush(state, 'S1', 'N', 2);
    expect(enemy(result.state, 'S1')).toMatchObject({
      x: 3,
      y: 3,
      hp: 1,
    });
    expect(result.events).toContainEqual({
      type: 'pushStep',
      enemyId: 'S1',
      from: tile('C2'),
      to: tile('C3'),
    });
    expect(result.events).toContainEqual({
      type: 'pushBlocked',
      enemyId: 'S1',
      obstacle: 'wall',
      tile: tile('C4'),
    });
  });

  it('stops the push when the target dies on the first collision', () => {
    const state = makeState({
      enemies: [
        { id: 'M1', kind: 'Mite', tile: 'C2' },
        { id: 'S1', kind: 'Spitter', tile: 'C3' },
      ],
      core: 'E1',
    });
    const result = resolvePush(state, 'M1', 'N', 2);
    expect(enemy(result.state, 'M1')).toBeUndefined();
    expect(enemy(result.state, 'S1')).toMatchObject({ x: 3, y: 3, hp: 1 });
    expect(result.events.filter((event) => event.type === 'pushStep')).toHaveLength(0);
  });

  it('leaves inputs untouched when resolving a push', () => {
    const state = makeState({
      enemies: [{ id: 'B1', kind: 'Brute', tile: 'C3' }],
      walls: ['C4'],
      core: 'E1',
    });
    const before = JSON.stringify(state);
    resolvePush(state, 'B1', 'N', 1);
    expect(JSON.stringify(state)).toBe(before);
    expect(formatCoord(tile('C3'))).toBe('C3');
  });
});
