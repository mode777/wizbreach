import { describe, expect, it } from 'vitest';
import { levelToGameState, requireLevel } from '../../src/content/levels';
import { preview } from '../../src/rules/preview';
import { evaluateStars } from '../../src/rules/stars';
import type { GameState } from '../../src/rules/types';
import { createGameStore } from '../../src/state/store';

function startL1() {
  // Bolting M1 and ending the turn sets up the canonical turn-2 Gale win.
  return createGameStore(requireLevel('L1'));
}

function winL1(store: ReturnType<typeof startL1>): void {
  expect(
    store.dispatch({ type: 'bolt', wizard: 'Gust', target: 'M1' }).ok,
  ).toBe(true);
  expect(store.dispatch({ type: 'endTurn' }).ok).toBe(true);
  expect(
    store.dispatch({
      type: 'gale',
      wizard: 'Gust',
      target: 'M2',
      direction: 'N',
    }).ok,
  ).toBe(true);
}

function loseL1(store: ReturnType<typeof startL1>): GameState[] {
  const starts: GameState[] = [];
  let guard = 0;
  while (!store.getState().lost && guard < 10) {
    starts.push(store.getState());
    expect(store.dispatch({ type: 'endTurn' }).ok).toBe(true);
    guard += 1;
  }
  expect(store.getState().lost).toBe(true);
  return starts;
}

describe('game store Undo snapshots (T1)', () => {
  it('starts each attempt with no Undo/Rewind available and 2 Rewind charges', () => {
    const store = startL1();
    expect(store.canUndo()).toBe(false);
    expect(store.canRewind()).toBe(false);
    expect(store.getUndoDepth()).toBe(0);
    expect(store.getRewindCharges()).toBe(2);
    expect(store.getRewindsUsed()).toBe(0);
    expect(store.undo()).toBe(false);
    expect(store.rewind()).toBe(false);
    expect(store.getSnapshot()).toMatchObject({
      undoAvailable: false,
      rewindAvailable: false,
      rewindCharges: 2,
      rewindsUsed: 0,
    });
  });

  it('pushes a snapshot per successful Move/Cast and restores exact state and preview', () => {
    const store = startL1();
    const initial = store.getState();
    const initialPreview = store.getPreview();
    const initialStars = evaluateStars(initial, store.level.par);

    expect(
      store.dispatch({ type: 'move', wizard: 'Gust', to: { x: 2, y: 1 } }).ok,
    ).toBe(true);
    const afterMove = store.getState();
    const afterMovePreview = store.getPreview();
    expect(store.canUndo()).toBe(true);
    expect(store.getUndoDepth()).toBe(1);

    expect(
      store.dispatch({ type: 'bolt', wizard: 'Gust', target: 'M1' }).ok,
    ).toBe(true);
    expect(store.getUndoDepth()).toBe(2);
    expect(store.getState()).not.toBe(afterMove);
    expect(store.getPreview()).not.toEqual(afterMovePreview);

    // Rejected actions never push an Undo snapshot.
    expect(
      store.dispatch({ type: 'bolt', wizard: 'Gust', target: 'M1' }).ok,
    ).toBe(false);
    expect(store.getUndoDepth()).toBe(2);

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(afterMove);
    expect(store.getPreview()).toEqual(afterMovePreview);
    expect(store.getUndoDepth()).toBe(1);

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(initial);
    expect(store.getPreview()).toEqual(initialPreview);
    expect(store.getUndoDepth()).toBe(0);
    expect(store.canUndo()).toBe(false);
    expect(store.getRewindCharges()).toBe(2);
    expect(store.getRewindsUsed()).toBe(0);
    expect(evaluateStars(store.getState(), store.level.par)).toEqual(
      initialStars,
    );
  });

  it('is unlimited within the turn, clears after End Turn, and is disabled at terminal states', () => {
    const store = startL1();
    expect(
      store.dispatch({ type: 'move', wizard: 'Gust', to: { x: 2, y: 1 } }).ok,
    ).toBe(true);
    expect(store.getUndoDepth()).toBe(1);

    const afterMove = store.getState();
    store.dispatch({ type: 'endTurn' });
    expect(store.getUndoDepth()).toBe(0);
    expect(store.canUndo()).toBe(false);
    expect(store.undo()).toBe(false);
    expect(store.getState().turn).toBe(2);
    expect(store.getState()).not.toEqual(afterMove);
    // Undo does not leak across the turn boundary; Rewind restores turn 1.
    expect(store.canRewind()).toBe(true);

    const victoryStore = startL1();
    winL1(victoryStore);
    expect(victoryStore.getState().won).toBe(true);
    expect(victoryStore.canUndo()).toBe(false);
    expect(victoryStore.canRewind()).toBe(false);
    expect(victoryStore.undo()).toBe(false);
    expect(victoryStore.rewind()).toBe(false);
  });
});

