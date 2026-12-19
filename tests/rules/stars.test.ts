import { describe, expect, it } from 'vitest';
import { evaluateStars } from '../../src/rules/stars';
import type { StarState } from '../../src/rules/stars';

function state(overrides: Partial<StarState> = {}): StarState {
  return {
    won: true,
    lost: false,
    turn: 1,
    coreHp: 3,
    coreMax: 3,
    ...overrides,
  };
}

describe('star evaluation (T10)', () => {
  it.each([
    [
      'win under Par with full Core',
      {
        won: true,
        lost: false,
        turn: 2,
        coreHp: 3,
        coreMax: 3,
      },
      { won: true, underPar: true, flawless: true, count: 3, stars: 3 },
    ],
    [
      'win over Par with full Core',
      {
        won: true,
        lost: false,
        turn: 3,
        coreHp: 3,
        coreMax: 3,
      },
      { won: true, underPar: false, flawless: true, count: 2, stars: 2 },
    ],
    [
      'win under Par with damaged Core',
      {
        won: true,
        lost: false,
        turn: 2,
        coreHp: 2,
        coreMax: 3,
      },
      { won: true, underPar: true, flawless: false, count: 2, stars: 2 },
    ],
    [
      'win over Par with damaged Core',
      {
        won: true,
        lost: false,
        turn: 4,
        coreHp: 1,
        coreMax: 3,
      },
      { won: true, underPar: false, flawless: false, count: 1, stars: 1 },
    ],
    [
      'defeat',
      {
        won: false,
        lost: true,
        turn: 1,
        coreHp: 0,
        coreMax: 3,
      },
      { won: false, underPar: false, flawless: false, count: 0, stars: 0 },
    ],
    [
      'ongoing state',
      {
        won: false,
        lost: false,
        turn: 1,
        coreHp: 3,
        coreMax: 3,
      },
      { won: false, underPar: false, flawless: false, count: 0, stars: 0 },
    ],
  ])('%s', (_name, input, expected) => {
    const result = evaluateStars(state(input), 2);
    expect(result).toEqual(expected);
  });

  it('treats turn == Par as under Par and Par + 1 as over Par', () => {
    expect(evaluateStars(state({ turn: 2 }), 2)).toMatchObject({
      underPar: true,
      count: 3,
    });
    expect(evaluateStars(state({ turn: 3 }), 2)).toMatchObject({
      underPar: false,
      count: 2,
    });
    expect(evaluateStars(state({ turn: 2 }), 3)).toMatchObject({
      underPar: true,
    });
  });

  it('matches the GDD examples', () => {
    // Win on Turn 4 with Par 3 and full Core -> ★ + ★★★ = 2 stars.
    expect(
      evaluateStars(state({ turn: 4, coreHp: 3, coreMax: 3 }), 3),
    ).toEqual({
      won: true,
      underPar: false,
      flawless: true,
      count: 2,
      stars: 2,
    });
    // Win on Turn 2 with Par 3 after taking 1 Core damage -> ★ + ★★ = 2 stars.
    expect(
      evaluateStars(state({ turn: 2, coreHp: 2, coreMax: 3 }), 3),
    ).toEqual({
      won: true,
      underPar: true,
      flawless: false,
      count: 2,
      stars: 2,
    });
    // Win on Turn 2 with Par 2 and full Core -> 3 stars.
    expect(
      evaluateStars(state({ turn: 2, coreHp: 3, coreMax: 3 }), 2),
    ).toEqual({
      won: true,
      underPar: true,
      flawless: true,
      count: 3,
      stars: 3,
    });
  });

  it('returns no stars on defeat even if turn and Core fields look favourable', () => {
    const result = evaluateStars(
      state({ won: false, lost: true, turn: 1, coreHp: 3, coreMax: 3 }),
      3,
    );
    expect(result).toEqual({
      won: false,
      underPar: false,
      flawless: false,
      count: 0,
      stars: 0,
    });
  });
});
