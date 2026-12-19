import { resolveEnemyPhase } from './enemyPhase';
import { formatCoord, reachableTiles, sameCoord } from './geometry';
import { applyCast } from './spells';
import type {
  ActionResult,
  Action,
  ActionFailure,
  GameEvent,
  GameState,
  MoveAction,
} from './types';

function failure(
  state: GameState,
  code: ActionFailure['code'],
  error: string,
): ActionFailure {
  return { ok: false, state, events: [], code, error };
}

export function isTerminal(state: GameState): boolean {
  return state.won || state.lost;
}

export function applyMove(state: GameState, action: MoveAction): ActionResult {
  if (isTerminal(state)) {
    return failure(state, 'game-over', 'The level has already ended.');
  }
  const wizard = state.wizards[action.wizard];
  if (!wizard) {
    return failure(
      state,
      'unknown-wizard',
      `Unknown wizard: ${action.wizard}.`,
    );
  }
  if (!state.squad.includes(action.wizard)) {
    return failure(
      state,
      'not-in-squad',
      `${action.wizard} is not in the current squad.`,
    );
  }
  if (wizard.moved) {
    return failure(
      state,
      'already-moved',
      `${action.wizard} has already moved this turn.`,
    );
  }

  const origin = { x: wizard.x, y: wizard.y };
  if (sameCoord(origin, action.to)) {
    return failure(
      state,
      'zero-step',
      `${action.wizard} cannot take a zero-tile Move.`,
    );
  }

  const reachable = reachableTiles(state, action.wizard);
  const distance = reachable.get(formatCoord(action.to));
  if (distance === undefined || distance === 0) {
    return failure(
      state,
      'unreachable',
      `${formatCoord(action.to)} is not reachable by ${action.wizard} in one Move.`,
    );
  }

  const events: GameEvent[] = [
    {
      type: 'wizardMoved',
      wizard: action.wizard,
      from: origin,
      to: { x: action.to.x, y: action.to.y },
    },
  ];
  const next: GameState = {
    ...state,
    wizards: {
      ...state.wizards,
      [action.wizard]: {
        ...wizard,
        x: action.to.x,
        y: action.to.y,
        moved: true,
      },
    },
  };
  return { ok: true, state: next, events };
}

export function endTurn(state: GameState): ActionResult {
  if (isTerminal(state)) {
    return failure(state, 'game-over', 'The level has already ended.');
  }
  const result = resolveEnemyPhase(state);
  return { ok: true, state: result.state, events: result.events };
}

export function applyAction(
  state: GameState,
  action: Action,
): ActionResult {
  switch (action.type) {
    case 'move':
      return applyMove(state, action);
    case 'bolt':
    case 'gale':
    case 'swap':
    case 'ward':
      return applyCast(state, action);
    case 'endTurn':
      return endTurn(state);
  }
}

export const dispatchAction = applyAction;
export const applyActions = (
  state: GameState,
  actions: readonly Action[],
): ActionResult => {
  let current = state;
  const events: GameEvent[] = [];
  for (const action of actions) {
    const result = applyAction(current, action);
    if (!result.ok) {
      return { ...result, state: current, events: [] };
    }
    current = result.state;
    events.push(...result.events);
  }
  return { ok: true, state: current, events };
};

export { applyCast } from './spells';