describe('game store Rewind charges and snapshots (T2)', () => {
  it('restores S_{T-1} during Player Phase T>=2 and S_T from Defeat, decrementing charges', () => {
    const store = startL1();
    const s1 = store.getState();
    const s1Preview = store.getPreview();
    store.dispatch({ type: 'bolt', wizard: 'Gust', target: 'M1' });
    store.dispatch({ type: 'endTurn' });
    expect(store.getState().turn).toBe(2);
    const s2 = store.getState();
    const s2Preview = store.getPreview();
    expect(store.canRewind()).toBe(true);

    // An action taken this turn is discarded by Rewind, and Undo is cleared.
    store.dispatch({ type: 'move', wizard: 'Gust', to: { x: 2, y: 2 } });
    expect(store.getUndoDepth()).toBe(1);
    expect(store.rewind()).toBe(true);
    expect(store.getState()).toEqual(s1);
    expect(store.getPreview()).toEqual(s1Preview);
    expect(store.getUndoDepth()).toBe(0);
    expect(store.getRewindCharges()).toBe(1);
    expect(store.getRewindsUsed()).toBe(1);
    expect(store.canRewind()).toBe(false); // Turn 1 has no completed turn.

    // Fresh attempt: Defeat screen Rewind restores the defeat turn's S_T.
    const defeatStore = startL1();
    const turnStarts = loseL1(defeatStore);
    expect(turnStarts.length).toBeGreaterThanOrEqual(2);
    const defeatTurnStart = turnStarts[turnStarts.length - 1];
    const previousTurnStart = turnStarts[turnStarts.length - 2];
    expect(defeatTurnStart).toBeDefined();
    expect(previousTurnStart).toBeDefined();
    expect(defeatStore.getState().lost).toBe(true);
    expect(defeatStore.canRewind()).toBe(true);
    expect(defeatStore.getRewindCharges()).toBe(2);
    expect(defeatStore.getRewindsUsed()).toBe(0);

    expect(defeatStore.rewind()).toBe(true);
    expect(defeatStore.getState()).toEqual(defeatTurnStart);
    expect(defeatStore.getState().lost).toBe(false);
    expect(defeatStore.getRewindCharges()).toBe(1);
    expect(defeatStore.getRewindsUsed()).toBe(1);
    expect(defeatStore.getUndoDepth()).toBe(0);

    // A second Rewind walks further back to S_{T-2} / S_{T-1}.
    expect(defeatStore.rewind()).toBe(true);
    expect(defeatStore.getState()).toEqual(previousTurnStart);
    expect(defeatStore.getRewindCharges()).toBe(0);
    expect(defeatStore.getRewindsUsed()).toBe(2);
    expect(defeatStore.canRewind()).toBe(false);
    expect(defeatStore.rewind()).toBe(false);

    // s2 was never mutated by the rewind/discard flow.
    expect(s2.turn).toBe(2);
    expect(s2Preview.intents.length).toBeGreaterThanOrEqual(0);
  });

  it('exports and restores attempt snapshots with exact stacks and preview', () => {
    const store = startL1();
    store.dispatch({ type: 'bolt', wizard: 'Gust', target: 'M1' });
    store.dispatch({ type: 'endTurn' });
    store.dispatch({ type: 'move', wizard: 'Gust', to: { x: 2, y: 2 } });
    const exported = store.exportAttempt();
    const exportedPreview = store.getPreview();
    expect(exported.undoStack).toHaveLength(1);
    expect(exported.rewindStack).toHaveLength(1);
    expect(exported.rewindCharges).toBe(2);
    expect(exported.rewindsUsed).toBe(0);

    const clone = createGameStore(requireLevel('L1'), { attempt: exported });
    expect(clone.getState()).toEqual(store.getState());
    expect(clone.getPreview()).toEqual(store.getPreview());
    expect(clone.getUndoDepth()).toBe(1);
    expect(clone.canUndo()).toBe(true);
    expect(clone.canRewind()).toBe(true);
    expect(clone.getRewindCharges()).toBe(2);
    expect(clone.getRewindsUsed()).toBe(0);

    clone.rewind();
    expect(clone.getRewindCharges()).toBe(1);
    expect(clone.getRewindsUsed()).toBe(1);
    expect(clone.undo()).toBe(false);

    // restoreAttempt swaps the live attempt and invalidates cached preview.
    expect(clone.restoreAttempt(exported)).toBe(true);
    expect(clone.getState()).toEqual(store.getState());
    expect(clone.getPreview()).toEqual(exportedPreview);
    expect(clone.getUndoDepth()).toBe(1);
    expect(clone.getRewindCharges()).toBe(2);
    expect(clone.getRewindsUsed()).toBe(0);
    expect(clone.restoreAttempt({} as never)).toBe(false);
  });

  it('reports stars unchanged for the same restored state and never mutates the initial copy', () => {
    const level = requireLevel('L1');
    const initial = levelToGameState(level);
    const initialPreview = preview(initial);
    const store = startL1();
    expect(
      store.dispatch({ type: 'move', wizard: 'Gust', to: { x: 2, y: 1 } }).ok,
    ).toBe(true);
    store.dispatch({ type: 'bolt', wizard: 'Gust', target: 'M1' });
    store.undo();
    store.undo();
    expect(store.getState()).toEqual(initial);
    expect(store.getPreview()).toEqual(initialPreview);
    expect(evaluateStars(store.getState(), level.par).stars).toBe(
      evaluateStars(initial, level.par).stars,
    );
  });
});
