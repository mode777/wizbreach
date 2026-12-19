import {
  containsCoord,
  isBlockedTile,
  manhattan,
  sameCoord,
  unitAt,
} from './geometry';
import { checkTerminal } from './push';
import type {
  Coord,
  EnemyIntent,
  EnemyKind,
  EnemyState,
  GameEvent,
  GameState,
  WizardState,
} from './types';

export const ENEMY_PRIORITY: Readonly<Record<EnemyKind, number>> = {
  Brute: 0,
  Spitter: 1,
  Mite: 2,
};

export interface EnemyPhaseResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
  readonly intents: readonly EnemyIntent[];
  readonly totalCoreDamage: number;
}

export function enemyActionOrder(enemies: readonly EnemyState[]): EnemyState[] {
  return [...enemies].sort((a, b) => {
    const priority = ENEMY_PRIORITY[a.kind] - ENEMY_PRIORITY[b.kind];
    if (priority !== 0) {
      return priority;
    }
    if (a.y !== b.y) {
      return b.y - a.y;
    }
    if (a.x !== b.x) {
      return a.x - b.x;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function spitterHasLineOfSight(
  state: GameState,
  enemy: EnemyState,
): boolean {
  const core = state.core;
  if (enemy.x !== core.x && enemy.y !== core.y) {
    return false;
  }
  const dx = Math.sign(core.x - enemy.x);
  const dy = Math.sign(core.y - enemy.y);
  let x = enemy.x + dx;
  let y = enemy.y + dy;
  while (x !== core.x || y !== core.y) {
    const tile: Coord = { x, y };
    if (
      containsCoord(state.walls, tile) ||
      (state.ward !== null && sameCoord(state.ward, tile))
    ) {
      return false;
    }
    const occupant = unitAt(state, tile);
    if (occupant !== null && occupant.kind === 'wizard') {
      return false;
    }
    x += dx;
    y += dy;
  }
  return true;
}

function damageCore(
  state: GameState,
  enemyId: string,
  nominal: number,
  events: GameEvent[],
): GameState {
  const hpBefore = state.coreHp;
  const amount = Math.min(nominal, Math.max(0, hpBefore));
  const hpAfter = hpBefore - amount;
  events.push({
    type: 'coreDamaged',
    enemyId,
    amount,
    nominal,
    hpBefore,
    hpAfter,
  });
  return checkTerminal({ ...state, coreHp: hpAfter }, events);
}

export interface NextPlayerTurnResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

export function startNextPlayerTurn(
  state: GameState,
  events: GameEvent[] = [],
): NextPlayerTurnResult {
  const nextTurn = state.turn + 1;
  let next: GameState = { ...state, turn: nextTurn };

  if (next.ward !== null) {
    events.push({
      type: 'wardRemoved',
      tile: next.ward,
      reason: 'expiry',
    });
    next = { ...next, ward: null };
  }

  const wizards: Record<string, WizardState> = {};
  for (const [name, wizard] of Object.entries(next.wizards)) {
    if (next.squad.includes(name)) {
      wizards[name] = { ...wizard, moved: false, cast: false };
    }
  }
  next = { ...next, wizards };

  events.push({ type: 'turnStarted', turn: nextTurn });
  return { state: next, events };
}

export function resolveEnemyPhase(state: GameState): EnemyPhaseResult {
  const events: GameEvent[] = [];
  const intents: EnemyIntent[] = [];
  let current = state;

  if (current.won || current.lost) {
    return { state: current, events, intents, totalCoreDamage: 0 };
  }

  const order = enemyActionOrder(current.enemies);
  for (const queued of order) {
    if (current.won || current.lost) {
      break;
    }
    const enemy = current.enemies.find((item) => item.id === queued.id);
    if (!enemy) {
      continue;
    }

    if (enemy.kind === 'Spitter') {
      if (spitterHasLineOfSight(current, enemy)) {
        events.push({ type: 'enemySpit', enemyId: enemy.id, damage: 1 });
        intents.push({
          kind: 'SPIT',
          enemyId: enemy.id,
          enemyKind: 'Spitter',
          damage: 1,
        });
        current = damageCore(current, enemy.id, 1, events);
      } else {
        events.push({ type: 'enemyBlocked', enemyId: enemy.id });
        intents.push({
          kind: 'BLOCKED',
          enemyId: enemy.id,
          enemyKind: 'Spitter',
        });
      }
      continue;
    }

    const position: Coord = { x: enemy.x, y: enemy.y };
    if (manhattan(position, current.core) === 1) {
      const damage = enemy.kind === 'Brute' ? 2 : 1;
      events.push({
        type: 'enemyAttack',
        enemyId: enemy.id,
        kind: enemy.kind,
        damage,
      });
      intents.push({
        kind: 'SMASH',
        enemyId: enemy.id,
        enemyKind: enemy.kind,
        damage,
      });
      current = damageCore(current, enemy.id, damage, events);
      continue;
    }

    const dx = Math.sign(current.core.x - enemy.x);
    const dy = Math.sign(current.core.y - enemy.y);
    const candidates: Coord[] = [];
    if (dx !== 0) {
      candidates.push({ x: enemy.x + dx, y: enemy.y });
    }
    if (dy !== 0) {
      candidates.push({ x: enemy.x, y: enemy.y + dy });
    }

    const destination = candidates.find(
      (candidate) => !isBlockedTile(current, candidate),
    );
    if (destination) {
      const from: Coord = { x: enemy.x, y: enemy.y };
      current = {
        ...current,
        enemies: current.enemies.map((item) =>
          item.id === enemy.id
            ? { ...item, x: destination.x, y: destination.y }
            : item,
        ),
      };
      events.push({
        type: 'enemyMoved',
        enemyId: enemy.id,
        kind: enemy.kind,
        from,
        to: destination,
      });
      intents.push({
        kind: 'MOVE',
        enemyId: enemy.id,
        enemyKind: enemy.kind,
        from,
        to: destination,
      });
    } else {
      events.push({
        type: 'enemyStuck',
        enemyId: enemy.id,
        kind: enemy.kind,
      });
      intents.push({
        kind: 'STUCK',
        enemyId: enemy.id,
        enemyKind: enemy.kind,
      });
    }
  }

  const totalCoreDamage = events.reduce(
    (sum, event) => (event.type === 'coreDamaged' ? sum + event.amount : sum),
    0,
  );

  if (current.lost || current.won) {
    return { state: current, events, intents, totalCoreDamage };
  }

  current = startNextPlayerTurn(current, events).state;
  return { state: current, events, intents, totalCoreDamage };
}

export const enemyPhase = resolveEnemyPhase;
export const nextPlayerTurn = startNextPlayerTurn;
