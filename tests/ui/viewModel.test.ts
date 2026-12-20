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
  buildGaleTrajectory,
  buildIntents,
  buildViewModel,
  legalMoveTiles,
  legalSwapTargets,
  legalWardTiles,
  type SpellCardView,
} from '../../src/render/viewModel';
import { SPELL_REFERENCE } from '../../src/content/reference';
import type { GameState, Spell } from '../../src/rules/types';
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
  name: Spell,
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
      starsText: '3 of 3',
      shareString: 'WIZBREACH L1 ★★★ 2 turns · Core 3/3 · 0 rewinds',
      rewinds: 0,
    });
  });
});

describe('view model Stage 5 spells, targets, trajectory, labels, share (T3)', () => {
  it('exposes Bolt plus each selected wizard signature with shared tooltips', () => {
    const l3 = levelToGameState(requireLevel('L3'));
    const gust = build(l3, 'Gust');
    expect(gust.spells.map((card) => card.spell)).toEqual(['Bolt', 'Gale']);
    const slipp = build(l3, 'Slipp');
    expect(slipp.spells.map((card) => card.spell)).toEqual(['Bolt', 'Swap']);
    const bram = build(l3, 'Bram');
    expect(bram.spells.map((card) => card.spell)).toEqual(['Bolt', 'Ward']);

    for (const view of [gust, slipp, bram]) {
      for (const card of view.spells) {
        expect(card.tooltip).toBe(SPELL_REFERENCE[card.spell].tooltip);
        expect(card.range).toBe('≤3');
        expect(card.description.length).toBeGreaterThan(0);
      }
    }
  });

  it('derives Swap legal targets from living in-range units other than Slipp', () => {
    const l2 = levelToGameState(requireLevel('L2'));
    const targets = legalSwapTargets(l2, 'Slipp');
    expect(targets).toEqual(['S1', 'M1', 'M2']);
    expect(targets).not.toContain('Slipp');
    expect(targets).not.toContain('Gust');
    const view = build(l2, 'Slipp');
    const swap = spell(view.spells, 'Swap');
    expect(swap.legalTargets).toEqual(targets);
    expect(swap.available).toBe(true);

    const swapView = build(l2, 'Slipp', { kind: 'swap', wizard: 'Slipp' });
    expect(swapView.targeting.kind).toBe('swap');
    expect(swapView.targeting.legalTargets).toEqual(targets);
    expect(swapView.targeting.legalTargetCoords).toHaveLength(3);

    const isolated = makeState({
      wizards: [{ name: 'Slipp', tile: 'A1' }],
      enemies: [{ id: 'S1', kind: 'Spitter', tile: 'E5' }],
      core: 'E1',
    });
    expect(legalSwapTargets(isolated, 'Slipp')).toEqual([]);
    const isolatedCard = build(isolated, 'Slipp').spells.find(
      (card) => card.spell === 'Swap',
    );
    expect(isolatedCard?.disabled).toBe(true);
    expect(isolatedCard?.reason).toBe('No legal target.');
  });

  it('derives Ward legal tiles as empty Floor tiles within range 3', () => {
    const l3 = levelToGameState(requireLevel('L3'));
    const tiles = legalWardTiles(l3, 'Bram');
    const tileNames = tiles.map(formatCoord);
    expect(tileNames).toContain('E4');
    expect(tileNames).toContain('C2');
    expect(tileNames).not.toContain('B4'); // Bram's tile
    expect(tileNames).not.toContain('A4'); // permanent wall
    expect(tileNames).not.toContain('D5'); // Rift
    expect(tileNames).not.toContain('E1'); // Core
    expect(tileNames).not.toContain('C4'); // enemy B1
    expect(tileNames).not.toContain('A2'); // wizard Gust
    for (const tile of tiles) {
      expect(
        Math.abs(tile.x - 2) + Math.abs(tile.y - 4),
      ).toBeLessThanOrEqual(3);
    }

    const view = build(l3, 'Bram');
    const ward = view.spells.find((card) => card.spell === 'Ward');
    expect(ward?.legalTiles).toEqual(tiles);
    expect(ward?.legalTargets).toEqual(tileNames);

    const wardView = build(l3, 'Bram', { kind: 'ward', wizard: 'Bram' });
    expect(wardView.targeting.kind).toBe('ward');
    expect(wardView.targeting.legalTiles).toEqual(tiles);
    expect(wardView.targeting.legalTargetCoords).toEqual(tiles);
  });

  it('disables Swap/Ward after a cast with an explicit reason', () => {
    const l2 = levelToGameState(requireLevel('L2'));
    const swapped = applyAction(l2, {
      type: 'swap',
      wizard: 'Slipp',
      target: 'S1',
    });
    expect(swapped.ok).toBe(true);
    if (!swapped.ok) {
      return;
    }
    const slipp = build(swapped.state, 'Slipp');
    const swap = slipp.spells.find((card) => card.spell === 'Swap');
    expect(swap?.disabled).toBe(true);
    expect(swap?.reason).toBe('Already cast this turn.');

    const l3 = levelToGameState(requireLevel('L3'));
    const warded = applyAction(l3, {
      type: 'ward',
      wizard: 'Bram',
      tile: parseCoord('E4'),
    });
    expect(warded.ok).toBe(true);
    if (!warded.ok) {
      return;
    }
    const bram = build(warded.state, 'Bram');
    const ward = bram.spells.find((card) => card.spell === 'Ward');
    expect(ward?.disabled).toBe(true);
    expect(ward?.reason).toBe('Already cast this turn.');
  });

  it('builds Gale trial trajectories with path, stopping, collision/damage, and Rift markers', () => {
    const l1 = levelToGameState(requireLevel('L1'));
    const collision = buildGaleTrajectory(l1, 'Gust', 'M2', 'N');
    expect(collision).not.toBeNull();
    if (!collision) {
      return;
    }
    expect(collision.legal).toBe(true);
    expect(collision.collision).toBe('unit');
    expect(collision.damage).toBe(1);
    expect(collision.destroyed).toBe(true);
    expect(collision.path).toEqual([]);
    expect(collision.stoppingPoint).toEqual({ x: 2, y: 2 });
    expect(collision.collisionCoord).toEqual({ x: 2, y: 3 });
    expect(collision.collisionLabel).toBe('Collision −1');
    expect(
      collision.markers.some(
        (marker) =>
          marker.kind === 'collision' &&
          marker.coord.x === 2 &&
          marker.coord.y === 3 &&
          marker.label === 'Collision −1',
      ),
    ).toBe(true);

    const riftState = makeState({
      wizards: [{ name: 'Gust', tile: 'A2' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'C2' }],
      rifts: ['C4'],
      core: 'E1',
    });
    const rift = buildGaleTrajectory(riftState, 'Gust', 'M1', 'N');
    expect(rift).not.toBeNull();
    if (!rift) {
      return;
    }
    expect(rift.legal).toBe(true);
    expect(rift.path).toEqual([{ x: 3, y: 3 }]);
    expect(rift.collision).toBe('rift');
    expect(rift.rift).toBe(true);
    expect(rift.destroyed).toBe(true);
    expect(rift.collisionCoord).toEqual({ x: 3, y: 4 });
    expect(rift.markers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          coord: { x: 3, y: 3 },
          kind: 'path',
        }),
        expect.objectContaining({
          coord: { x: 3, y: 4 },
          kind: 'rift',
          label: 'Rift',
        }),
        expect.objectContaining({
          coord: { x: 3, y: 3 },
          kind: 'stop',
          label: null,
        }),
      ]),
    );

    const illegal = buildGaleTrajectory(l1, 'Gust', 'M3', 'N');
    // M3 is at B3, 3 tiles from Gust C1, so the cast itself is legal.
    expect(illegal?.legal).toBe(true);
    const outOfRange = makeState({
      wizards: [{ name: 'Gust', tile: 'A1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'E5' }],
      core: 'C3',
    });
    const rejected = buildGaleTrajectory(outOfRange, 'Gust', 'M1', 'N');
    expect(rejected?.legal).toBe(false);
    expect(rejected?.markers).toEqual([]);

    const view = buildViewModel(l1, L1, {
      selectedWizard: 'Gust',
      targeting: {
        kind: 'gale-direction',
        wizard: 'Gust',
        targetId: 'M2',
      },
      galePreviewDirection: 'N',
    });
    expect(view.galeTrajectory?.collision).toBe('unit');
    expect(view.targeting.trajectory?.damage).toBe(1);
  });

  it('labels preview intents with exact SPIT/BLOCKED labels and total', () => {
    const state = makeState({
      wizards: [{ name: 'Gust', tile: 'C3' }],
      enemies: [
        { id: 'S1', kind: 'Spitter', tile: 'E5' },
        { id: 'S2', kind: 'Spitter', tile: 'A2' },
      ],
      core: 'E1',
    });
    const view = build(state, 'Gust');
    expect(view.intentList.map((intent) => intent.label)).toEqual([
      'SPIT Core −1',
      'BLOCKED',
    ]);
    expect(view.endTurn.totalCoreDamage).toBe(1);
    expect(view.endTurn.label).toBe('End Turn · Core −1');
  });

  it('exposes Labels flag and enemy ID label data', () => {
    const state = levelToGameState(L1);
    const off = buildViewModel(state, L1, {
      selectedWizard: 'Gust',
      targeting: null,
    });
    expect(off.labels).toBe(false);
    const miteOff = off.entities.find((entity) => entity.id === 'M1');
    expect(miteOff?.idLabel).toBe('M1');
    expect(miteOff?.showLabel).toBe(false);

    const on = buildViewModel(state, L1, {
      selectedWizard: 'Gust',
      targeting: null,
      labels: true,
    });
    expect(on.labels).toBe(true);
    const miteOn = on.entities.find((entity) => entity.id === 'M1');
    expect(miteOn?.showLabel).toBe(true);
    const wizard = on.entities.find((entity) => entity.id === 'Gust');
    expect(wizard?.idLabel).toBeNull();
    expect(wizard?.showLabel).toBe(false);
  });
});

