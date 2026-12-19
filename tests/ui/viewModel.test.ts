import { describe, expect, it } from 'vitest';
import { requireLevel, levelToGameState } from '../../src/content/levels';
import { applyAction } from '../../src/rules/engine';
import {
  formatCoord,
  parseCoord,
  reachableTiles,
} from '../../src/rules/geometry';
import { preview } from '../../src/rules/preview';
import {
  buildIntents,
  buildViewModel,
  legalMoveTiles,
  type SpellCardView,
} from '../../src/render/viewModel';
import type { GameState } from '../../src/rules/types';
import { makeState } from '../rules/fixtures';

const L1 = requireLevel('L1');

function build(
  state: GameState,
  selectedWizard: string | null = 'Gust',
  targeting: Parameters<typeof buildViewModel>[2]['targeting'] = null,
) {
  return buildViewModel(state, L1, { selectedWizard, targeting });
}

function spell(
  cards: readonly SpellCardView[],
  name: 'Bolt' | 'Gale',
): SpellCardView {
  const card = cards.find((item) => item.spell === name);
  if (!card) {
    throw new Error(`Missing spell card ${name}`);
  }
  return card;
}

describe('view model legal moves and spells (T2)', () => {
  it('derives legal move tiles from reachableTiles', () => {
    const state = levelToGameState(L1);
    const reachable = [...reachableTiles(state, 'Gust').entries()]
      .filter(([, distance]) => distance > 0)
      .map(([key]) => parseCoord(key))
      .map(formatCoord)
      .sort();
    const legal = legalMoveTiles(state, 'Gust').map(formatCoord).sort();
    expect(legal).toEqual(reachable);
    expect(legal.length).toBeGreaterThan(0);

    const view = build(state);
    expect(view.legalMoves.map(formatCoord).sort()).toEqual(reachable);
  });

  it('clears legal moves after a move and derives Bolt/Gale targets from rules', () => {
    const state = levelToGameState(L1);
    const view = build(state);
    const bolt = spell(view.spells, 'Bolt');
    const gale = spell(view.spells, 'Gale');
    expect(bolt.available).toBe(true);
    expect(bolt.disabled).toBe(false);
    expect(bolt.legalTargets).toEqual(['M1', 'M2', 'M3']);
    expect(gale.available).toBe(true);
    expect(gale.disabled).toBe(false);
    expect(gale.legalTargets).toEqual(['M1', 'M2', 'M3']);

    const moved = applyAction(state, {
      type: 'move',
      wizard: 'Gust',
      to: { x: 3, y: 2 },
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) {
      return;
    }
    const afterMove = build(moved.state);
    expect(afterMove.legalMoves).toEqual([]);
    expect(legalMoveTiles(moved.state, 'Gust')).toEqual([]);
  });

  it('dims spells when cast or when no legal target exists', () => {
    const state = levelToGameState(L1);
    const cast = applyAction(state, {
      type: 'bolt',
      wizard: 'Gust',
      target: 'M1',
    });
    expect(cast.ok).toBe(true);
    if (!cast.ok) {
      return;
    }
    const afterCast = build(cast.state);
    const bolt = spell(afterCast.spells, 'Bolt');
    const gale = spell(afterCast.spells, 'Gale');
    expect(bolt.available).toBe(false);
    expect(bolt.disabled).toBe(true);
    expect(bolt.reason).toBe('Already cast this turn.');
    expect(bolt.legalTargets).toEqual([]);
    expect(gale.available).toBe(false);
    expect(gale.disabled).toBe(true);
    expect(gale.reason).toBe('Already cast this turn.');

    const outOfRange = makeState({
      wizards: [{ name: 'Gust', tile: 'C1' }],
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'A5' }],
      core: 'E1',
      coreHp: 3,
    });
    const noTarget = build(outOfRange);
    for (const card of noTarget.spells) {
      expect(card.available).toBe(false);
      expect(card.disabled).toBe(true);
      expect(card.legalTargets).toEqual([]);
      expect(card.reason).toBe('No legal target.');
    }
  });

  it('exposes targeting legal targets and all four Gale directions', () => {
    const state = levelToGameState(L1);
    const boltView = build(state, 'Gust', { kind: 'bolt', wizard: 'Gust' });
    expect(boltView.targeting.kind).toBe('bolt');
    expect(boltView.targeting.legalTargets).toEqual(['M1', 'M2', 'M3']);
    expect(boltView.targeting.legalTargetCoords).toHaveLength(3);

    const galeView = build(state, 'Gust', {
      kind: 'gale-direction',
      wizard: 'Gust',
      targetId: 'M2',
    });
    expect(galeView.targeting.kind).toBe('gale-direction');
    expect(galeView.targeting.targetId).toBe('M2');
    expect(galeView.targeting.targetCoord).toEqual({ x: 2, y: 2 });
    expect(galeView.targeting.directions).toEqual(['N', 'E', 'S', 'W']);
    expect(galeView.targeting.disabledDirections).toEqual([]);
  });
});

