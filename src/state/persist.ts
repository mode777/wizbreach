import { LEVELS, getLevel } from '../content/levels';
import { parseCoord } from '../rules/geometry';
import type {
  Coord,
  EnemyKind,
  GameState,
  WizardState,
} from '../rules/types';
import {
  DEFAULT_SETTINGS,
  SETTING_KEYS,
  type LevelBest,
  type Settings,
} from './session';
import {
  INITIAL_REWIND_CHARGES,
  type AttemptSnapshot,
} from './store';

/**
 * Single `localStorage` boundary for `wizbreach.v1`.
 *
 * Stores version-1 progression (stars/unlocks/settings) plus an optional active
 * attempt snapshot. Corrupt JSON, version mismatches, invalid fields, storage
 * exceptions, and oversized payloads fall back to defaults silently with no
 * console output. No other module touches storage APIs.
 */

export const SAVE_KEY = 'wizbreach.v1';
export const SAVE_VERSION = 1;
export const SAVE_MAX_BYTES = 50 * 1024;
const MAX_STACK_LENGTH = 500;

const ENEMY_KINDS: readonly EnemyKind[] = ['Mite', 'Spitter', 'Brute'];

export interface ActiveAttempt extends AttemptSnapshot {
  readonly levelId: string;
}

export interface SaveData {
  readonly version: typeof SAVE_VERSION;
  readonly unlocked: number;
  readonly best: Readonly<Record<string, LevelBest>>;
  readonly settings: Settings;
  readonly activeAttempt: ActiveAttempt | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function createDefaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    unlocked: 1,
    best: {},
    settings: { ...DEFAULT_SETTINGS },
    activeAttempt: null,
  };
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) {
    return storage;
  }
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    return localStorage;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCoord(value: unknown): value is Coord {
  if (!isRecord(value)) {
    return false;
  }
  const x = value.x;
  const y = value.y;
  return (
    typeof x === 'number' &&
    typeof y === 'number' &&
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 1 &&
    x <= 5 &&
    y >= 1 &&
    y <= 5
  );
}

function sameCoords(
  value: unknown,
  expected: readonly Coord[],
): value is readonly Coord[] {
  if (!Array.isArray(value) || value.length !== expected.length) {
    return false;
  }
  if (!value.every(isCoord)) {
    return false;
  }
  return expected.every((coord) =>
    value.some((item) => item.x === coord.x && item.y === coord.y),
  );
}

function isWizardState(value: unknown): value is WizardState {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.name === 'string' &&
    typeof value.x === 'number' &&
    typeof value.y === 'number' &&
    Number.isInteger(value.x) &&
    Number.isInteger(value.y) &&
    value.x >= 1 &&
    value.x <= 5 &&
    value.y >= 1 &&
    value.y <= 5 &&
    typeof value.moved === 'boolean' &&
    typeof value.cast === 'boolean'
  );
}

function isValidGameState(value: unknown, levelId: string): value is GameState {
  const level = getLevel(levelId);
  if (!level || !isRecord(value)) {
    return false;
  }
  if (!isRecord(value.wizards)) {
    return false;
  }
  const wizardKeys = Object.keys(level.wizards).sort();
  const stateWizardKeys = Object.keys(value.wizards).sort();
  if (
    wizardKeys.length !== stateWizardKeys.length ||
    wizardKeys.some((key, index) => key !== stateWizardKeys[index])
  ) {
    return false;
  }
  for (const key of wizardKeys) {
    const wizard = value.wizards[key];
    if (!isWizardState(wizard) || wizard.name !== key) {
      return false;
    }
  }

  if (!Array.isArray(value.enemies)) {
    return false;
  }
  const enemyIds = new Set<string>();
  for (const enemy of value.enemies) {
    if (!isRecord(enemy)) {
      return false;
    }
    const id = enemy.id;
    const kind = enemy.kind;
    const hp = enemy.hp;
    const maxHp = enemy.maxHp;
    if (
      typeof id !== 'string' ||
      enemyIds.has(id) ||
      typeof kind !== 'string' ||
      !ENEMY_KINDS.includes(kind as EnemyKind) ||
      typeof enemy.x !== 'number' ||
      typeof enemy.y !== 'number' ||
      !Number.isInteger(enemy.x) ||
      !Number.isInteger(enemy.y) ||
      enemy.x < 1 ||
      enemy.x > 5 ||
      enemy.y < 1 ||
      enemy.y > 5 ||
      typeof hp !== 'number' ||
      !Number.isInteger(hp) ||
      hp < 0 ||
      typeof maxHp !== 'number' ||
      !Number.isInteger(maxHp) ||
      maxHp <= 0 ||
      hp > maxHp
    ) {
      return false;
    }
    const canonical = level.enemies.find((item) => item.id === id);
    if (!canonical || canonical.kind !== kind || canonical.hp !== maxHp) {
      return false;
    }
    enemyIds.add(id);
  }

  const core = parseCoord(level.core.tile);
  if (!isCoord(value.core) || value.core.x !== core.x || value.core.y !== core.y) {
    return false;
  }
  if (
    !sameCoords(
      value.walls,
      level.walls.map((tile) => parseCoord(tile)),
    ) ||
    !sameCoords(
      value.rifts,
      level.rifts.map((tile) => parseCoord(tile)),
    )
  ) {
    return false;
  }
  if (value.ward !== null && !isCoord(value.ward)) {
    return false;
  }
  if (
    typeof value.coreMax !== 'number' ||
    value.coreMax !== level.core.hp ||
    typeof value.coreHp !== 'number' ||
    !Number.isInteger(value.coreHp) ||
    value.coreHp < 0 ||
    value.coreHp > value.coreMax ||
    typeof value.turn !== 'number' ||
    !Number.isInteger(value.turn) ||
    value.turn < 1 ||
    !Array.isArray(value.squad) ||
    value.squad.length !== level.squad.length ||
    value.squad.some((name, index) => name !== level.squad[index]) ||
    typeof value.won !== 'boolean' ||
    typeof value.lost !== 'boolean'
  ) {
    return false;
  }
  return true;
}

