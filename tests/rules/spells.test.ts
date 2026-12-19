import { describe, expect, it } from 'vitest';
import { spitterHasLineOfSight } from '../../src/rules/enemyPhase';
import { preview } from '../../src/rules/preview';
import {
  castBolt,
  castGale,
  castSwap,
  castWard,
  signatureSpellFor,
  spellsForWizard,
} from '../../src/rules/spells';
import type { EnemyState, GameState } from '../../src/rules/types';
import { deepFreeze, makeState, tile } from './fixtures';

function enemy(state: GameState, id: string): EnemyState | undefined {
  return state.enemies.find((item) => item.id === id);
}

describe('Bolt (T3)', () => {
  it('hits at range 3 and rejects range 4 and invalid or dead targets', () => {
    const state = makeState({
      wizards: [{ name: 'Gust', tile: 'A1' }],
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'D1' }],
      core: 'E5',
    });
    const hit = castBolt(state, 'Gust', 'S1');
    expect(hit.ok).toBe(true);
    if (hit.ok) {
      expect(enemy(hit.state, 'S1')?.hp).toBe(1);
      expect(hit.state.wizards.Gust?.cast).toBe(true);
    }

    const rangeFour = makeState({
      wizards: [{ name: 'Gust', tile: 'A1' }],
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'E1' }],
      core: 'E5',
    });
    const out = castBolt(rangeFour, 'Gust', 'S1');
    expect(out).toMatchObject({ ok: false, code: 'out-of-range' });
    expect(out.state).toBe(rangeFour);
    expect(out.events).toEqual([]);

    const missing = castBolt(state, 'Gust', 'M9');
    expect(missing).toMatchObject({ ok: false, code: 'invalid-target' });
    expect(missing.state).toBe(state);
  });

  it('fires through walls, Wards, and units', () => {
    const throughTerrain = makeState({
      wizards: [{ name: 'Gust', tile: 'A1' }],
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'D1' }],
      walls: ['B1'],
      ward: 'C1',
      core: 'E5',
    });
    expect(castBolt(throughTerrain, 'Gust', 'S1').ok).toBe(true);

    const throughUnit = makeState({
      wizards: [
        { name: 'Gust', tile: 'A1' },
        { name: 'Slipp', tile: 'B1' },
      ],
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'D1' }],
      core: 'E5',
    });
    expect(castBolt(throughUnit, 'Gust', 'S1').ok).toBe(true);
  });

  it('removes a target at 0 HP and triggers immediate victory on the last enemy', () => {
    const state = makeState({
      wizards: [{ name: 'Gust', tile: 'C1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D1' }],
      core: 'E1',
      coreHp: 3,
    });
    const result = castBolt(state, 'Gust', 'M1');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.enemies).toHaveLength(0);
      expect(result.state.won).toBe(true);
      expect(result.state.lost).toBe(false);
    }
  });

  it('rejects casting an already-used budget or a spell the wizard does not own', () => {
    const state = makeState({
      wizards: [{ name: 'Bram', tile: 'A1', cast: true }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'B1' }],
      core: 'E5',
    });
    const used = castBolt(state, 'Bram', 'M1');
    expect(used).toMatchObject({ ok: false, code: 'already-cast' });
    expect(used.state).toBe(state);

    const wrongSpell = makeState({
      wizards: [{ name: 'Bram', tile: 'A1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'B1' }],
      core: 'E5',
    });
    expect(castGale(wrongSpell, 'Bram', 'M1', 'E')).toMatchObject({
      ok: false,
      code: 'wizard-cannot-cast',
    });
  });

  it('ignores walls and units when targeting Gale at an enemy in range', () => {
    const state = makeState({
      wizards: [
        { name: 'Gust', tile: 'A1' },
        { name: 'Slipp', tile: 'B1' },
      ],
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'D1' }],
      walls: ['C1'],
      core: 'E5',
    });
    const result = castGale(state, 'Gust', 'S1', 'N');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(enemy(result.state, 'S1')).toMatchObject({ x: 4, y: 3 });
    }
  });

  it('rejects an illegal cast atomically without touching the input', () => {
    const state = deepFreeze(
      makeState({
        wizards: [{ name: 'Gust', tile: 'A1' }],
        enemies: [{ id: 'S1', kind: 'Spitter', tile: 'E1' }],
        core: 'E5',
      }),
    );
    const before = JSON.stringify(state);
    const result = castBolt(state, 'Gust', 'S1');
    expect(result.ok).toBe(false);
    expect(result.state).toBe(state);
    expect(result.events).toEqual([]);
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('Swap (T5)', () => {
  it('swaps Slipp with an enemy, ignores walls, and deals no damage or hazard triggers', () => {
    const state = makeState({
      wizards: [{ name: 'Slipp', tile: 'B2' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D2' }],
      walls: ['C2'],
      rifts: ['C1'],
      core: 'E5',
    });
    const result = castSwap(state, 'Slipp', 'M1');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.wizards.Slipp).toMatchObject({
        x: 4,
        y: 2,
        cast: true,
      });
      expect(enemy(result.state, 'M1')).toMatchObject({ x: 2, y: 2, hp: 1 });
      expect(result.state.won).toBe(false);
      expect(result.state.lost).toBe(false);
      expect(result.state.rifts).toEqual(state.rifts);
      expect(result.events.some((event) => event.type === 'enemyDamaged')).toBe(
        false,
      );
    }
  });

  it('swaps with a squad ally and keeps budgets attached to each wizard', () => {
    const state = makeState({
      wizards: [
        { name: 'Slipp', tile: 'B2', moved: true, cast: false },
        { name: 'Gust', tile: 'D2', moved: true, cast: true },
        { name: 'Bram', tile: 'A5', moved: false, cast: false },
      ],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'E4' }],
      core: 'E1',
    });
    const result = castSwap(state, 'Slipp', 'Gust');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.wizards.Slipp).toMatchObject({
        x: 4,
        y: 2,
        moved: true,
        cast: true,
      });
      expect(result.state.wizards.Gust).toMatchObject({
        x: 2,
        y: 2,
        moved: true,
        cast: true,
      });
      expect(result.state.wizards.Bram).toMatchObject({
        x: 1,
        y: 5,
        moved: false,
        cast: false,
      });
    }
  });

  it('rejects self, out-of-range, dead, and absent targets', () => {
    const state = makeState({
      wizards: [
        { name: 'Slipp', tile: 'A1' },
        { name: 'Gust', tile: 'E1' },
      ],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'A5' }],
      core: 'E5',
    });
    expect(castSwap(state, 'Slipp', 'Slipp')).toMatchObject({
      ok: false,
      code: 'invalid-target',
    });
    expect(castSwap(state, 'Slipp', 'Gust')).toMatchObject({
      ok: false,
      code: 'out-of-range',
    });
    expect(castSwap(state, 'Slipp', 'M1')).toMatchObject({
      ok: false,
      code: 'out-of-range',
    });
    expect(castSwap(state, 'Slipp', 'Bram')).toMatchObject({
      ok: false,
      code: 'invalid-target',
    });
    expect(castSwap(state, 'Slipp', 'M9')).toMatchObject({
      ok: false,
      code: 'invalid-target',
    });
  });
});

