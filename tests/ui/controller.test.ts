import { describe, expect, it, vi } from 'vitest';
import { requireLevel } from '../../src/content/levels';
import { createGameStore } from '../../src/state/store';
import { createController } from '../../src/ui/controller';
import type { Direction } from '../../src/rules/types';

function createL1Controller() {
  const store = createGameStore(requireLevel('L1'));
  return { store, controller: createController({ store }) };
}

describe('controller selection and movement (T3)', () => {
  it('starts with Gust selected and reflects the squad chip', () => {
    const { controller } = createL1Controller();
    expect(controller.getState().selectedWizard).toBe('Gust');
    const gustChip = controller
      .getViewModel()
      .squad.find((chip) => chip.name === 'Gust');
    expect(gustChip).toMatchObject({
      selected: true,
      movePip: true,
      castPip: true,
    });
    expect(controller.selectWizard('Gust')).toBe(false);
  });

  it('moves via a legal tile tap and ignores illegal taps', () => {
    const { store, controller } = createL1Controller();
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    expect(controller.tapTile({ x: 1, y: 4 })).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(store.getState().wizards.Gust).toMatchObject({ x: 3, y: 1 });

    expect(controller.tapTile({ x: 2, y: 1 })).toBe(true);
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
    expect(dispatchSpy).toHaveBeenCalledWith({
      type: 'move',
      wizard: 'Gust',
      to: { x: 2, y: 1 },
    });
    expect(store.getState().wizards.Gust).toMatchObject({
      x: 2,
      y: 1,
      moved: true,
    });
    expect(controller.getViewModel().legalMoves).toEqual([]);
  });

  it('switches selection between squad wizards and clears targeting', () => {
    const store = createGameStore(requireLevel('L2'));
    const controller = createController({ store });
    expect(controller.getState().selectedWizard).toBe('Gust');

    expect(controller.selectWizard('Slipp')).toBe(true);
    expect(controller.getState().selectedWizard).toBe('Slipp');
    expect(controller.getViewModel().selectedWizard).toBe('Slipp');

    expect(controller.selectSpell('Bolt')).toBe(true);
    expect(controller.getState().targeting).toEqual({
      kind: 'bolt',
      wizard: 'Slipp',
    });

    const gust = store.getState().wizards.Gust;
    expect(gust).toBeDefined();
    expect(controller.tapTile({ x: gust?.x ?? 0, y: gust?.y ?? 0 })).toBe(
      true,
    );
    expect(controller.getState().selectedWizard).toBe('Gust');
    expect(controller.getState().targeting).toBeNull();
  });
});

