import { LEVELS } from '../content/levels';
import { COACH_MARKS } from '../content/reference';
import type { EnemyKind } from '../rules/types';

/**
 * In-memory session store.
 *
 * Tracks level unlocks, per-level best stars/results, five settings, seen
 * enemy/coach flags, and session elapsed time for the current page session.
 * Loaded progression can be seeded from `persist.ts`, but this module has no
 * `localStorage`/network access; persistence stays in the `persist.ts` boundary.
 */

export type SettingKey =
  | 'music'
  | 'sfx'
  | 'haptics'
  | 'reducedMotion'
  | 'labels';

export interface Settings {
  readonly music: boolean;
  readonly sfx: boolean;
  readonly haptics: boolean;
  readonly reducedMotion: boolean;
  readonly labels: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  music: true,
  sfx: true,
  haptics: true,
  reducedMotion: false,
  labels: false,
};

export const SETTING_KEYS: readonly SettingKey[] = [
  'music',
  'sfx',
  'haptics',
  'reducedMotion',
  'labels',
];

export interface LevelBest {
  readonly stars: number;
  readonly bestTurns: number | null;
  readonly bestCore: number | null;
}

export interface WinRecord {
  readonly stars: number;
  readonly turns: number;
  readonly coreHp: number;
  readonly coreMax: number;
  readonly rewinds?: number;
}

export interface SessionSnapshot {
  readonly unlocked: readonly string[];
  readonly best: Readonly<Record<string, LevelBest>>;
  readonly settings: Settings;
  readonly seenEnemies: readonly EnemyKind[];
  readonly seenCoachLevels: readonly string[];
  readonly startedAt: number;
  readonly now: number;
  readonly elapsedMs: number;
  readonly elapsedLabel: string;
  readonly totalStars: number;
  readonly gildedWardUnlocked: boolean;
}

export interface SessionProgression {
  readonly unlocked: number;
  readonly best: Readonly<Record<string, LevelBest>>;
  readonly settings: Settings;
}

export interface SessionOptions {
  readonly clock?: () => number;
  readonly levelIds?: readonly string[];
  readonly progress?: Partial<SessionProgression>;
}

export type SessionListener = (snapshot: SessionSnapshot) => void;

export interface Session {
  readonly settings: Settings;
  readonly totalStars: number;
  readonly gildedWardUnlocked: boolean;
  readonly unlocked: readonly string[];
  readonly state: SessionSnapshot;
  readonly snapshot: SessionSnapshot;
  getState(): SessionSnapshot;
  getSnapshot(): SessionSnapshot;
  subscribe(listener: SessionListener): () => void;
  isUnlocked(levelId: string): boolean;
  getBest(levelId: string): LevelBest;
  recordWin(levelId: string, result: WinRecord): LevelBest;
  getTotalStars(): number;
  isGildedWardUnlocked(): boolean;
  getSettings(): Settings;
  getSetting(key: SettingKey): boolean;
  setSetting(key: SettingKey, value: boolean): void;
  updateSettings(partial: Partial<Settings>): void;
  toggleSetting(key: SettingKey): boolean;
  hasSeenEnemy(kind: EnemyKind): boolean;
  markEnemySeen(kind: EnemyKind): boolean;
  hasSeenCoachMarks(levelId: string): boolean;
  hasSeenCoachMark(levelId: string, index?: number): boolean;
  hasSeenCoach(levelId: string, index?: number): boolean;
  markCoachMarkSeen(levelId: string, index: number): boolean;
  markCoachSeen(levelId: string, index: number): boolean;
  claimCoachMarks(levelId: string): readonly string[];
  getElapsedMs(): number;
  getElapsedLabel(): string;
  getProgression(): SessionProgression;
}

const EMPTY_BEST: LevelBest = { stars: 0, bestTurns: null, bestCore: null };

