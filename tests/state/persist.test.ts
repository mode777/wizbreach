import { describe, expect, it, vi } from 'vitest';
import { createGameStore } from '../../src/state/store';
import { requireLevel } from '../../src/content/levels';
import {
  SAVE_KEY,
  SAVE_MAX_BYTES,
  SAVE_VERSION,
  createDefaultSave,
  loadSave,
  saveSave,
  type ActiveAttempt,
  type SaveData,
  type StorageLike,
} from '../../src/state/persist';
import { DEFAULT_SETTINGS } from '../../src/state/session';

class MemoryStorage implements StorageLike {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function sampleAttempt(): ActiveAttempt {
  const store = createGameStore(requireLevel('L1'));
  store.dispatch({ type: 'bolt', wizard: 'Gust', target: 'M1' });
  store.dispatch({ type: 'endTurn' });
  return { levelId: 'L1', ...store.exportAttempt() };
}

function sampleSave(attempt: ActiveAttempt | null = sampleAttempt()): SaveData {
  return {
    version: SAVE_VERSION,
    unlocked: 3,
    best: {
      L1: { stars: 3, bestTurns: 2, bestCore: 3 },
      L2: { stars: 2, bestTurns: 3, bestCore: 2 },
    },
    settings: {
      music: false,
      sfx: true,
      haptics: false,
      reducedMotion: true,
      labels: true,
    },
    activeAttempt: attempt,
  };
}

describe('persistence wizbreach.v1 (T3–T4)', () => {
  it('round-trips progression, settings, and a valid active attempt', () => {
    const storage = new MemoryStorage();
    const save = sampleSave();
    expect(saveSave(save, storage)).toBe(true);
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();
    expect(loadSave(storage)).toEqual(save);
  });

  it('returns defaults silently for missing, malformed, and version-mismatched data', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(loadSave(new MemoryStorage())).toEqual(createDefaultSave());

    const malformed = new MemoryStorage();
    malformed.setItem(SAVE_KEY, '{not json');
    expect(loadSave(malformed)).toEqual(createDefaultSave());

    const wrongVersion = new MemoryStorage();
    wrongVersion.setItem(
      SAVE_KEY,
      JSON.stringify({ ...sampleSave(), version: 2 }),
    );
    expect(loadSave(wrongVersion)).toEqual(createDefaultSave());

    expect(errorSpy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('defaults missing/invalid fields and drops an invalid active attempt silently', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const storage = new MemoryStorage();
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({
        version: SAVE_VERSION,
        unlocked: 99,
        best: {
          L1: { stars: 7, bestTurns: 'two', bestCore: 3 },
          BOGUS: { stars: 3, bestTurns: 1, bestCore: 1 },
        },
        settings: { music: false, labels: 'yes' },
        activeAttempt: { levelId: 'L2', state: { broken: true } },
      }),
    );
    const loaded = loadSave(storage);
    expect(loaded.unlocked).toBe(5);
    expect(loaded.best).toEqual({
      L1: { stars: 0, bestTurns: null, bestCore: 3 },
    });
    expect(loaded.settings).toEqual({
      ...DEFAULT_SETTINGS,
      music: false,
    });
    expect(loaded.activeAttempt).toBeNull();

    const missing = new MemoryStorage();
    missing.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION }));
    expect(loadSave(missing)).toEqual(createDefaultSave());

    // A structurally invalid attempt (wrong canonical squad/enemy) is hidden.
    const badAttempt = sampleSave();
    const corruptedAttempt = {
      ...badAttempt,
      activeAttempt: {
        ...badAttempt.activeAttempt!,
        state: {
          ...badAttempt.activeAttempt!.state,
          enemies: [
            {
              id: 'NO_SUCH_ENEMY',
              kind: 'Mite',
              x: 1,
              y: 1,
              hp: 1,
              maxHp: 1,
            },
          ],
        },
      },
    };
    const attemptStorage = new MemoryStorage();
    attemptStorage.setItem(SAVE_KEY, JSON.stringify(corruptedAttempt));
    expect(loadSave(attemptStorage).activeAttempt).toBeNull();
    expect(errorSpy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('handles storage exceptions without throwing or logging', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const throwingRead: StorageLike = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {},
    };
    expect(loadSave(throwingRead)).toEqual(createDefaultSave());

    const throwingWrite: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(saveSave(sampleSave(), throwingWrite)).toBe(false);
    expect(errorSpy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('guards the saved value under 50 KB by dropping an oversized attempt', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const storage = new MemoryStorage();
    const attempt = sampleAttempt();
    const oversized: SaveData = {
      ...sampleSave({
        ...attempt,
        undoStack: Array.from({ length: 600 }, () => attempt.state),
      }),
    };
    expect(saveSave(oversized, storage)).toBe(true);
    const raw = storage.getItem(SAVE_KEY);
    expect(raw).not.toBeNull();
    expect(new TextEncoder().encode(raw ?? '').length).toBeLessThan(
      SAVE_MAX_BYTES,
    );
    const loaded = loadSave(storage);
    expect(loaded.activeAttempt).toBeNull();
    expect(loaded.unlocked).toBe(3);
    expect(loaded.best.L1?.stars).toBe(3);
    expect(loaded.settings.music).toBe(false);
    expect(errorSpy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