describe('controller spell targeting and casts (T3)', () => {
  it('enters and cancels Bolt and Gale targeting', () => {
    const { store, controller } = createL1Controller();
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    expect(controller.selectSpell('Bolt')).toBe(true);
    expect(controller.getState().targeting).toEqual({
      kind: 'bolt',
      wizard: 'Gust',
    });
    expect(controller.getViewModel().targeting.kind).toBe('bolt');
    expect(controller.cancel()).toBe(true);
    expect(controller.getState().targeting).toBeNull();
    expect(controller.cancel()).toBe(false);

    expect(controller.selectSpell('Gale')).toBe(true);
    expect(controller.getState().targeting).toEqual({
      kind: 'gale-target',
      wizard: 'Gust',
    });
    expect(controller.selectSpell('Gale')).toBe(true);
    expect(controller.getState().targeting).toBeNull();
    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it('casts Bolt on a tapped legal enemy', () => {
    const { store, controller } = createL1Controller();
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    controller.selectSpell('Bolt');
    expect(controller.tapTile({ x: 4, y: 1 })).toBe(true);
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
    expect(dispatchSpy).toHaveBeenCalledWith({
      type: 'bolt',
      wizard: 'Gust',
      target: 'M1',
    });
    expect(controller.getState().targeting).toBeNull();
    expect(store.getState().enemies.map((enemy) => enemy.id)).toEqual([
      'M2',
      'M3',
    ]);
    expect(store.getState().wizards.Gust?.cast).toBe(true);
  });

  it('ignores a tapped enemy that is not a legal target', () => {
    const store = createGameStore(requireLevel('L2'));
    const controller = createController({ store });
    controller.selectSpell('Bolt');
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    // S1 is out of range from Gust on L2.
    const spitter = store
      .getState()
      .enemies.find((enemy) => enemy.id === 'S1');
    expect(spitter).toBeDefined();
    expect(
      controller.tapTile({ x: spitter?.x ?? 0, y: spitter?.y ?? 0 }),
    ).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(controller.getState().targeting).toEqual({
      kind: 'bolt',
      wizard: 'Gust',
    });
  });

  it('selects a Gale target and dispatches all four directions', () => {
    const directions: readonly Direction[] = ['N', 'E', 'S', 'W'];
    for (const direction of directions) {
      const { store, controller } = createL1Controller();
      controller.selectSpell('Gale');
      expect(controller.tapTile({ x: 2, y: 3 })).toBe(true);
      expect(controller.getState().targeting).toEqual({
        kind: 'gale-direction',
        wizard: 'Gust',
        targetId: 'M3',
      });
      expect(controller.getViewModel().targeting.directions).toEqual([
        'N',
        'E',
        'S',
        'W',
      ]);
      const dispatchSpy = vi.spyOn(store, 'dispatch');
      expect(controller.chooseDirection(direction)).toBe(true);
      expect(dispatchSpy).toHaveBeenCalledTimes(1);
      expect(dispatchSpy).toHaveBeenCalledWith({
        type: 'gale',
        wizard: 'Gust',
        target: 'M3',
        direction,
      });
      expect(controller.getState().targeting).toBeNull();
      expect(store.getState().wizards.Gust?.cast).toBe(true);
      expect(store.getState().won).toBe(false);
    }
  });

  it('does not dispatch directions when no Gale target is selected', () => {
    const { store, controller } = createL1Controller();
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    expect(controller.chooseDirection('N')).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalled();
  });
});

describe('controller End Turn and terminal locking (T3)', () => {
  it('dispatches End Turn and clears targeting', () => {
    const { store, controller } = createL1Controller();
    controller.selectSpell('Bolt');
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    const result = controller.endTurn();
    expect(result).not.toBeNull();
    expect(result?.ok).toBe(true);
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
    expect(dispatchSpy).toHaveBeenCalledWith({ type: 'endTurn' });
    expect(controller.getState().targeting).toBeNull();
    expect(store.getState().turn).toBe(2);
    expect(store.getState().coreHp).toBe(2);
  });

  it('locks every input after victory from the reference line', () => {
    const { store, controller } = createL1Controller();
    controller.selectSpell('Bolt');
    controller.tapTile({ x: 4, y: 1 });
    controller.endTurn();
    expect(store.getState().turn).toBe(2);
    expect(store.getState().coreHp).toBe(3);

    controller.selectSpell('Gale');
    expect(controller.tapTile({ x: 3, y: 2 })).toBe(true);
    expect(controller.chooseDirection('N')).toBe(true);

    expect(store.isLocked()).toBe(true);
    expect(store.getState().won).toBe(true);
    const view = controller.getViewModel();
    expect(view.terminal).toEqual({ locked: true, won: true, lost: false });
    expect(view.victory).toMatchObject({
      active: true,
      won: true,
      stars: 3,
      turnSummary: 'Turn 2 / Par 2',
      coreSummary: 'Core 3/3',
    });

    const dispatchSpy = vi.spyOn(store, 'dispatch');
    expect(controller.selectWizard('Gust')).toBe(false);
    expect(controller.selectSpell('Bolt')).toBe(false);
    expect(controller.tapTile({ x: 1, y: 1 })).toBe(false);
    expect(controller.chooseDirection('N')).toBe(false);
    expect(controller.cancel()).toBe(false);
    expect(controller.endTurn()).toBeNull();
    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it('does not dispatch disabled spells after casting', () => {
    const { store, controller } = createL1Controller();
    controller.selectSpell('Bolt');
    controller.tapTile({ x: 4, y: 1 });
    expect(store.getState().wizards.Gust?.cast).toBe(true);

    const dispatchSpy = vi.spyOn(store, 'dispatch');
    expect(controller.selectSpell('Bolt')).toBe(false);
    expect(controller.selectSpell('Gale')).toBe(false);
    expect(controller.chooseDirection('N')).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it('dims a spent wizard and refuses to select it again', () => {
    const store = createGameStore(requireLevel('L2'));
    const controller = createController({ store });
    // Spend both Gust actions: Bolt M1 and Move to D3.
    expect(controller.selectSpell('Bolt')).toBe(true);
    expect(controller.tapTile({ x: 2, y: 3 })).toBe(true);
    expect(controller.tapTile({ x: 4, y: 3 })).toBe(true);
    expect(store.getState().wizards.Gust).toMatchObject({
      moved: true,
      cast: true,
    });
    expect(controller.selectWizard('Slipp')).toBe(true);

    const gustChip = controller
      .getViewModel()
      .squad.find((chip) => chip.name === 'Gust');
    expect(gustChip).toMatchObject({
      disabled: true,
      actionsRemaining: 0,
      movePip: false,
      castPip: false,
    });
    expect(controller.selectWizard('Gust')).toBe(false);
    expect(controller.getState().selectedWizard).toBe('Slipp');
  });
});

describe('controller Stage 5 Swap/Ward, Gale drag, guards (T4)', () => {
  it('commits legal Swap targets, refuses illegal unit taps, and cancels on empty space', () => {
    const store = createGameStore(requireLevel('L2'));
    const controller = createController({ store });
    expect(controller.selectWizard('Slipp')).toBe(true);
    expect(controller.selectSpell('Swap')).toBe(true);
    expect(controller.getState().targeting).toEqual({
      kind: 'swap',
      wizard: 'Slipp',
    });
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    // Self and out-of-range ally taps are refused without dispatching.
    expect(controller.tapTile({ x: 3, y: 5 })).toBe(false); // Slipp itself
    expect(controller.tapTile({ x: 4, y: 2 })).toBe(false); // Gust out of range
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(controller.getState().targeting).toEqual({
      kind: 'swap',
      wizard: 'Slipp',
    });

    // Empty space cancels targeting without dispatching.
    expect(controller.tapTile({ x: 1, y: 1 })).toBe(true);
    expect(controller.getState().targeting).toBeNull();
    expect(dispatchSpy).not.toHaveBeenCalled();

    // Re-select Swap and commit on a legal Spitter target.
    expect(controller.selectSpell('Swap')).toBe(true);
    expect(controller.tapTile({ x: 1, y: 5 })).toBe(true);
    expect(dispatchSpy).toHaveBeenCalledWith({
      type: 'swap',
      wizard: 'Slipp',
      target: 'S1',
    });
    expect(controller.getState().targeting).toBeNull();
    expect(store.getState().wizards.Slipp).toMatchObject({ x: 1, y: 5 });
    expect(store.getState().enemies.find((enemy) => enemy.id === 'S1')).toMatchObject({
      x: 3,
      y: 5,
    });
  });

  it('allows Swap with another living squad wizard in range', () => {
    const store = createGameStore(requireLevel('L3'));
    const controller = createController({ store });
    controller.selectWizard('Slipp');
    expect(controller.selectSpell('Swap')).toBe(true);
    expect(controller.tapTile({ x: 1, y: 2 })).toBe(true); // Gust at A2
    expect(store.getState().wizards.Slipp).toMatchObject({ x: 1, y: 2 });
    expect(store.getState().wizards.Gust).toMatchObject({ x: 1, y: 1 });
  });

  it('commits legal Ward tiles and refuses illegal tiles keeping targeting', () => {
    const store = createGameStore(requireLevel('L3'));
    const controller = createController({ store });
    expect(controller.selectWizard('Bram')).toBe(true);
    expect(controller.selectSpell('Ward')).toBe(true);
    expect(controller.getState().targeting).toEqual({
      kind: 'ward',
      wizard: 'Bram',
    });
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    // Wall, enemy, and out-of-range floor taps are refused.
    expect(controller.tapTile({ x: 1, y: 4 })).toBe(false);
    expect(controller.tapTile({ x: 3, y: 4 })).toBe(false);
    expect(controller.tapTile({ x: 1, y: 1 })).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(controller.getState().targeting).toEqual({
      kind: 'ward',
      wizard: 'Bram',
    });

    // Re-tapping Ward cancels targeting.
    expect(controller.selectSpell('Ward')).toBe(true);
    expect(controller.getState().targeting).toBeNull();

    expect(controller.selectSpell('Ward')).toBe(true);
    expect(controller.tapTile({ x: 5, y: 4 })).toBe(true); // E4 empty floor
    expect(dispatchSpy).toHaveBeenCalledWith({
      type: 'ward',
      wizard: 'Bram',
      tile: { x: 5, y: 4 },
    });
    expect(controller.getState().targeting).toBeNull();
    expect(store.getState().ward).toEqual({ x: 5, y: 4 });
  });

  it('re-tapping any active spell cancels targeting without dispatching', () => {
    const store = createGameStore(requireLevel('L3'));
    const controller = createController({ store });
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    controller.selectWizard('Slipp');
    expect(controller.selectSpell('Swap')).toBe(true);
    expect(controller.selectSpell('Swap')).toBe(true);
    expect(controller.getState().targeting).toBeNull();
    controller.selectWizard('Bram');
    expect(controller.selectSpell('Ward')).toBe(true);
    expect(controller.selectSpell('Ward')).toBe(true);
    expect(controller.getState().targeting).toBeNull();
    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it('drags a Gale trajectory, commits a legal release, and cancels back at center', () => {
    const store = createGameStore(requireLevel('L1'));
    const controller = createController({ store });
    expect(controller.selectSpell('Gale')).toBe(true);
    expect(controller.startGaleDrag({ x: 2, y: 2 })).toBe(true); // M2 at B2
    expect(controller.getState().targeting).toEqual({
      kind: 'gale-direction',
      wizard: 'Gust',
      targetId: 'M2',
    });
    expect(controller.getState().galeDrag).toMatchObject({
      active: true,
      direction: null,
    });
    expect(controller.getViewModel().galeTrajectory).toBeNull();

    expect(controller.updateGaleDrag({ x: 2, y: 2 })).toBeNull();
    expect(controller.updateGaleDrag({ x: 2, y: 4 })).toBe('N');
    const preview = controller.getViewModel();
    expect(preview.galeTrajectory).toMatchObject({
      direction: 'N',
      legal: true,
      collision: 'unit',
      damage: 1,
    });
    expect(preview.targeting.trajectory).toEqual(preview.galeTrajectory);

    const dispatchSpy = vi.spyOn(store, 'dispatch');
    // Drag back to the target center previews no direction.
    expect(controller.updateGaleDrag({ x: 2, y: 2 })).toBeNull();
    expect(controller.getViewModel().galeTrajectory).toBeNull();
    expect(controller.endGaleDrag()).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(controller.getState().targeting).toBeNull();

    // Fresh drag commits on release of a legal direction.
    expect(controller.selectSpell('Gale')).toBe(true);
    expect(controller.startGaleDrag({ x: 2, y: 2 })).toBe(true);
    expect(controller.updateGaleDrag({ x: 2, y: 4 })).toBe('N');
    expect(controller.endGaleDrag()).toBe(true);
    expect(dispatchSpy).toHaveBeenCalledWith({
      type: 'gale',
      wizard: 'Gust',
      target: 'M2',
      direction: 'N',
    });
    expect(controller.getState().targeting).toBeNull();
    expect(controller.getState().galeDrag.active).toBe(false);
    expect(store.getState().wizards.Gust?.cast).toBe(true);
  });

  it('refuses illegal Gale drag starts and cancels illegal releases', () => {
    const store = createGameStore(requireLevel('L2'));
    const controller = createController({ store });
    controller.selectSpell('Gale');
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    // S1 at A5 is out of range from Gust at D2.
    expect(controller.startGaleDrag({ x: 1, y: 5 })).toBe(false);
    expect(controller.getState().galeDrag.active).toBe(false);
    expect(controller.getState().targeting).toEqual({
      kind: 'gale-target',
      wizard: 'Gust',
    });

    // Legal target M1 at B3 but released with no legal direction.
    expect(controller.startGaleDrag({ x: 2, y: 3 })).toBe(true);
    expect(controller.endGaleDrag()).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(controller.getState().targeting).toBeNull();
  });

  it('delegates enabled Undo/Rewind to the store and updates labels without dispatching', () => {
    const store = createGameStore(requireLevel('L1'));
    const controller = createController({ store });
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    expect(controller.undo()).toBe(false);
    expect(controller.rewind()).toBe(false);
    expect(controller.setLabels(true)).toBeUndefined();
    expect(controller.getViewModel().labels).toBe(true);
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(controller.getViewModel().undo).toMatchObject({
      available: false,
      disabled: true,
      label: 'Undo',
      reason: 'No actions to undo this turn.',
    });
    expect(controller.getViewModel().rewind).toMatchObject({
      available: false,
      disabled: true,
      charges: 2,
      rewindsUsed: 0,
      label: 'Rewind 2',
      reason: 'No completed turn to rewind to.',
    });
  });

  it('undoes stored actions, clears targeting/drag, and restores exact state and preview', () => {
    const store = createGameStore(requireLevel('L1'));
    const controller = createController({ store });
    const initial = store.getState();
    const initialPreview = store.getPreview();

    expect(controller.tapTile({ x: 2, y: 1 })).toBe(true);
    expect(controller.getViewModel().undo.available).toBe(true);
    expect(controller.getViewModel().undo.accessibleLabel).toBe(
      'Undo last action',
    );
    // Enter Gale direction targeting and drag state; Undo must clear both.
    expect(controller.selectSpell('Gale')).toBe(true);
    expect(controller.tapTile({ x: 2, y: 2 })).toBe(true);
    expect(controller.startGaleDrag({ x: 2, y: 2 })).toBe(true);
    expect(controller.getState().galeDrag.active).toBe(true);

    const dispatchSpy = vi.spyOn(store, 'dispatch');
    expect(controller.undo()).toBe(true);
    expect(store.getState()).toEqual(initial);
    expect(store.getPreview()).toEqual(initialPreview);
    expect(controller.getState().targeting).toBeNull();
    expect(controller.getState().galeDrag.active).toBe(false);
    expect(controller.getViewModel().undo.disabled).toBe(true);
    expect(controller.getViewModel().undo.reason).toBe(
      'No actions to undo this turn.',
    );
    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it('rewinds to the previous turn during Player Phase and from Defeat', () => {
    const store = createGameStore(requireLevel('L1'));
    const controller = createController({ store });
    const initial = store.getState();

    expect(controller.selectSpell('Bolt')).toBe(true);
    expect(controller.tapTile({ x: 4, y: 1 })).toBe(true);
    expect(controller.endTurn()?.ok).toBe(true);
    expect(store.getState().turn).toBe(2);
    expect(controller.getViewModel().rewind).toMatchObject({
      available: true,
      disabled: false,
      charges: 2,
      label: 'Rewind 2',
    });
    expect(controller.getViewModel().rewind.accessibleLabel).toContain(
      'restore the previous turn',
    );

    expect(controller.selectSpell('Gale')).toBe(true);
    expect(controller.rewind()).toBe(true);
    expect(store.getState()).toEqual(initial);
    expect(controller.getState().targeting).toBeNull();
    expect(controller.getViewModel().rewind).toMatchObject({
      available: false,
      disabled: true,
      charges: 1,
      rewindsUsed: 1,
      label: 'Rewind 1',
      reason: 'No completed turn to rewind to.',
    });
    expect(controller.getViewModel().victory.rewinds).toBe(1);

    // Defeat-screen rewind is allowed while charges remain.
    const defeatStore = createGameStore(requireLevel('L1'));
    const defeatController = createController({ store: defeatStore });
    let guard = 0;
    while (!defeatStore.getState().lost && guard < 10) {
      defeatController.endTurn();
      guard += 1;
    }
    expect(defeatStore.getState().lost).toBe(true);
    expect(defeatController.getViewModel().rewind.available).toBe(true);
    expect(defeatController.rewind()).toBe(true);
    expect(defeatStore.getState().lost).toBe(false);
    expect(defeatStore.getRewindCharges()).toBe(1);
    expect(defeatStore.getRewindsUsed()).toBe(1);
  });

  it('locks drag and Undo/Rewind guards on terminal victory', () => {
    const { store, controller } = createL1Controller();
    controller.selectSpell('Bolt');
    controller.tapTile({ x: 4, y: 1 });
    controller.endTurn();
    controller.selectSpell('Gale');
    controller.tapTile({ x: 3, y: 2 });
    controller.chooseDirection('N');
    expect(store.getState().won).toBe(true);
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    expect(controller.undo()).toBe(false);
    expect(controller.rewind()).toBe(false);
    expect(controller.startGaleDrag({ x: 3, y: 2 })).toBe(false);
    expect(controller.updateGaleDrag({ x: 3, y: 4 })).toBeNull();
    expect(controller.endGaleDrag()).toBe(false);
    expect(controller.cancelGaleDrag()).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalled();
  });
});