describe('view model preview parity and labels (T2)', () => {
  it('matches preview(state) intents, damage, and End Turn labels before and after Bolt', () => {
    const state = levelToGameState(L1);
    const initialPreview = preview(state);
    const view = build(state);
    expect(view.intentList).toEqual(buildIntents(initialPreview));
    expect(view.intentList.map((intent) => intent.label)).toEqual([
      'MOVE → C3',
      'MOVE → C2',
      'SMASH Core −1',
    ]);
    expect(view.endTurn.totalCoreDamage).toBe(1);
    expect(view.endTurn.totalCoreDamage).toBe(
      initialPreview.totalCoreDamage,
    );
    expect(view.endTurn.label).toBe('End Turn · Core −1');
    expect(view.endTurn.accessibleLabel).toBe('End Turn, Core minus 1');
    expect(view.endTurn.safe).toBe(false);
    expect(view.endTurn.lethal).toBe(false);

    const cast = applyAction(state, {
      type: 'bolt',
      wizard: 'Gust',
      target: 'M1',
    });
    expect(cast.ok).toBe(true);
    if (!cast.ok) {
      return;
    }
    const afterPreview = preview(cast.state);
    const after = build(cast.state);
    expect(after.intentList).toEqual(buildIntents(afterPreview));
    expect(after.intentList.map((intent) => intent.label)).toEqual([
      'MOVE → C3',
      'MOVE → C2',
    ]);
    expect(after.endTurn.totalCoreDamage).toBe(0);
    expect(after.endTurn.totalCoreDamage).toBe(
      afterPreview.totalCoreDamage,
    );
    expect(after.endTurn.label).toBe('End Turn · Core −0 (Safe)');
    expect(after.endTurn.safe).toBe(true);
    expect(after.endTurn.lethal).toBe(false);
  });

  it('uses lethal End Turn styling when predicted damage destroys the Core', () => {
    const state = makeState({
      wizards: [{ name: 'Gust', tile: 'C1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D1' }],
      core: 'E1',
      coreHp: 1,
    });
    const ghost = preview(state);
    const view = build(state);
    expect(ghost.lethal).toBe(true);
    expect(view.endTurn.totalCoreDamage).toBe(ghost.totalCoreDamage);
    expect(view.endTurn.lethal).toBe(true);
    expect(view.endTurn.safe).toBe(false);
    expect(view.endTurn.label).toBe('End Turn · Core −1 (Lethal)');
    expect(view.endTurn.accessibleLabel).toBe(
      'End Turn, Core minus 1, lethal',
    );
  });
});

describe('view model board entities and stars (T2)', () => {
  it('exposes board entities with HP pips and selection', () => {
    const state = levelToGameState(L1);
    const view = build(state);
    const gust = view.entities.find((entity) => entity.id === 'Gust');
    expect(gust).toMatchObject({
      kind: 'wizard',
      selected: true,
      coord: { x: 3, y: 1 },
      moved: false,
      cast: false,
    });
    const mite = view.entities.find((entity) => entity.id === 'M1');
    expect(mite).toMatchObject({
      kind: 'enemy',
      enemyKind: 'Mite',
      coord: { x: 4, y: 1 },
      hp: 1,
      maxHp: 1,
      hpPips: 1,
      maxHpPips: 1,
    });
  });

  it('reports live star slots and evaluates final stars', () => {
    const initial = build(levelToGameState(L1));
    expect(initial.liveStars.slots).toEqual([true, true, true]);
    expect(initial.liveStars.count).toBe(3);
    expect(initial.stars.stars).toBe(0);

    const damaged = makeState({
      wizards: [{ name: 'Gust', tile: 'C1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D1' }],
      core: 'E1',
      coreHp: 2,
      coreMax: 3,
      turn: 3,
    });
    const damagedView = build(damaged);
    expect(damagedView.liveStars.slots).toEqual([true, false, false]);
    expect(damagedView.liveStars.count).toBe(1);

    const state = levelToGameState(L1);
    const bolt = applyAction(state, {
      type: 'bolt',
      wizard: 'Gust',
      target: 'M1',
    });
    if (!bolt.ok) {
      throw new Error('Bolt should be legal');
    }
    const end = applyAction(bolt.state, { type: 'endTurn' });
    if (!end.ok) {
      throw new Error('End Turn should be legal');
    }
    const gale = applyAction(end.state, {
      type: 'gale',
      wizard: 'Gust',
      target: 'M2',
      direction: 'N',
    });
    if (!gale.ok) {
      throw new Error('Gale should be legal');
    }
    const wonView = build(gale.state);
    expect(wonView.stars.stars).toBe(3);
    expect(wonView.victory).toMatchObject({
      active: true,
      won: true,
      title: 'Victory',
      stars: 3,
      starsLabel: '★★★',
      starsAccessibleLabel: '3 of 3 stars',
      turnSummary: 'Turn 2 / Par 2',
      coreSummary: 'Core 3/3',
    });
  });
});
