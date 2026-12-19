import L1 from './levels/L1.json';
import L2 from './levels/L2.json';
import L3 from './levels/L3.json';
import L4 from './levels/L4.json';
import L5 from './levels/L5.json';
import { parseCoord } from '../rules/geometry';
import type {
  EnemyState,
  GameState,
  WizardState,
} from '../rules/types';
import type { LevelData } from './types';
import {
  assertValidLevels,
  formatIssues,
  validateLevelData,
} from './validate';

const CANONICAL_LEVEL_INPUTS: readonly unknown[] = [L1, L2, L3, L4, L5];

/**
 * Validate the canonical L1–L5 level set (or a supplied replacement) and
 * return the ordered validated levels. Throws with every validation issue.
 */
export function assertCanonicalLevels(
  levels: readonly unknown[] = CANONICAL_LEVEL_INPUTS,
): readonly LevelData[] {
  return assertValidLevels(levels);
}

/** Canonical L1–L5 content, validated on module load. */
export const LEVELS: readonly LevelData[] = assertCanonicalLevels();

export function getLevel(id: string): LevelData | undefined {
  return LEVELS.find((level) => level.id === id);
}

export function requireLevel(id: string): LevelData {
  const level = getLevel(id);
  if (!level) {
    throw new Error(`Unknown level id: ${id}.`);
  }
  return level;
}

/**
 * Build the initial turn-1 GameState for a validated level definition. Invalid
 * input throws with the validation issues so bad content surfaces clearly.
 */
export function levelToGameState(input: unknown): GameState {
  const result = validateLevelData(input);
  if (!result.ok) {
    throw new Error(`Invalid level data:\n${formatIssues(result.errors)}`);
  }
  const level = result.value;

  const wizards: Record<string, WizardState> = {};
  for (const [name, tile] of Object.entries(level.wizards)) {
    const coord = parseCoord(tile);
    wizards[name] = {
      name,
      x: coord.x,
      y: coord.y,
      moved: false,
      cast: false,
    };
  }

  const enemies: EnemyState[] = level.enemies.map((enemy) => {
    const coord = parseCoord(enemy.tile);
    return {
      id: enemy.id,
      kind: enemy.kind as EnemyState['kind'],
      x: coord.x,
      y: coord.y,
      hp: enemy.hp,
      maxHp: enemy.hp,
    };
  });

  return {
    wizards,
    enemies,
    walls: level.walls.map(parseCoord),
    rifts: level.rifts.map(parseCoord),
    core: parseCoord(level.core.tile),
    coreHp: level.core.hp,
    coreMax: level.core.hp,
    ward: null,
    turn: 1,
    squad: [...level.squad],
    won: false,
    lost: false,
  };
}
