import { describe, expect, it } from 'vitest';
import { LEVELS, levelToGameState } from '../../src/content/levels';
import { parseWalkthrough } from '../../src/content/walkthrough';
import { applyAction } from '../../src/rules/engine';
import { formatCoord } from '../../src/rules/geometry';
import { preview } from '../../src/rules/preview';
import { evaluateStars } from '../../src/rules/stars';
import type { EnemyIntent } from '../../src/rules/types';

type ExpectedIntent =
  | { readonly kind: 'MOVE'; readonly enemyId: string; readonly to: string }
  | {
      readonly kind: 'SMASH';
      readonly enemyId: string;
      readonly damage: number;
    }
  | { readonly kind: 'SPIT'; readonly enemyId: string; readonly damage: number }
  | { readonly kind: 'BLOCKED'; readonly enemyId: string }
  | { readonly kind: 'STUCK'; readonly enemyId: string };

interface GoldenTurn {
  readonly totalCoreDamage: number;
  readonly intents: readonly ExpectedIntent[];
}

const GOLDEN_PREVIEWS: Readonly<
  Record<string, Readonly<Record<number, GoldenTurn>>>
> = {
  L1: {
    1: {
      totalCoreDamage: 1,
      intents: [
        { kind: 'MOVE', enemyId: 'M3', to: 'C3' },
        { kind: 'MOVE', enemyId: 'M2', to: 'C2' },
        { kind: 'SMASH', enemyId: 'M1', damage: 1 },
      ],
    },
    2: {
      totalCoreDamage: 0,
      intents: [
        { kind: 'MOVE', enemyId: 'M3', to: 'D3' },
        { kind: 'MOVE', enemyId: 'M2', to: 'D2' },
      ],
    },
  },
  L2: {
    1: {
      totalCoreDamage: 1,
      intents: [
        { kind: 'SPIT', enemyId: 'S1', damage: 1 },
        { kind: 'MOVE', enemyId: 'M2', to: 'A4' },
        { kind: 'MOVE', enemyId: 'M1', to: 'A3' },
      ],
    },
    2: {
      totalCoreDamage: 0,
      intents: [
        { kind: 'STUCK', enemyId: 'M2' },
        { kind: 'MOVE', enemyId: 'M1', to: 'A2' },
      ],
    },
  },
  L3: {
    1: {
      totalCoreDamage: 1,
      intents: [
        { kind: 'MOVE', enemyId: 'B1', to: 'D4' },
        { kind: 'SPIT', enemyId: 'S1', damage: 1 },
        { kind: 'MOVE', enemyId: 'M1', to: 'E2' },
      ],
    },
    2: {
      totalCoreDamage: 2,
      intents: [
        { kind: 'MOVE', enemyId: 'B1', to: 'E4' },
        { kind: 'SPIT', enemyId: 'S1', damage: 1 },
        { kind: 'SMASH', enemyId: 'M1', damage: 1 },
      ],
    },
    3: {
      totalCoreDamage: 0,
      intents: [{ kind: 'MOVE', enemyId: 'B1', to: 'E3' }],
    },
  },
  L4: {
    1: {
      totalCoreDamage: 1,
      intents: [
        { kind: 'MOVE', enemyId: 'B1', to: 'C3' },
        { kind: 'SPIT', enemyId: 'S1', damage: 1 },
        { kind: 'MOVE', enemyId: 'M1', to: 'C2' },
        { kind: 'MOVE', enemyId: 'M2', to: 'D2' },
      ],
    },
    2: {
      totalCoreDamage: 1,
      intents: [
        { kind: 'STUCK', enemyId: 'B1' },
        { kind: 'STUCK', enemyId: 'M2' },
        { kind: 'SMASH', enemyId: 'M1', damage: 1 },
      ],
    },
    3: {
      totalCoreDamage: 0,
      intents: [{ kind: 'STUCK', enemyId: 'B1' }],
    },
  },
  L5: {
    1: {
      totalCoreDamage: 2,
      intents: [
        { kind: 'MOVE', enemyId: 'B1', to: 'E2' },
        { kind: 'SPIT', enemyId: 'S1', damage: 1 },
        { kind: 'SPIT', enemyId: 'S2', damage: 1 },
        { kind: 'MOVE', enemyId: 'M2', to: 'B3' },
        { kind: 'MOVE', enemyId: 'M1', to: 'D2' },
      ],
    },
    2: {
      totalCoreDamage: 2,
      intents: [
        { kind: 'SMASH', enemyId: 'B1', damage: 2 },
        { kind: 'BLOCKED', enemyId: 'S2' },
        { kind: 'MOVE', enemyId: 'M2', to: 'C3' },
        { kind: 'MOVE', enemyId: 'M1', to: 'D1' },
      ],
    },
    3: {
      totalCoreDamage: 0,
      intents: [
        { kind: 'BLOCKED', enemyId: 'S2' },
        { kind: 'MOVE', enemyId: 'M2', to: 'C2' },
      ],
    },
  },
};