describe('view model Undo/Rewind and attempt rewinds (T1–T2)', () => {
  it('exposes availability, disabled reasons, and charge labels', () => {
    const state = levelToGameState(L1);
    const initial = buildViewModel(state, L1, {
      selectedWizard: 'Gust',
      targeting: null,
    });
    expect(initial.undo).toMatchObject({
      available: false,
      disabled: true,
      depth: 0,
      label: 'Undo',
      reason: 'No actions to undo this turn.',
    });
    expect(initial.undo.accessibleLabel).toContain('No actions to undo');
    expect(initial.rewind).toMatchObject({
      available: false,
      disabled: true,
      charges: 2,
      rewindsUsed: 0,
      label: 'Rewind 2',
      reason: 'No completed turn to rewind to.',
    });

    const active = buildViewModel(state, L1, {
      selectedWizard: 'Gust',
      targeting: null,
      undoAvailable: true,
      undoDepth: 1,
      rewindAvailable: true,
      rewindCharges: 1,
      rewindsUsed: 1,
    });
    expect(active.undo).toMatchObject({
      available: true,
      disabled: false,
      depth: 1,
      accessibleLabel: 'Undo last action',
    });
    expect(active.rewind).toMatchObject({
      available: true,
      disabled: false,
      charges: 1,
      rewindsUsed: 1,
      label: 'Rewind 1',
    });
    expect(active.rewind.accessibleLabel).toContain('restore the previous turn');

    const exhausted = buildViewModel(state, L1, {
      selectedWizard: 'Gust',
      targeting: null,
      rewindAvailable: false,
      rewindCharges: 0,
      rewindsUsed: 2,
    });
    expect(exhausted.rewind.disabled).toBe(true);
    expect(exhausted.rewind.reason).toBe('No Rewind charges remaining.');
    expect(exhausted.rewind.label).toBe('Rewind 0');

    const lost = makeState({
      wizards: [{ name: 'Gust', tile: 'C1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D1' }],
      core: 'E1',
      coreHp: 0,
      lost: true,
    });
    const lostView = buildViewModel(lost, L1, {
      selectedWizard: 'Gust',
      targeting: null,
      rewindAvailable: true,
      rewindCharges: 2,
      rewindsUsed: 0,
    });
    expect(lostView.undo.disabled).toBe(true);
    expect(lostView.rewind.available).toBe(true);
  });

  it('reports rewinds used in victory stats and the share string', () => {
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
    const view = buildViewModel(gale.state, L1, {
      selectedWizard: 'Gust',
      targeting: null,
      rewindAvailable: false,
      rewindCharges: 0,
      rewindsUsed: 2,
    });
    expect(view.victory).toMatchObject({
      rewinds: 2,
      shareString: 'WIZBREACH L1 ★★★ 2 turns · Core 3/3 · 2 rewinds',
    });
  });
});
