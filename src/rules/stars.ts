import type { GameState, StarEvaluation } from './types';

export type StarState = Pick<
  GameState,
  'won' | 'lost' | 'turn' | 'coreHp' | 'coreMax'
>;

/**
 * Evaluate the three independent stars from GDD §5.11.
 * A defeat returns no stars regardless of turn or Core HP.
 */
export function evaluateStars(state: StarState, par: number): StarEvaluation {
  const won = state.won && !state.lost;
  const underPar = won && state.turn <= par;
  const flawless = won && state.coreHp === state.coreMax;
  const count = (won ? 1 : 0) + (underPar ? 1 : 0) + (flawless ? 1 : 0);
  return {
    won,
    underPar,
    flawless,
    count,
    stars: count,
  };
}
