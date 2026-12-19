import { describe, expect, it } from 'vitest';
import { levelToGameState, requireLevel } from '../../src/content/levels';
import { applyAction } from '../../src/rules/engine';
import { preview } from '../../src/rules/preview';
import type {
  EnemyIntent,
  GameEvent,
  GameState,
} from '../../src/rules/types';

const L1 = requireLevel('L1');

function intentsFromEvents(events: readonly GameEvent[]): EnemyIntent[] {
  const intents: EnemyIntent[] = [];
  for (const event of events) {
    switch (event.type) {
      case 'enemyMoved':
        intents.push({
          kind: 'MOVE',
          enemyId: event.enemyId,
          enemyKind: event.kind,
          from: event.from,
          to: event.to,
        });
        break;
      case 'enemyAttack':
        intents.push({
          kind: 'SMASH',
          enemyId: event.enemyId,
          enemyKind: event.kind,
          damage: event.damage,
        });
        break;
      case 'enemySpit':
        intents.push({
          kind: 'SPIT',
          enemyId: event.enemyId,
          enemyKind: 'Spitter',
          damage: event.damage,
        });
        break;
      case 'enemyBlocked':
        intents.push({
          kind: 'BLOCKED',
          enemyId: event.enemyId,
          enemyKind: 'Spitter',
        });
        break;
      case 'enemyStuck':
        intents.push({
          kind: 'STUCK',
          enemyId: event.enemyId,
          enemyKind: event.kind,
        });
        break;
      default:
        break;
    }
  }
  return intents;
}

function totalCoreDamageFromEvents(events: readonly GameEvent[]): number {
  return events.reduce(
    (sum, event) =>
      event.type === 'coreDamaged' ? sum + event.amount : sum,
    0,
  );
}

function expectPreviewMatchesEndTurn(state: GameState): void {
  const ghost = preview(state);
  const actual = applyAction(state, { type: 'endTurn' });
  expect(actual.ok).toBe(true);
  if (!actual.ok) {
    return;
  }
  expect(ghost.intents).toEqual(intentsFromEvents(actual.events));
  expect(ghost.totalCoreDamage).toBe(
    totalCoreDamageFromEvents(actual.events),
  );
  expect(ghost.finalState).toEqual(actual.state);
  expect(ghost.coreHpAfter).toBe(actual.state.coreHp);
  expect(ghost.lethal).toBe(actual.state.lost);
}

describe('L1 preview parity along the reference line (T6)', () => {
  it('matches resolved End Turn intents, damage, and final state at each reference state', () => {
    const initial = levelToGameState(L1);
    expectPreviewMatchesEndTurn(initial);
    const initialGhost = preview(initial);
    expect(initialGhost.totalCoreDamage).toBe(1);
    expect(initialGhost.intents.map((intent) => intent.kind)).toEqual([
      'MOVE',
      'MOVE',
      'SMASH',
    ]);

    const afterBolt = applyAction(initial, {
      type: 'bolt',
      wizard: 'Gust',
      target: 'M1',
    });
    expect(afterBolt.ok).toBe(true);
    if (!afterBolt.ok) {
      return;
    }
    expectPreviewMatchesEndTurn(afterBolt.state);
    const afterBoltGhost = preview(afterBolt.state);
    expect(afterBoltGhost.totalCoreDamage).toBe(0);
    expect(afterBoltGhost.intents.map((intent) => intent.kind)).toEqual([
      'MOVE',
      'MOVE',
    ]);

    const afterEndTurn = applyAction(afterBolt.state, { type: 'endTurn' });
    expect(afterEndTurn.ok).toBe(true);
    if (!afterEndTurn.ok) {
      return;
    }
    expect(afterEndTurn.state.turn).toBe(2);
    expectPreviewMatchesEndTurn(afterEndTurn.state);

    const won = applyAction(afterEndTurn.state, {
      type: 'gale',
      wizard: 'Gust',
      target: 'M2',
      direction: 'N',
    });
    expect(won.ok).toBe(true);
    if (!won.ok) {
      return;
    }
    expect(won.state.won).toBe(true);
    const terminalGhost = preview(won.state);
    expect(terminalGhost.intents).toEqual([]);
    expect(terminalGhost.totalCoreDamage).toBe(0);
    expect(terminalGhost.finalState).toEqual(won.state);
  });
});
