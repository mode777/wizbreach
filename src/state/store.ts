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
 * Minimal immutable snapshot store for the Stage 4 L1 slice.
 *
 * Actions flow through the pure rules engine; the store locks permanently on
 * victory/defeat. Undo/Rewind/Retry, persistence, and `localStorage` are
 * deferred to a later stage.
 */

export interface StoreSnapshot {
  readonly level: LevelData;
  readonly state: GameState;
  readonly preview: PreviewResult;
  readonly lastEvents: readonly GameEvent[];
  readonly locked: boolean;
}

export type StoreListener = (snapshot: StoreSnapshot) => void;

export interface GameStore {
  readonly level: LevelData;
  getState(): GameState;
  getPreview(): PreviewResult;
  getLastEvents(): readonly GameEvent[];
  getSnapshot(): StoreSnapshot;
  isLocked(): boolean;
  dispatch(action: Action): ActionResult;
  subscribe(listener: StoreListener): () => void;
}

export function createGameStore(
  level: LevelData = requireLevel('L1'),
): GameStore {
  let state = levelToGameState(level);
  let lastEvents: readonly GameEvent[] = [];
  let cachedPreview: PreviewResult | null = null;
  const listeners = new Set<StoreListener>();

  const getPreview = (): PreviewResult => {
    if (cachedPreview === null) {
      cachedPreview = preview(state);
    }
    return cachedPreview;
  };

  const getSnapshot = (): StoreSnapshot => ({
    level,
    state,
    preview: getPreview(),
    lastEvents,
    locked: state.won || state.lost,
  });

  return {
    level,
    getState: () => state,
    getPreview,
    getLastEvents: () => lastEvents,
    getSnapshot,
    isLocked: () => state.won || state.lost,
    dispatch(action: Action): ActionResult {
      if (state.won || state.lost) {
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
      state = result.state;
      lastEvents = result.events;
      cachedPreview = null;
      const snapshot = getSnapshot();
      for (const listener of [...listeners]) {
        listener(snapshot);
      }
      return result;
    },
    subscribe(listener: StoreListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
