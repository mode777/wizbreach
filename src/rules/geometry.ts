import type {
  Coord,
  Direction,
  EnemyKind,
  GameState,
  WizardState,
} from './types';

export const BOARD_SIZE = 5;

export const DIRECTIONS: readonly Direction[] = ['N', 'E', 'S', 'W'];

export const DIRECTION_DELTAS: Readonly<Record<Direction, Coord>> = {
  N: { x: 0, y: 1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: -1 },
  W: { x: -1, y: 0 },
};

export type Occupant =
  | { readonly kind: 'wizard'; readonly wizard: string }
  | {
      readonly kind: 'enemy';
      readonly enemyId: string;
      readonly enemyKind: EnemyKind;
    };

export function isDirection(value: string): value is Direction {
  return value === 'N' || value === 'E' || value === 'S' || value === 'W';
}

export function inBounds(coord: Coord): boolean;
export function inBounds(x: number, y: number): boolean;
export function inBounds(a: Coord | number, b?: number): boolean {
  const x = typeof a === 'number' ? a : a.x;
  const y = typeof a === 'number' ? b : a.y;
  if (typeof x !== 'number' || typeof y !== 'number') {
    return false;
  }
  return x >= 1 && x <= BOARD_SIZE && y >= 1 && y <= BOARD_SIZE;
}

export function tryParseCoord(tile: string): Coord | null {
  const match = /^([A-Ea-e])([1-5])$/.exec(tile.trim());
  if (!match) {
    return null;
  }
  const column = match[1];
  const row = match[2];
  if (!column || !row) {
    return null;
  }
  return {
    x: column.toUpperCase().charCodeAt(0) - 'A'.charCodeAt(0) + 1,
    y: Number(row),
  };
}

export function parseCoord(tile: string): Coord {
  const parsed = tryParseCoord(tile);
  if (!parsed) {
    throw new Error(`Invalid tile coordinate: ${tile}`);
  }
  return parsed;
}

export function formatCoord(coord: Coord): string {
  if (!inBounds(coord)) {
    return `off-board(${coord.x},${coord.y})`;
  }
  const column = String.fromCharCode('A'.charCodeAt(0) + coord.x - 1);
  return `${column}${coord.y}`;
}

export function coordKey(coord: Coord): string {
  return formatCoord(coord);
}

export function sameCoord(a: Coord, b: Coord): boolean {
  return a.x === b.x && a.y === b.y;
}

export function manhattan(a: Coord, b: Coord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function areAdjacent(a: Coord, b: Coord): boolean {
  return manhattan(a, b) === 1;
}

export function directionDelta(direction: Direction): Coord {
  return DIRECTION_DELTAS[direction];
}

export function addCoord(a: Coord, b: Coord): Coord {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function allCoords(): Coord[] {
  const coords: Coord[] = [];
  for (let y = 1; y <= BOARD_SIZE; y += 1) {
    for (let x = 1; x <= BOARD_SIZE; x += 1) {
      coords.push({ x, y });
    }
  }
  return coords;
}

export function containsCoord(coords: readonly Coord[], target: Coord): boolean {
  return coords.some((coord) => sameCoord(coord, target));
}

export function unitAt(state: GameState, coord: Coord): Occupant | null {
  for (const [name, wizard] of Object.entries(state.wizards)) {
    if (wizard.x === coord.x && wizard.y === coord.y) {
      return { kind: 'wizard', wizard: name };
    }
  }
  for (const enemy of state.enemies) {
    if (enemy.x === coord.x && enemy.y === coord.y) {
      return { kind: 'enemy', enemyId: enemy.id, enemyKind: enemy.kind };
    }
  }
  return null;
}

export function enemyAt(
  state: GameState,
  coord: Coord,
): GameState['enemies'][number] | null {
  return (
    state.enemies.find(
      (enemy) => enemy.x === coord.x && enemy.y === coord.y,
    ) ?? null
  );
}

export function wizardAt(
  state: GameState,
  coord: Coord,
): WizardState | null {
  return (
    Object.values(state.wizards).find(
      (wizard) => wizard.x === coord.x && wizard.y === coord.y,
    ) ?? null
  );
}

export function isBlockedTile(state: GameState, coord: Coord): boolean {
  if (!inBounds(coord)) {
    return true;
  }
  if (containsCoord(state.walls, coord)) {
    return true;
  }
  if (state.ward !== null && sameCoord(state.ward, coord)) {
    return true;
  }
  if (containsCoord(state.rifts, coord)) {
    return true;
  }
  if (sameCoord(state.core, coord)) {
    return true;
  }
  return unitAt(state, coord) !== null;
}

export function blockedForWizardMove(
  state: GameState,
  coord: Coord,
): boolean {
  return isBlockedTile(state, coord);
}

export function blockedForEnemyStep(
  state: GameState,
  coord: Coord,
): boolean {
  return isBlockedTile(state, coord);
}

function resolveStart(
  state: GameState,
  source: string | WizardState | Coord,
): Coord {
  if (typeof source === 'string') {
    const wizard = state.wizards[source];
    if (!wizard) {
      throw new Error(`Unknown wizard: ${source}`);
    }
    return { x: wizard.x, y: wizard.y };
  }
  if ('name' in source) {
    return { x: source.x, y: source.y };
  }
  return source;
}

/**
 * BFS reachability for one Move (1 or 2 orthogonal steps).
 * The returned map includes the starting tile at distance 0.
 */
export function reachableTiles(
  state: GameState,
  wizard: string | WizardState | Coord,
): Map<string, number> {
  const start = resolveStart(state, wizard);
  const distances = new Map<string, number>();
  const startKey = formatCoord(start);
  distances.set(startKey, 0);

  let frontier: Coord[] = [start];
  for (let step = 1; step <= 2; step += 1) {
    const next: Coord[] = [];
    for (const current of frontier) {
      for (const direction of DIRECTIONS) {
        const delta = DIRECTION_DELTAS[direction];
        const candidate = {
          x: current.x + delta.x,
          y: current.y + delta.y,
        };
        const key = formatCoord(candidate);
        if (distances.has(key)) {
          continue;
        }
        if (isBlockedTile(state, candidate)) {
          continue;
        }
        distances.set(key, step);
        next.push(candidate);
      }
    }
    frontier = next;
  }
  return distances;
}
