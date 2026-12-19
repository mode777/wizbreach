import { formatCoord, tryParseCoord } from '../rules/geometry';
import type { Coord, EnemyKind } from '../rules/types';
import type {
  ContentIssue,
  ContentResult,
  LevelData,
} from './types';
import { parseWalkthrough } from './walkthrough';

export const BASE_ENEMY_HP: Readonly<Record<EnemyKind, number>> = {
  Mite: 1,
  Spitter: 2,
  Brute: 4,
};

function isEnemyKind(value: string): value is EnemyKind {
  return value === 'Mite' || value === 'Spitter' || value === 'Brute';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function issue(path: string, message: string): ContentIssue {
  return { path, message };
}

export function formatIssues(errors: readonly ContentIssue[]): string {
  return errors.map((error) => `${error.path}: ${error.message}`).join('\n');
}

function parseTileField(
  value: unknown,
  path: string,
  errors: ContentIssue[],
): Coord | null {
  if (typeof value !== 'string') {
    errors.push(issue(path, 'Expected a tile coordinate string.'));
    return null;
  }
  const coord = tryParseCoord(value);
  if (!coord) {
    errors.push(
      issue(path, `Invalid tile coordinate "${value}" (expected A-E and 1-5).`),
    );
    return null;
  }
  return coord;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function validateStringArray(
  value: unknown,
  path: string,
  errors: ContentIssue[],
): readonly string[] {
  if (!Array.isArray(value)) {
    errors.push(issue(path, 'Expected an array of strings.'));
    return [];
  }
  const result: string[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const item = value[index];
    if (typeof item !== 'string') {
      errors.push(issue(`${path}[${index}]`, 'Expected a string.'));
      continue;
    }
    result.push(item);
  }
  return result;
}

function validateQuips(
  value: unknown,
  path: string,
  errors: ContentIssue[],
): void {
  if (!isRecord(value)) {
    errors.push(issue(path, 'Expected an object.'));
    return;
  }
  for (const key of Object.keys(value)) {
    if (key !== 'start') {
      errors.push(issue(`${path}.${key}`, `Unknown quip key "${key}".`));
    }
  }
  if (!('start' in value) || value.start === undefined) {
    return;
  }
  if (!Array.isArray(value.start)) {
    errors.push(issue(`${path}.start`, 'Expected an array of strings.'));
    return;
  }
  for (let index = 0; index < value.start.length; index += 1) {
    const line = value.start[index];
    if (typeof line !== 'string' || line.trim() === '') {
      errors.push(
        issue(`${path}.start[${index}]`, 'Expected a non-empty string.'),
      );
    }
  }
}

function validateLevelDataAt(
  input: unknown,
  basePath: string,
): ContentResult<LevelData> {
  if (!isRecord(input)) {
    return {
      ok: false,
      errors: [issue(basePath, 'Level data must be an object.')],
    };
  }

  const errors: ContentIssue[] = [];
  const at = (key: string): string => `${basePath}.${key}`;

  if (typeof input.id !== 'string' || input.id.trim() === '') {
    errors.push(issue(at('id'), 'Expected a non-empty string level id.'));
  }
  if (typeof input.name !== 'string' || input.name.trim() === '') {
    errors.push(issue(at('name'), 'Expected a non-empty string name.'));
  }
  if (!isPositiveInteger(input.par)) {
    errors.push(issue(at('par'), 'Expected a positive integer Par.'));
  }

  const occupied = new Map<string, { readonly path: string; readonly label: string }>();
  const claim = (coord: Coord, path: string, label: string): void => {
    const key = formatCoord(coord);
    const existing = occupied.get(key);
    if (existing) {
      errors.push(
        issue(
          path,
          `${label} overlaps ${existing.label} at ${key} (also used at ${existing.path}).`,
        ),
      );
      return;
    }
    occupied.set(key, { path, label });
  };

  // Core placement and HP.
  if (!isRecord(input.core)) {
    errors.push(issue(at('core'), 'Expected an object with tile and hp.'));
  } else {
    const coreCoord = parseTileField(input.core.tile, at('core.tile'), errors);
    if (coreCoord) {
      claim(coreCoord, at('core.tile'), 'Core');
    }
    if (!isPositiveInteger(input.core.hp)) {
      errors.push(issue(at('core.hp'), 'Expected a positive integer Core HP.'));
    }
  }

  // Terrain.
  const walls = validateStringArray(input.walls, at('walls'), errors);
  for (let index = 0; index < walls.length; index += 1) {
    const tile = walls[index];
    if (tile === undefined) {
      continue;
    }
    const coord = parseTileField(tile, `${at('walls')}[${index}]`, errors);
    if (coord) {
      claim(coord, `${at('walls')}[${index}]`, 'Wall');
    }
  }

  const rifts = validateStringArray(input.rifts, at('rifts'), errors);
  for (let index = 0; index < rifts.length; index += 1) {
    const tile = rifts[index];
    if (tile === undefined) {
      continue;
    }
    const coord = parseTileField(tile, `${at('rifts')}[${index}]`, errors);
    if (coord) {
      claim(coord, `${at('rifts')}[${index}]`, 'Rift');
    }
  }

  // Squad and wizard starts.
  const squad = validateStringArray(input.squad, at('squad'), errors);
  const squadSet = new Set<string>();
  for (let index = 0; index < squad.length; index += 1) {
    const member = squad[index];
    if (member === undefined) {
      continue;
    }
    if (member.trim() === '') {
      errors.push(
        issue(`${at('squad')}[${index}]`, 'Squad member cannot be empty.'),
      );
      continue;
    }
    if (squadSet.has(member)) {
      errors.push(
        issue(`${at('squad')}[${index}]`, `Duplicate squad member "${member}".`),
      );
      continue;
    }
    squadSet.add(member);
  }

  const wizardNames = new Set<string>();
  if (!isRecord(input.wizards)) {
    errors.push(issue(at('wizards'), 'Expected an object of wizard start tiles.'));
  } else {
    for (const [name, tile] of Object.entries(input.wizards)) {
      const wizardPath = `${at('wizards')}.${name}`;
      if (name.trim() === '') {
        errors.push(issue(wizardPath, 'Wizard name cannot be empty.'));
      } else {
        wizardNames.add(name);
      }
      const coord = parseTileField(tile, wizardPath, errors);
      if (coord) {
        claim(coord, wizardPath, `Wizard ${name}`);
      }
    }
    for (const member of squadSet) {
      if (!wizardNames.has(member)) {
        errors.push(
          issue(at('wizards'), `Squad member "${member}" has no wizard start tile.`),
        );
      }
    }
    for (const name of wizardNames) {
      if (!squadSet.has(name)) {
        errors.push(
          issue(at('wizards'), `Wizard "${name}" is not in the declared squad.`),
        );
      }
    }
  }

  // Enemies.
  if (!Array.isArray(input.enemies)) {
    errors.push(issue(at('enemies'), 'Expected an array of enemies.'));
  } else {
    const enemyIds = new Set<string>();
    for (let index = 0; index < input.enemies.length; index += 1) {
      const enemy = input.enemies[index];
      const enemyPath = `${at('enemies')}[${index}]`;
      if (!isRecord(enemy)) {
        errors.push(issue(enemyPath, 'Expected an enemy object.'));
        continue;
      }
      if (typeof enemy.id !== 'string' || enemy.id.trim() === '') {
        errors.push(
          issue(`${enemyPath}.id`, 'Expected a non-empty string enemy id.'),
        );
      } else if (enemyIds.has(enemy.id)) {
        errors.push(
          issue(`${enemyPath}.id`, `Duplicate enemy id "${enemy.id}".`),
        );
      } else {
        enemyIds.add(enemy.id);
      }

      let kind: EnemyKind | null = null;
      if (typeof enemy.kind !== 'string' || !isEnemyKind(enemy.kind)) {
        errors.push(
          issue(
            `${enemyPath}.kind`,
            `Unknown enemy kind "${String(enemy.kind)}" (expected Mite, Spitter, or Brute).`,
          ),
        );
      } else {
        kind = enemy.kind;
      }

      const coord = parseTileField(enemy.tile, `${enemyPath}.tile`, errors);
      if (coord) {
        claim(
          coord,
          `${enemyPath}.tile`,
          `Enemy ${typeof enemy.id === 'string' ? enemy.id : index}`,
        );
      }

      if (!isPositiveInteger(enemy.hp)) {
        errors.push(
          issue(`${enemyPath}.hp`, 'Expected positive integer enemy HP.'),
        );
      } else if (kind !== null && enemy.hp !== BASE_ENEMY_HP[kind]) {
        errors.push(
          issue(
            `${enemyPath}.hp`,
            `${kind} base HP must be ${BASE_ENEMY_HP[kind]}, got ${enemy.hp}.`,
          ),
        );
      }
    }
  }

  // Walkthrough grammar.
  if (!Array.isArray(input.walkthrough)) {
    errors.push(issue(at('walkthrough'), 'Expected an array of action lines.'));
  } else {
    const parsed = parseWalkthrough(input.walkthrough, at('walkthrough'));
    if (!parsed.ok) {
      errors.push(...parsed.errors);
    }
  }

  // Optional quips.
  if ('quips' in input && input.quips !== undefined) {
    validateQuips(input.quips, at('quips'), errors);
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, value: input as unknown as LevelData };
}

/**
 * Validate one level against the GDD §10.3 schema and board rules.
 */
export function validateLevelData(
  input: unknown,
  basePath = 'level',
): ContentResult<LevelData> {
  return validateLevelDataAt(input, basePath);
}

/**
 * Validate an ordered set of levels, including unique level IDs across the set.
 */
export function validateLevelSet(
  levels: readonly unknown[],
  basePath = 'levels',
): ContentResult<readonly LevelData[]> {
  if (!Array.isArray(levels)) {
    return {
      ok: false,
      errors: [issue(basePath, 'Expected an array of level objects.')],
    };
  }
  const errors: ContentIssue[] = [];
  const firstIndexById = new Map<string, number>();
  for (let index = 0; index < levels.length; index += 1) {
    const raw = levels[index];
    if (
      isRecord(raw) &&
      typeof raw.id === 'string' &&
      raw.id.trim() !== ''
    ) {
      const first = firstIndexById.get(raw.id);
      if (first !== undefined) {
        errors.push(
          issue(
            `${basePath}[${index}].id`,
            `Duplicate level id "${raw.id}" (also used by ${basePath}[${first}]).`,
          ),
        );
      } else {
        firstIndexById.set(raw.id, index);
      }
    }
  }

  const values: LevelData[] = [];
  for (let index = 0; index < levels.length; index += 1) {
    const result = validateLevelDataAt(
      levels[index],
      `${basePath}[${index}]`,
    );
    if (!result.ok) {
      errors.push(...result.errors);
    } else {
      values.push(result.value);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, value: values };
}

export const validateLevels = validateLevelSet;

export function assertValidLevels(
  levels: readonly unknown[],
  basePath = 'levels',
): readonly LevelData[] {
  const result = validateLevelSet(levels, basePath);
  if (!result.ok) {
    throw new Error(`Invalid level data:\n${formatIssues(result.errors)}`);
  }
  return result.value;
}