describe('Ward (T6)', () => {
  it('places a Ward on an empty Floor within range 3', () => {
    const state = makeState({
      wizards: [{ name: 'Bram', tile: 'A1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'E5' }],
      core: 'E1',
    });
    const result = castWard(state, 'Bram', tile('C2'));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.ward).toEqual(tile('C2'));
      expect(result.state.wizards.Bram?.cast).toBe(true);
      expect(result.events).toContainEqual({
        type: 'wardPlaced',
        wizard: 'Bram',
        tile: tile('C2'),
      });
    }
  });

  it.each([
    ['wall', { walls: ['B2'] }, 'B2'],
    ['Rift', { rifts: ['B2'] }, 'B2'],
    ['Core', { core: 'B2' }, 'B2'],
    ['wizard', { wizards: [{ name: 'Bram', tile: 'A1' }, { name: 'Gust', tile: 'B2' }] }, 'B2'],
    ['enemy', { enemies: [{ id: 'M1', kind: 'Mite' as const, tile: 'B2' }] }, 'B2'],
    ['existing Ward', { ward: 'B2' }, 'B2'],
    ['range 4', {}, 'E2'],
  ])('rejects an illegal Ward tile: %s', (_name, extra, target) => {
    const base = {
      wizards: [{ name: 'Bram', tile: 'A1' }],
      enemies: [{ id: 'M1', kind: 'Mite' as const, tile: 'E5' }],
      core: 'E1',
      ...extra,
    };
    const state = makeState(base);
    const result = castWard(state, 'Bram', tile(target));
    expect(result.ok).toBe(false);
    expect(result.state).toBe(state);
    expect(result.events).toEqual([]);
  });

  it('replaces an existing Ward on a different legal tile, matching the reference engine', () => {
    const state = makeState({
      wizards: [{ name: 'Bram', tile: 'B2' }],
      ward: 'B3',
      core: 'E1',
    });
    const result = castWard(state, 'Bram', tile('C3'));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.ward).toEqual(tile('C3'));
      expect(result.events).toContainEqual({
        type: 'wardRemoved',
        tile: tile('B3'),
        reason: 'replaced',
      });
      expect(result.events).toContainEqual({
        type: 'wardPlaced',
        wizard: 'Bram',
        tile: tile('C3'),
      });
    }
  });

  it('blocks Spitter line of sight and causes enemies to re-evaluate', () => {
    const before = makeState({
      wizards: [{ name: 'Bram', tile: 'B4' }],
      enemies: [
        { id: 'S1', kind: 'Spitter', tile: 'E5' },
        { id: 'B1', kind: 'Brute', tile: 'D4' },
      ],
      core: 'E1',
    });
    const spitter = enemy(before, 'S1');
    expect(spitter).toBeDefined();
    if (spitter) {
      expect(spitterHasLineOfSight(before, spitter)).toBe(true);
    }
    expect(preview(before).intents[1]).toMatchObject({
      kind: 'SPIT',
      enemyId: 'S1',
    });

    const warded = castWard(before, 'Bram', tile('E4'));
    expect(warded.ok).toBe(true);
    if (warded.ok) {
      const spitterAfter = enemy(warded.state, 'S1');
      expect(spitterAfter).toBeDefined();
      if (spitterAfter) {
        expect(spitterHasLineOfSight(warded.state, spitterAfter)).toBe(false);
      }
      const next = preview(warded.state);
      expect(next.intents.find((intent) => intent.enemyId === 'B1')).toMatchObject({
        kind: 'MOVE',
        to: tile('D3'),
      });
    }
  });

  it('acts as a collision anvil and is removed early by Gale collision', () => {
    const state = makeState({
      wizards: [
        { name: 'Gust', tile: 'B3' },
        { name: 'Bram', tile: 'B4' },
      ],
      enemies: [{ id: 'B1', kind: 'Brute', tile: 'C3' }],
      core: 'E1',
      coreHp: 3,
    });
    const wardResult = castWard(state, 'Bram', tile('D3'));
    expect(wardResult.ok).toBe(true);
    if (!wardResult.ok) {
      return;
    }

    const gale = castGale(wardResult.state, 'Gust', 'B1', 'E');
    expect(gale.ok).toBe(true);
    if (gale.ok) {
      expect(gale.state.ward).toBeNull();
      expect(enemy(gale.state, 'B1')?.hp).toBe(3);
      expect(enemy(gale.state, 'B1')).toMatchObject({ x: 3, y: 3 });
      expect(gale.state.wizards.Bram).toMatchObject({ x: 2, y: 4 });
    }
  });

  it('survives the enemy phase and expires only at the next player-turn start', () => {
    const state = makeState({
      wizards: [{ name: 'Bram', tile: 'B2' }],
      enemies: [
        { id: 'S1', kind: 'Spitter', tile: 'E5' },
        { id: 'M1', kind: 'Mite', tile: 'D1' },
      ],
      core: 'E1',
      coreHp: 4,
      ward: 'E4',
      turn: 1,
    });
    const result = preview(state);
    const blockedIndex = result.events.findIndex(
      (event) => event.type === 'enemyBlocked' && event.enemyId === 'S1',
    );
    const expiryIndex = result.events.findIndex(
      (event) =>
        event.type === 'wardRemoved' &&
        event.reason === 'expiry' &&
        event.tile.x === 5 &&
        event.tile.y === 4,
    );
    expect(blockedIndex).toBeGreaterThanOrEqual(0);
    expect(expiryIndex).toBeGreaterThan(blockedIndex);
    expect(result.totalCoreDamage).toBe(1);
    expect(result.finalState.ward).toBeNull();
    expect(result.finalState.turn).toBe(2);
  });
});

describe('read-only spell list helpers', () => {
  it('maps each wizard to their signature spell without mutating state', () => {
    expect(signatureSpellFor('Gust')).toBe('Gale');
    expect(signatureSpellFor('Slipp')).toBe('Swap');
    expect(signatureSpellFor('Bram')).toBe('Ward');
    expect(signatureSpellFor('Unknown')).toBeNull();
  });

  it('returns Bolt plus the known signature spell in stable order', () => {
    expect(spellsForWizard('Gust')).toEqual(['Bolt', 'Gale']);
    expect(spellsForWizard('Slipp')).toEqual(['Bolt', 'Swap']);
    expect(spellsForWizard('Bram')).toEqual(['Bolt', 'Ward']);
    expect(spellsForWizard('Unknown')).toEqual(['Bolt']);
  });
});
