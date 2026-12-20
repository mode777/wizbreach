import { levelToGameState, requireLevel } from '../content/levels';
import type { LevelData } from '../content/types';
import { applyAction } from '../rules/engine';
import { preview, type PreviewResult } from '../rules/preview';
import type {
  Action,
  ActionResult,
  GameEvent,
  GameState,
} from '../rules/types';

/**
 * Immutable per-level snapshot store.
 *
 * Actions flow through the pure rules engine; the store locks permanently on
 * victory/defeat. During the Player Phase each successful Move/Cast pushes an
 * Undo snapshot. End Turn clears the Undo stack and preserves the start-of-turn
 * snapshot for Rewind. Each attempt begins with two Rewind charges; Rewind
 * restores the latest completed-turn snapshot (or S_T from Defeat), clears Undo
 * history, and never alters star evaluation directly.
 */

export const INITIAL_REWIND_CHARGES = 2;

export interface AttemptSnapshot {
  readonly state: GameState;
  readonly undoStack: readonly GameState[];
  readonly rewindStack: readonly GameState[];
  readonly startOfTurn: GameState;
  readonly rewindCharges: number;
  readonly rewindsUsed: number;
}

export interface StoreSnapshot {
  readonly level: LevelData;
  readonly state: GameState;
  readonly preview: PreviewResult;
  readonly lastEvents: readonly GameEvent[];
  readonly locked: boolean;
  readonly undoAvailable: boolean;
  readonly rewindAvailable: boolean;
  readonly undoDepth: number;
  readonly rewindCharges: number;
  readonly rewindsUsed: number;
}

export type StoreListener = (snapshot: StoreSnapshot) => void;

export interface GameStore {
  readonly level: LevelData;
  getState(): GameState;
  getPreview(): PreviewResult;
  getLastEvents(): readonly GameEvent[];
  getSnapshot(): StoreSnapshot;
  isLocked(): boolean;
  canUndo(): boolean;
  canRewind(): boolean;
  getUndoDepth(): number;
  getRewindCharges(): number;
  getRewindsUsed(): number;
  dispatch(action: Action): ActionResult;
  undo(): boolean;
  rewind(): boolean;
  exportAttempt(): AttemptSnapshot;
  restoreAttempt(attempt: AttemptSnapshot): boolean;
  subscribe(listener: StoreListener): () => void;
}

export interface CreateGameStoreOptions {
  readonly attempt?: AttemptSnapshot;
}

function isSnapshotCandidate(value: unknown): value is AttemptSnapshot {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Partial<AttemptSnapshot>;
  if (
    typeof candidate.state !== 'object' ||
    candidate.state === null ||
    typeof candidate.startOfTurn !== 'object' ||
    candidate.startOfTurn === null ||
    !Array.isArray(candidate.undoStack) ||
    !Array.isArray(candidate.rewindStack)
  ) {
    return false;
  }
  if (
    typeof candidate.rewindCharges !== 'number' ||
    !Number.isInteger(candidate.rewindCharges) ||
    candidate.rewindCharges < 0 ||
    candidate.rewindCharges > INITIAL_REWIND_CHARGES
  ) {
    return false;
  }
  if (
    typeof candidate.rewindsUsed !== 'number' ||
    !Number.isInteger(candidate.rewindsUsed) ||
    candidate.rewindsUsed < 0 ||
    candidate.rewindsUsed > INITIAL_REWIND_CHARGES ||
    candidate.rewindCharges + candidate.rewindsUsed > INITIAL_REWIND_CHARGES
  ) {
    return false;
  }
  return true;
}

function cloneAttempt(attempt: AttemptSnapshot): AttemptSnapshot {
  return {
    state: attempt.state,
    undoStack: [...attempt.undoStack],
    rewindStack: [...attempt.rewindStack],
    startOfTurn: attempt.startOfTurn,
    rewindCharges: attempt.rewindCharges,
    rewindsUsed: attempt.rewindsUsed,
  };
}

function createInitialAttempt(level: LevelData): AttemptSnapshot {
  const state = levelToGameState(level);
  return {
    state,
    undoStack: [],
    rewindStack: [],
    startOfTurn: state,
    rewindCharges: INITIAL_REWIND_CHARGES,
    rewindsUsed: 0,
  };
}

