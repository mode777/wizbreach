import { describe, expect, it } from 'vitest';
import { applyAction } from '../../src/rules/engine';
import { allCoords, formatCoord } from '../../src/rules/geometry';
import { preview } from '../../src/rules/preview';
import type {
  Coord,
  EnemyKind,
  EnemyState,
  GameState,
  WizardState,
} from '../../src/rules/types';
import { BASE_HP, deepFreeze } from './fixtures';

function makePrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInt(rng: () => number, maxExclusive: number): number {
  return Math.floor(rng() * maxExclusive);
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(rng, i + 1);
    const a = copy[i] as T;
    const b = copy[j] as T;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

const ENEMY_KINDS: readonly EnemyKind[] = ['Mite', 'Spitter', 'Brute'];
const WIZARD_NAMES = ['Gust', 'Slipp', 'Bram'] as const;

function generateLegalState(rng: () => number): GameState {
  const cells = shuffle(allCoords(), rng);

  const takeCell = (): Coord => {
    const next = cells.pop();
    if (!next) {
      throw new Error('Ran out of board cells while generating a state');
    }
    return next;
  };

  const core = takeCell();
  const wallCount = Math.min(randomInt(rng, 5), cells.length - 6);
  const riftsCount = Math.min(randomInt(rng, 5), cells.length - wallCount - 5);
  const walls: Coord[] = [];
  for (let i = 0; i < wallCount; i += 1) {
    walls.push(takeCell());
  }
  const rifts: Coord[] = [];
  for (let i = 0; i < riftsCount; i += 1) {
    rifts.push(takeCell());
  }

  const squadSize = 1 + randomInt(rng, 3);
  const squad = WIZARD_NAMES.slice(0, squadSize);
  const wizards: Record<string, WizardState> = {};
  for (const name of squad) {
    const pos = takeCell();
    wizards[name] = {
      name,
      x: pos.x,
      y: pos.y,
      moved: rng() < 0.25,
      cast: rng() < 0.25,
    };
  }

  const enemyCount = 1 + randomInt(rng, 4);
  const enemies: EnemyState[] = [];
  const idCounts: Record<EnemyKind, number> = { Mite: 0, Spitter: 0, Brute: 0 };
  for (let i = 0; i < enemyCount && cells.length > 0; i += 1) {
    const kind = ENEMY_KINDS[randomInt(rng, ENEMY_KINDS.length)] as EnemyKind;
    idCounts[kind] += 1;
    const pos = takeCell();
    const maxHp = BASE_HP[kind];
    const hp = 1 + randomInt(rng, maxHp);
    enemies.push({
      id: `${kind[0]}${idCounts[kind]}`,
      kind,
      x: pos.x,
      y: pos.y,
      hp,
      maxHp,
    });
  }

  const ward = rng() < 0.35 && cells.length > 0 ? takeCell() : null;
  const coreMax = 1 + randomInt(rng, 5);
  const coreHp = 1 + randomInt(rng, coreMax);

  return {
    wizards,
    enemies,
    walls,
    rifts,
    core,
    coreHp,
    coreMax,
    ward,
    turn: 1 + randomInt(rng, 4),
    squad: [...squad],
    won: false,
    lost: false,
  };
}

describe('preview equals actual enemy-phase resolution (T11)', () => {
  it('matches across a fixed-seed corpus of legal states with immutability and determinism', () => {
    const rng = makePrng(0x5eedc0de);
    for (let index = 0; index < 200; index += 1) {
      const state = deepFreeze(generateLegalState(rng));
      const snapshot = JSON.stringify(state);

      const first = preview(state);
      const second = preview(state);
      expect(JSON.stringify(state), `iteration ${index}`).toBe(snapshot);
      expect(second, `iteration ${index} repeatability`).toEqual(first);

      const actual = applyAction(state, { type: 'endTurn' });
      expect(actual.ok, `iteration ${index} endTurn legal`).toBe(true);
      if (!actual.ok) {
        continue;
      }

      expect(first.finalState, `iteration ${index} final state`).toEqual(
        actual.state,
      );
      expect(first.events, `iteration ${index} events`).toEqual(actual.events);
      expect(first.totalCoreDamage, `iteration ${index} damage`).toBe(
        state.coreHp - actual.state.coreHp,
      );
      expect(first.lethal, `iteration ${index} lethal`).toBe(actual.state.lost);
      expect(first.coreHpAfter, `iteration ${index} core HP`).toBe(
        actual.state.coreHp,
      );

      const intentIds = first.intents.map((intent) => intent.enemyId);
      const uniqueIds = new Set(intentIds);
      expect(uniqueIds.size, `iteration ${index} unique intents`).toBe(
        intentIds.length,
      );
      for (const id of intentIds) {
        expect(
          state.enemies.some((enemy) => enemy.id === id),
          `iteration ${index} intent enemy exists`,
        ).toBe(true);
      }
    }
  });

  it('exercises the corpus with all enemy kinds, Wards, Rifts, and lethal previews', () => {
    const rng = makePrng(1234567);
    const kinds = new Set<EnemyKind>();
    let sawWard = false;
    let sawRift = false;
    let sawLethal = false;
    for (let index = 0; index < 200; index += 1) {
      const state = generateLegalState(rng);
      for (const enemy of state.enemies) {
        kinds.add(enemy.kind);
      }
      sawWard = sawWard || state.ward !== null;
      sawRift = sawRift || state.rifts.length > 0;
      const result = preview(state);
      sawLethal = sawLethal || result.lethal;
      expect(formatCoord(state.core)).not.toBe('');
    }
    expect([...kinds].sort()).toEqual(['Brute', 'Mite', 'Spitter']);
    expect(sawWard).toBe(true);
    expect(sawRift).toBe(true);
    expect(sawLethal).toBe(true);
  });
});
