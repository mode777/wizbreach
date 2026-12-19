import { resolveEnemyPhase } from './enemyPhase';
import type { EnemyIntent, GameEvent, GameState } from './types';

export interface PreviewResult {
  readonly intents: readonly EnemyIntent[];
  readonly totalCoreDamage: number;
  readonly coreHpAfter: number;
  readonly lethal: boolean;
  readonly events: readonly GameEvent[];
  readonly finalState: GameState;
}

/**
 * Exact ghost preview: runs the same enemy-phase resolver as End Turn on the
 * input state without mutating it. The input state is never changed.
 */
export function preview(state: GameState): PreviewResult {
  const result = resolveEnemyPhase(state);
  const totalCoreDamage = result.events.reduce(
    (sum, event) => (event.type === 'coreDamaged' ? sum + event.amount : sum),
    0,
  );
  return {
    intents: result.intents,
    totalCoreDamage,
    coreHpAfter: result.state.coreHp,
    lethal: result.state.lost || result.state.coreHp <= 0,
    events: result.events,
    finalState: result.state,
  };
}