function parseAttempt(raw: unknown): ActiveAttempt | null {
  if (!isRecord(raw)) {
    return null;
  }
  const levelId = raw.levelId;
  if (typeof levelId !== 'string' || !getLevel(levelId)) {
    return null;
  }
  if (
    !isValidGameState(raw.state, levelId) ||
    raw.state.won ||
    !isValidGameState(raw.startOfTurn, levelId) ||
    !Array.isArray(raw.undoStack) ||
    !Array.isArray(raw.rewindStack) ||
    raw.undoStack.length > MAX_STACK_LENGTH ||
    raw.rewindStack.length > MAX_STACK_LENGTH
  ) {
    return null;
  }
  if (
    !raw.undoStack.every((state) => isValidGameState(state, levelId)) ||
    !raw.rewindStack.every((state) => isValidGameState(state, levelId))
  ) {
    return null;
  }
  const rewindCharges = raw.rewindCharges;
  const rewindsUsed = raw.rewindsUsed;
  if (
    typeof rewindCharges !== 'number' ||
    !Number.isInteger(rewindCharges) ||
    rewindCharges < 0 ||
    rewindCharges > INITIAL_REWIND_CHARGES ||
    typeof rewindsUsed !== 'number' ||
    !Number.isInteger(rewindsUsed) ||
    rewindsUsed < 0 ||
    rewindsUsed > INITIAL_REWIND_CHARGES ||
    rewindCharges + rewindsUsed > INITIAL_REWIND_CHARGES
  ) {
    return null;
  }

  return {
    levelId,
    state: raw.state,
    undoStack: raw.undoStack as GameState[],
    rewindStack: raw.rewindStack as GameState[],
    startOfTurn: raw.startOfTurn,
    rewindCharges,
    rewindsUsed,
  };
}

function parseUnlocked(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return 1;
  }
  return Math.min(LEVELS.length, Math.max(1, Math.trunc(raw)));
}

function parseBest(raw: unknown): Record<string, LevelBest> {
  const best: Record<string, LevelBest> = {};
  if (!isRecord(raw)) {
    return best;
  }
  for (const level of LEVELS) {
    const value = raw[level.id];
    if (!isRecord(value)) {
      continue;
    }
    const starsValue = value.stars;
    const turnsValue = value.bestTurns;
    const coreValue = value.bestCore;
    best[level.id] = {
      stars:
        typeof starsValue === 'number' &&
        Number.isInteger(starsValue) &&
        starsValue >= 0 &&
        starsValue <= 3
          ? starsValue
          : 0,
      bestTurns:
        typeof turnsValue === 'number' &&
        Number.isInteger(turnsValue) &&
        turnsValue >= 0
          ? turnsValue
          : null,
      bestCore:
        typeof coreValue === 'number' &&
        Number.isInteger(coreValue) &&
        coreValue >= 0
          ? coreValue
          : null,
    };
  }
  return best;
}

function parseSettings(raw: unknown): Settings {
  const settings = { ...DEFAULT_SETTINGS };
  if (!isRecord(raw)) {
    return settings;
  }
  for (const key of SETTING_KEYS) {
    const value = raw[key];
    if (typeof value === 'boolean') {
      settings[key] = value;
    }
  }
  return settings;
}

function parseSave(raw: unknown): SaveData {
  if (!isRecord(raw) || raw.version !== SAVE_VERSION) {
    return createDefaultSave();
  }
  const unlocked = parseUnlocked(raw.unlocked);
  const best = parseBest(raw.best);
  const settings = parseSettings(raw.settings);
  let activeAttempt = parseAttempt(raw.activeAttempt);
  if (activeAttempt) {
    const levelIndex = LEVELS.findIndex(
      (level) => level.id === activeAttempt?.levelId,
    );
    if (levelIndex < 0 || levelIndex >= unlocked) {
      activeAttempt = null;
    }
  }
  return {
    version: SAVE_VERSION,
    unlocked,
    best,
    settings,
    activeAttempt,
  };
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function stringifyWithinLimit(value: SaveData): string | null {
  try {
    const serialized = JSON.stringify(value);
    return byteLength(serialized) < SAVE_MAX_BYTES ? serialized : null;
  } catch {
    return null;
  }
}

export function loadSave(storage?: StorageLike | null): SaveData {
  const target = resolveStorage(storage);
  if (!target) {
    return createDefaultSave();
  }
  let serialized: string | null;
  try {
    serialized = target.getItem(SAVE_KEY);
  } catch {
    return createDefaultSave();
  }
  if (serialized === null) {
    return createDefaultSave();
  }
  try {
    return parseSave(JSON.parse(serialized));
  } catch {
    return createDefaultSave();
  }
}

export function saveSave(
  data: SaveData,
  storage?: StorageLike | null,
): boolean {
  const target = resolveStorage(storage);
  if (!target) {
    return false;
  }
  const serialized =
    stringifyWithinLimit(data) ??
    stringifyWithinLimit({ ...data, activeAttempt: null }) ??
    stringifyWithinLimit(createDefaultSave());
  if (serialized === null) {
    return false;
  }
  try {
    target.setItem(SAVE_KEY, serialized);
    return true;
  } catch {
    return false;
  }
}