function summarizeIntent(intent: EnemyIntent): ExpectedIntent {
  switch (intent.kind) {
    case 'MOVE':
      return {
        kind: 'MOVE',
        enemyId: intent.enemyId,
        to: formatCoord(intent.to),
      };
    case 'SMASH':
      return {
        kind: 'SMASH',
        enemyId: intent.enemyId,
        damage: intent.damage,
      };
    case 'SPIT':
      return { kind: 'SPIT', enemyId: intent.enemyId, damage: intent.damage };
    case 'BLOCKED':
      return { kind: 'BLOCKED', enemyId: intent.enemyId };
    case 'STUCK':
      return { kind: 'STUCK', enemyId: intent.enemyId };
  }
}

for (const level of LEVELS) {
  describe(`canonical walkthrough ${level.id}`, () => {
    it('replays every action legally to a 3-star victory', () => {
      const parsed = parseWalkthrough(level.walkthrough);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) {
        return;
      }

      let state = levelToGameState(level);
      for (const action of parsed.value.actions) {
        const result = applyAction(state, action);
        expect(result.ok, result.ok ? '' : result.error).toBe(true);
        if (!result.ok) {
          return;
        }
        state = result.state;
      }

      expect(state.won).toBe(true);
      expect(state.lost).toBe(false);
      expect(state.coreHp).toBe(state.coreMax);
      expect(state.turn).toBeLessThanOrEqual(level.par);
      const stars = evaluateStars(state, level.par);
      expect(stars).toEqual({
        won: true,
        underPar: true,
        flawless: true,
        count: 3,
        stars: 3,
      });
    });

    it('matches every start-of-turn golden preview from GDD §7', () => {
      const parsed = parseWalkthrough(level.walkthrough);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) {
        return;
      }

      const goldenTurns = GOLDEN_PREVIEWS[level.id];
      expect(goldenTurns).toBeDefined();
      if (!goldenTurns) {
        return;
      }

      let state = levelToGameState(level);
      let checkedTurn = 0;
      let checks = 0;
      for (const action of parsed.value.actions) {
        if (state.turn !== checkedTurn) {
          const golden = goldenTurns[state.turn];
          expect(
            golden,
            `Missing golden preview for ${level.id} turn ${state.turn}`,
          ).toBeDefined();
          if (!golden) {
            return;
          }
          const ghost = preview(state);
          expect(ghost.totalCoreDamage).toBe(golden.totalCoreDamage);
          expect(ghost.intents.map(summarizeIntent)).toEqual(golden.intents);
          checkedTurn = state.turn;
          checks += 1;
        }
        const result = applyAction(state, action);
        expect(result.ok, result.ok ? '' : result.error).toBe(true);
        if (!result.ok) {
          return;
        }
        state = result.state;
      }
      expect(checks).toBe(Object.keys(goldenTurns).length);
    });
  });
}