export function createGameStore(
  level: LevelData = requireLevel('L1'),
  options: CreateGameStoreOptions = {},
): GameStore {
  const initial =
    options.attempt && isSnapshotCandidate(options.attempt)
      ? cloneAttempt(options.attempt)
      : createInitialAttempt(level);

  let state = initial.state;
  let undoStack: readonly GameState[] = [...initial.undoStack];
  let rewindStack: readonly GameState[] = [...initial.rewindStack];
  let startOfTurn = initial.startOfTurn;
  let rewindCharges = initial.rewindCharges;
  let rewindsUsed = initial.rewindsUsed;
  let lastEvents: readonly GameEvent[] = [];
  let cachedPreview: PreviewResult | null = null;
  const listeners = new Set<StoreListener>();

  const isTerminal = (): boolean => state.won || state.lost;

  const getPreview = (): PreviewResult => {
    if (cachedPreview === null) {
      cachedPreview = preview(state);
    }
    return cachedPreview;
  };

  const canUndo = (): boolean => !isTerminal() && undoStack.length > 0;

  const canRewind = (): boolean =>
    !state.won && rewindCharges > 0 && rewindStack.length > 0;

  const getSnapshot = (): StoreSnapshot => ({
    level,
    state,
    preview: getPreview(),
    lastEvents,
    locked: isTerminal(),
    undoAvailable: canUndo(),
    rewindAvailable: canRewind(),
    undoDepth: undoStack.length,
    rewindCharges,
    rewindsUsed,
  });

  const emit = (): void => {
    const snapshot = getSnapshot();
    for (const listener of [...listeners]) {
      listener(snapshot);
    }
  };

  const restoreAttempt = (attempt: AttemptSnapshot): boolean => {
    if (!isSnapshotCandidate(attempt)) {
      return false;
    }
    const copy = cloneAttempt(attempt);
    state = copy.state;
    undoStack = copy.undoStack;
    rewindStack = copy.rewindStack;
    startOfTurn = copy.startOfTurn;
    rewindCharges = copy.rewindCharges;
    rewindsUsed = copy.rewindsUsed;
    lastEvents = [];
    cachedPreview = null;
    emit();
    return true;
  };

  return {
    level,
    getState: () => state,
    getPreview,
    getLastEvents: () => lastEvents,
    getSnapshot,
    isLocked: isTerminal,
    canUndo,
    canRewind,
    getUndoDepth: () => undoStack.length,
    getRewindCharges: () => rewindCharges,
    getRewindsUsed: () => rewindsUsed,
    dispatch(action: Action): ActionResult {
      if (isTerminal()) {
        return {
          ok: false,
          state,
          events: [],
          code: 'game-over',
          error: 'The level has already ended.',
        };
      }
      const result = applyAction(state, action);
      if (!result.ok) {
        return result;
      }

      if (action.type === 'endTurn') {
        const completedTurnStart = startOfTurn;
        if (!result.state.won) {
          rewindStack = [...rewindStack, completedTurnStart];
        }
        undoStack = [];
        state = result.state;
        startOfTurn = result.state.lost ? completedTurnStart : result.state;
      } else {
        undoStack = [...undoStack, state];
        state = result.state;
      }

      lastEvents = result.events;
      cachedPreview = null;
      emit();
      return result;
    },
    undo(): boolean {
      if (!canUndo()) {
        return false;
      }
      const previous = undoStack[undoStack.length - 1];
      if (!previous) {
        return false;
      }
      undoStack = undoStack.slice(0, -1);
      state = previous;
      lastEvents = [];
      cachedPreview = null;
      emit();
      return true;
    },
    rewind(): boolean {
      if (!canRewind()) {
        return false;
      }
      const target = rewindStack[rewindStack.length - 1];
      if (!target) {
        return false;
      }
      rewindStack = rewindStack.slice(0, -1);
      state = target;
      undoStack = [];
      startOfTurn = target;
      rewindCharges -= 1;
      rewindsUsed += 1;
      lastEvents = [];
      cachedPreview = null;
      emit();
      return true;
    },
    exportAttempt(): AttemptSnapshot {
      return {
        state,
        undoStack: [...undoStack],
        rewindStack: [...rewindStack],
        startOfTurn,
        rewindCharges,
        rewindsUsed,
      };
    },
    restoreAttempt,
    subscribe(listener: StoreListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