/** Format milliseconds as HH:MM:SS for session time displays. */
export function formatElapsedTime(ms: number): string {
  const safe = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

function normalizeUnlockedCount(
  value: unknown,
  maxLevels: number,
): number {
  if (maxLevels <= 0) {
    return 0;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 1;
  }
  const count = Math.trunc(value);
  return Math.min(maxLevels, Math.max(1, count));
}

function normalizeSettings(input: unknown): Settings {
  const next = { ...DEFAULT_SETTINGS };
  if (typeof input !== 'object' || input === null) {
    return next;
  }
  const record = input as Partial<Record<SettingKey, unknown>>;
  for (const key of SETTING_KEYS) {
    const value = record[key];
    if (typeof value === 'boolean') {
      next[key] = value;
    }
  }
  return next;
}

function normalizeBest(
  input: unknown,
  levelIds: readonly string[],
): Record<string, LevelBest> {
  const normalized: Record<string, LevelBest> = {};
  if (typeof input !== 'object' || input === null) {
    return normalized;
  }
  const record = input as Record<string, unknown>;
  for (const levelId of levelIds) {
    const raw = record[levelId];
    if (typeof raw !== 'object' || raw === null) {
      continue;
    }
    const item = raw as Partial<LevelBest>;
    const starsValue =
      typeof item.stars === 'number' && Number.isFinite(item.stars)
        ? Math.min(3, Math.max(0, Math.trunc(item.stars)))
        : 0;
    const bestTurns =
      typeof item.bestTurns === 'number' &&
      Number.isFinite(item.bestTurns) &&
      item.bestTurns >= 0
        ? Math.trunc(item.bestTurns)
        : null;
    const bestCore =
      typeof item.bestCore === 'number' &&
      Number.isFinite(item.bestCore) &&
      item.bestCore >= 0
        ? Math.trunc(item.bestCore)
        : null;
    normalized[levelId] = {
      stars: starsValue,
      bestTurns,
      bestCore,
    };
  }
  return normalized;
}

export function createSession(options: SessionOptions = {}): Session {
  const clock = options.clock ?? (() => Date.now());
  const levelIds = options.levelIds ?? LEVELS.map((level) => level.id);
  const startedAt = clock();
  const unlockedCount = normalizeUnlockedCount(
    options.progress?.unlocked,
    levelIds.length,
  );

  let unlocked = new Set<string>(levelIds.slice(0, unlockedCount));
  let best: Record<string, LevelBest> = normalizeBest(
    options.progress?.best,
    levelIds,
  );
  let settings: Settings = normalizeSettings(options.progress?.settings);
  let seenEnemies = new Set<EnemyKind>();
  let seenCoachLevels = new Set<string>();
  let seenCoachKeys = new Set<string>();
  const listeners = new Set<SessionListener>();

  const getBestValue = (levelId: string): LevelBest =>
    best[levelId] ?? EMPTY_BEST;

  const getTotalStars = (): number => {
    let total = 0;
    for (const levelId of levelIds) {
      total += getBestValue(levelId).stars;
    }
    return total;
  };

  const getSnapshot = (): SessionSnapshot => {
    const now = clock();
    const elapsedMs = Math.max(0, now - startedAt);
    const totalStars = getTotalStars();
    return {
      unlocked: [...unlocked],
      best: { ...best },
      settings,
      seenEnemies: [...seenEnemies],
      seenCoachLevels: [...seenCoachLevels],
      startedAt,
      now,
      elapsedMs,
      elapsedLabel: formatElapsedTime(elapsedMs),
      totalStars,
      gildedWardUnlocked: totalStars >= levelIds.length * 3 && levelIds.length > 0,
    };
  };

  const emit = (): void => {
    const snapshot = getSnapshot();
    for (const listener of [...listeners]) {
      listener(snapshot);
    }
  };

  const recordWin = (levelId: string, result: WinRecord): LevelBest => {
    const previous = getBestValue(levelId);
    const stars = Math.max(0, Math.min(3, Math.trunc(result.stars)));
    const nextBest: LevelBest = {
      stars: Math.max(previous.stars, stars),
      bestTurns:
        previous.bestTurns === null
          ? result.turns
          : Math.min(previous.bestTurns, result.turns),
      bestCore:
        previous.bestCore === null
          ? result.coreHp
          : Math.max(previous.bestCore, result.coreHp),
    };
    best = { ...best, [levelId]: nextBest };

    const index = levelIds.indexOf(levelId);
    if (index >= 0 && index + 1 < levelIds.length) {
      const next = new Set(unlocked);
      const nextId = levelIds[index + 1];
      if (nextId) {
        next.add(nextId);
      }
      unlocked = next;
    }
    emit();
    return nextBest;
  };

  const setSetting = (key: SettingKey, value: boolean): void => {
    if (settings[key] === value) {
      return;
    }
    settings = { ...settings, [key]: value };
    emit();
  };

  const updateSettings = (partial: Partial<Settings>): void => {
    let changed = false;
    const next = { ...settings };
    for (const key of SETTING_KEYS) {
      const value = partial[key];
      if (value !== undefined && next[key] !== value) {
        next[key] = value;
        changed = true;
      }
    }
    if (!changed) {
      return;
    }
    settings = next;
    emit();
  };

  const toggleSetting = (key: SettingKey): boolean => {
    const next = !settings[key];
    setSetting(key, next);
    return next;
  };

  const markEnemySeen = (kind: EnemyKind): boolean => {
    if (seenEnemies.has(kind)) {
      return false;
    }
    const next = new Set(seenEnemies);
    next.add(kind);
    seenEnemies = next;
    emit();
    return true;
  };

  const claimCoachMarks = (levelId: string): readonly string[] => {
    const marks = COACH_MARKS[levelId] ?? [];
    if (marks.length === 0 || seenCoachLevels.has(levelId)) {
      return [];
    }
    const nextLevels = new Set(seenCoachLevels);
    nextLevels.add(levelId);
    seenCoachLevels = nextLevels;
    const nextKeys = new Set(seenCoachKeys);
    marks.forEach((_, index) => nextKeys.add(`${levelId}:${index}`));
    seenCoachKeys = nextKeys;
    emit();
    return marks;
  };

  const markCoachMarkSeen = (levelId: string, index: number): boolean => {
    const key = `${levelId}:${index}`;
    if (seenCoachKeys.has(key)) {
      return false;
    }
    const nextKeys = new Set(seenCoachKeys);
    nextKeys.add(key);
    seenCoachKeys = nextKeys;
    const marks = COACH_MARKS[levelId] ?? [];
    if (marks.length > 0 && marks.every((_, i) => nextKeys.has(`${levelId}:${i}`))) {
      const nextLevels = new Set(seenCoachLevels);
      nextLevels.add(levelId);
      seenCoachLevels = nextLevels;
    }
    emit();
    return true;
  };

  const session: Session = {
    get settings(): Settings {
      return settings;
    },
    get totalStars(): number {
      return getTotalStars();
    },
    get gildedWardUnlocked(): boolean {
      return getTotalStars() >= levelIds.length * 3 && levelIds.length > 0;
    },
    get unlocked(): readonly string[] {
      return [...unlocked];
    },
    get state(): SessionSnapshot {
      return getSnapshot();
    },
    get snapshot(): SessionSnapshot {
      return getSnapshot();
    },
    getState: getSnapshot,
    getSnapshot,
    subscribe(listener: SessionListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    isUnlocked: (levelId: string): boolean => unlocked.has(levelId),
    getBest: getBestValue,
    recordWin,
    getTotalStars,
    isGildedWardUnlocked: (): boolean =>
      getTotalStars() >= levelIds.length * 3 && levelIds.length > 0,
    getSettings: (): Settings => settings,
    getSetting: (key: SettingKey): boolean => settings[key],
    setSetting,
    updateSettings,
    toggleSetting,
    hasSeenEnemy: (kind: EnemyKind): boolean => seenEnemies.has(kind),
    markEnemySeen,
    hasSeenCoachMarks: (levelId: string): boolean => seenCoachLevels.has(levelId),
    hasSeenCoachMark: (levelId: string, index?: number): boolean =>
      index === undefined
        ? seenCoachLevels.has(levelId)
        : seenCoachKeys.has(`${levelId}:${index}`),
    hasSeenCoach: (levelId: string, index?: number): boolean =>
      index === undefined
        ? seenCoachLevels.has(levelId)
        : seenCoachKeys.has(`${levelId}:${index}`),
    markCoachMarkSeen,
    markCoachSeen: markCoachMarkSeen,
    claimCoachMarks,
    getElapsedMs: (): number => Math.max(0, clock() - startedAt),
    getElapsedLabel: (): string => formatElapsedTime(clock() - startedAt),
    getProgression: (): SessionProgression => {
      const count = levelIds.reduce(
        (total, levelId) => total + (unlocked.has(levelId) ? 1 : 0),
        0,
      );
      return {
        unlocked: count,
        best: { ...best },
        settings: { ...settings },
      };
    },
  };

  return session;
}
