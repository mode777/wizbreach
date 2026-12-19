import {
  DIRECTION_DELTAS,
  containsCoord,
  inBounds,
  sameCoord,
  unitAt,
} from './geometry';
import type {
  Coord,
  DamageReason,
  Direction,
  EnemyState,
  GameEvent,
  GameState,
} from './types';

export interface PushResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

export function pushBudgetFor(kind: EnemyState['kind']): number {
  return kind === 'Brute' ? 1 : 2;
}

export function checkTerminal(state: GameState, events: GameEvent[]): GameState {
  if (state.won || state.lost) {
    return state;
  }
  if (state.coreHp <= 0) {
    events.push({ type: 'defeat', turn: state.turn });
    return { ...state, lost: true };
  }
  if (state.enemies.length === 0) {
    events.push({ type: 'victory', turn: state.turn });
    return { ...state, won: true };
  }
  return state;
}

function replaceEnemy(
  state: GameState,
  enemyId: string,
  update: (enemy: EnemyState) => EnemyState,
): GameState {
  return {
    ...state,
    enemies: state.enemies.map((enemy) =>
      enemy.id === enemyId ? update(enemy) : enemy,
    ),
  };
}

function removeEnemy(state: GameState, enemyId: string): GameState {
  return {
    ...state,
    enemies: state.enemies.filter((enemy) => enemy.id !== enemyId),
  };
}

export function applyEnemyDamage(
  state: GameState,
  enemyId: string,
  amount: number,
  reason: DamageReason,
  events: GameEvent[] = [],
): PushResult {
  const target = state.enemies.find((enemy) => enemy.id === enemyId);
  if (!target) {
    return { state, events };
  }

  const hpBefore = target.hp;
  const hpAfter = Math.max(0, hpBefore - amount);
  events.push({
    type: 'enemyDamaged',
    enemyId: target.id,
    kind: target.kind,
    amount,
    hpBefore,
    hpAfter,
    reason,
  });

  if (hpAfter <= 0) {
    events.push({
      type: 'enemyDied',
      enemyId: target.id,
      kind: target.kind,
      tile: { x: target.x, y: target.y },
      reason,
    });
    const next = checkTerminal(removeEnemy(state, target.id), events);
    return { state: next, events };
  }

  return {
    state: replaceEnemy(state, target.id, (enemy) => ({
      ...enemy,
      hp: hpAfter,
    })),
    events,
  };
}

function applyCollisionDamage(
  state: GameState,
  target: EnemyState,
  other: EnemyState,
  events: GameEvent[],
): GameState {
  const targetHp = Math.max(0, target.hp - 1);
  const otherHp = Math.max(0, other.hp - 1);

  events.push({
    type: 'enemyDamaged',
    enemyId: target.id,
    kind: target.kind,
    amount: 1,
    hpBefore: target.hp,
    hpAfter: targetHp,
    reason: 'collision',
  });
  events.push({
    type: 'enemyDamaged',
    enemyId: other.id,
    kind: other.kind,
    amount: 1,
    hpBefore: other.hp,
    hpAfter: otherHp,
    reason: 'collision',
  });

  if (targetHp <= 0) {
    events.push({
      type: 'enemyDied',
      enemyId: target.id,
      kind: target.kind,
      tile: { x: target.x, y: target.y },
      reason: 'collision',
    });
  }
  if (otherHp <= 0) {
    events.push({
      type: 'enemyDied',
      enemyId: other.id,
      kind: other.kind,
      tile: { x: other.x, y: other.y },
      reason: 'collision',
    });
  }

  const enemies: EnemyState[] = [];
  for (const enemy of state.enemies) {
    if (enemy.id === target.id) {
      if (targetHp > 0) {
        enemies.push({ ...enemy, hp: targetHp });
      }
    } else if (enemy.id === other.id) {
      if (otherHp > 0) {
        enemies.push({ ...enemy, hp: otherHp });
      }
    } else {
      enemies.push(enemy);
    }
  }

  return checkTerminal({ ...state, enemies }, events);
}

function damageAndStop(
  state: GameState,
  targetId: string,
  reason: DamageReason,
  events: GameEvent[],
): GameState {
  return applyEnemyDamage(state, targetId, 1, reason, events).state;
}

/**
 * Exact §5.7 Gale push algorithm. Mutates only the local `events` sink; the
 * input state is never modified.
 */
export function resolvePush(
  state: GameState,
  targetId: string,
  direction: Direction,
  budget: number,
  events: GameEvent[] = [],
): PushResult {
  let current = state;
  const initial = current.enemies.find(
    (enemy) => enemy.id === targetId && enemy.hp > 0,
  );
  if (!initial || budget <= 0) {
    return { state: current, events };
  }

  const delta = DIRECTION_DELTAS[direction];
  let remaining = budget;

  while (remaining > 0) {
    const target = current.enemies.find((enemy) => enemy.id === targetId);
    if (!target) {
      return { state: current, events };
    }

    const from: Coord = { x: target.x, y: target.y };
    const next: Coord = { x: target.x + delta.x, y: target.y + delta.y };
    remaining -= 1;

    if (!inBounds(next) || containsCoord(current.walls, next)) {
      const obstacle = !inBounds(next) ? 'edge' : 'wall';
      events.push({
        type: 'pushBlocked',
        enemyId: target.id,
        obstacle,
        tile: next,
      });
      current = damageAndStop(current, target.id, obstacle, events);
      return { state: current, events };
    }

    if (sameCoord(next, current.core)) {
      events.push({
        type: 'pushBlocked',
        enemyId: target.id,
        obstacle: 'core',
        tile: next,
      });
      current = damageAndStop(current, target.id, 'core', events);
      return { state: current, events };
    }

    if (current.ward !== null && sameCoord(next, current.ward)) {
      const wardTile = current.ward;
      events.push({
        type: 'pushBlocked',
        enemyId: target.id,
        obstacle: 'ward',
        tile: wardTile,
      });
      current = { ...current, ward: null };
      events.push({
        type: 'wardRemoved',
        tile: wardTile,
        reason: 'collision',
      });
      current = damageAndStop(current, target.id, 'ward', events);
      return { state: current, events };
    }

    if (containsCoord(current.rifts, next)) {
      events.push({
        type: 'pushBlocked',
        enemyId: target.id,
        obstacle: 'rift',
        tile: next,
      });
      events.push({
        type: 'enemyDied',
        enemyId: target.id,
        kind: target.kind,
        tile: next,
        reason: 'rift',
      });
      current = checkTerminal(removeEnemy(current, target.id), events);
      return { state: current, events };
    }

    const occupant = unitAt(current, next);
    if (occupant !== null) {
      events.push({
        type: 'pushBlocked',
        enemyId: target.id,
        obstacle: 'unit',
        tile: next,
      });
      if (occupant.kind === 'enemy') {
        const other = current.enemies.find(
          (enemy) => enemy.id === occupant.enemyId,
        );
        if (other) {
          current = applyCollisionDamage(current, target, other, events);
          return { state: current, events };
        }
      }
      current = damageAndStop(current, target.id, 'unit', events);
      return { state: current, events };
    }

    current = replaceEnemy(current, target.id, (enemy) => ({
      ...enemy,
      x: next.x,
      y: next.y,
    }));
    events.push({
      type: 'pushStep',
      enemyId: target.id,
      from,
      to: next,
    });
  }

  return { state: current, events };
}
