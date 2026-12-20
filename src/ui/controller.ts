import { unitAt } from '../rules/geometry';
import type {
  Coord,
  Direction,
  ActionResult,
  Spell,
} from '../rules/types';
import {
  buildViewModel,
  legalGaleDirections,
  legalSwapTargets,
  legalWardTiles,
  type GameViewModel,
  type TargetingMode,
} from '../render/viewModel';
import {
  createGameStore,
  type GameStore,
} from '../state/store';

/**
 * Tap/input state machine for the gameplay layer.
 *
 * The controller owns UI selection/targeting/drag state only. Every gameplay
 * transition is dispatched to the store (and therefore to the pure rules
 * engine); disabled controls and illegal taps never dispatch. Undo/Rewind
 * delegate to the store's attempt history and clear targeting/drag on restore.
 */

export interface GaleDragState {
  readonly active: boolean;
  readonly wizard: string | null;
  readonly targetId: string | null;
  readonly direction: Direction | null;
}

export interface ControllerState {
  readonly selectedWizard: string | null;
  readonly targeting: TargetingMode | null;
  readonly galeDrag: GaleDragState;
}

export type ControllerListener = (controller: GameController) => void;

export interface GameController {
  readonly store: GameStore;
  getState(): ControllerState;
  getViewModel(): GameViewModel;
  subscribe(listener: ControllerListener): () => void;
  selectWizard(name: string): boolean;
  selectSpell(spell: Spell): boolean;
  tapTile(coord: Coord): boolean;
  chooseDirection(direction: Direction): boolean;
  startGaleDrag(coord: Coord): boolean;
  updateGaleDrag(coord: Coord): Direction | null;
  endGaleDrag(): boolean;
  cancelGaleDrag(): boolean;
  cancel(): boolean;
  endTurn(): ActionResult | null;
  undo(): boolean;
  rewind(): boolean;
  setLabels(enabled: boolean): void;
}

export interface CreateControllerOptions {
  readonly store?: GameStore;
  readonly labels?: boolean;
}

const NO_DRAG: GaleDragState = {
  active: false,
  wizard: null,
  targetId: null,
  direction: null,
};

function isTargetingSpell(
  targeting: TargetingMode | null,
  spell: Spell,
  wizard: string | null,
): boolean {
  if (!targeting || wizard === null || targeting.wizard !== wizard) {
    return false;
  }
  switch (spell) {
    case 'Bolt':
      return targeting.kind === 'bolt';
    case 'Gale':
      return (
        targeting.kind === 'gale-target' ||
        targeting.kind === 'gale-direction'
      );
    case 'Swap':
      return targeting.kind === 'swap';
    case 'Ward':
      return targeting.kind === 'ward';
  }
}

function targetingForSpell(spell: Spell, wizard: string): TargetingMode {
  switch (spell) {
    case 'Bolt':
      return { kind: 'bolt', wizard };
    case 'Gale':
      return { kind: 'gale-target', wizard };
    case 'Swap':
      return { kind: 'swap', wizard };
    case 'Ward':
      return { kind: 'ward', wizard };
  }
}

function inferDirection(from: Coord, to: Coord): Direction | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) {
    return null;
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'E' : 'W';
  }
  return dy > 0 ? 'N' : 'S';
}

export function createController(
  options: CreateControllerOptions = {},
): GameController {
  const store = options.store ?? createGameStore();
  const initialState = store.getState();
  let selectedWizard: string | null =
    store.level.squad.find((name) => initialState.wizards[name]) ?? null;
  let targeting: TargetingMode | null = null;
  let galeDrag: GaleDragState = NO_DRAG;
  let labels = options.labels === true;
  const listeners = new Set<ControllerListener>();

  const emit = (): void => {
    for (const listener of [...listeners]) {
      listener(controller);
    }
  };

  const getViewModel = (): GameViewModel =>
    buildViewModel(store.getState(), store.level, {
      selectedWizard,
      targeting,
      galePreviewDirection:
        targeting?.kind === 'gale-direction' && galeDrag.active
          ? galeDrag.direction
          : null,
      labels,
      undoAvailable: store.canUndo(),
      rewindAvailable: store.canRewind(),
      rewindCharges: store.getRewindCharges(),
      rewindsUsed: store.getRewindsUsed(),
      undoDepth: store.getUndoDepth(),
    });

  const clearTargeting = (): void => {
    targeting = null;
    galeDrag = NO_DRAG;
  };

  const selectWizard = (name: string): boolean => {
    if (store.isLocked()) {
      return false;
    }
    const state = store.getState();
    const wizard = state.wizards[name];
    if (!state.squad.includes(name) || !wizard) {
      return false;
    }
    if (wizard.moved && wizard.cast) {
      return false;
    }
    if (selectedWizard === name && targeting === null) {
      return false;
    }
    selectedWizard = name;
    clearTargeting();
    emit();
    return true;
  };

  const selectSpell = (spell: Spell): boolean => {
    if (store.isLocked() || selectedWizard === null) {
      return false;
    }
    if (isTargetingSpell(targeting, spell, selectedWizard)) {
      clearTargeting();
      emit();
      return true;
    }
    const view = getViewModel();
    const card = view.spells.find((item) => item.spell === spell);
    if (!card || card.disabled || !card.available) {
      return false;
    }
    targeting = targetingForSpell(spell, selectedWizard);
    galeDrag = NO_DRAG;
    emit();
    return true;
  };

  const dispatchAction = (
    action: Parameters<GameStore['dispatch']>[0],
  ): boolean => {
    const result = store.dispatch(action);
    return result.ok;
  };

  const tapTile = (coord: Coord): boolean => {
    if (store.isLocked()) {
      return false;
    }
    const state = store.getState();
    const occupant = unitAt(state, coord);
    const current = targeting;

    if (current !== null) {
      if (current.kind === 'swap') {
        if (occupant === null) {
          clearTargeting();
          emit();
          return true;
        }
        const targetId =
          occupant.kind === 'wizard' ? occupant.wizard : occupant.enemyId;
        const legalTargets = legalSwapTargets(state, current.wizard);
        if (!legalTargets.includes(targetId)) {
          return false;
        }
        const ok = dispatchAction({
          type: 'swap',
          wizard: current.wizard,
          target: targetId,
        });
        if (!ok) {
          return false;
        }
        clearTargeting();
        emit();
        return true;
      }

      if (current.kind === 'ward') {
        const legalTiles = legalWardTiles(state, current.wizard);
        if (
          !legalTiles.some(
            (tile) => tile.x === coord.x && tile.y === coord.y,
          )
        ) {
          return false;
        }
        const ok = dispatchAction({
          type: 'ward',
          wizard: current.wizard,
          tile: { x: coord.x, y: coord.y },
        });
        if (!ok) {
          return false;
        }
        clearTargeting();
        emit();
        return true;
      }

      if (
        occupant !== null &&
        occupant.kind === 'wizard' &&
        state.squad.includes(occupant.wizard)
      ) {
        return selectWizard(occupant.wizard);
      }

      if (current.kind === 'bolt' || current.kind === 'gale-target') {
        if (occupant !== null && occupant.kind === 'enemy') {
          const view = getViewModel();
          const spell = current.kind === 'bolt' ? 'Bolt' : 'Gale';
          const card = view.spells.find((item) => item.spell === spell);
          if (!card || !card.legalTargets.includes(occupant.enemyId)) {
            return false;
          }
          if (current.kind === 'bolt') {
            const ok = dispatchAction({
              type: 'bolt',
              wizard: current.wizard,
              target: occupant.enemyId,
            });
            if (!ok) {
              return false;
            }
            clearTargeting();
            emit();
            return true;
          }
          targeting = {
            kind: 'gale-direction',
            wizard: current.wizard,
            targetId: occupant.enemyId,
          };
          galeDrag = NO_DRAG;
          emit();
          return true;
        }
        if (occupant === null) {
          clearTargeting();
          emit();
          return true;
        }
        return false;
      }

      if (current.kind === 'gale-direction') {
        if (occupant !== null && occupant.kind === 'enemy') {
          const view = getViewModel();
          const card = view.spells.find((item) => item.spell === 'Gale');
          if (!card || !card.legalTargets.includes(occupant.enemyId)) {
            return false;
          }
          targeting = {
            kind: 'gale-direction',
            wizard: current.wizard,
            targetId: occupant.enemyId,
          };
          galeDrag = NO_DRAG;
          emit();
          return true;
        }
        if (occupant === null) {
          clearTargeting();
          emit();
          return true;
        }
        return false;
      }
    }

    if (
      occupant !== null &&
      occupant.kind === 'wizard' &&
      state.squad.includes(occupant.wizard)
    ) {
      return selectWizard(occupant.wizard);
    }

    if (selectedWizard !== null && occupant === null) {
      const view = getViewModel();
      const legal = view.legalMoves.some(
        (tile) => tile.x === coord.x && tile.y === coord.y,
      );
      if (!legal) {
        return false;
      }
      const ok = dispatchAction({
        type: 'move',
        wizard: selectedWizard,
        to: { x: coord.x, y: coord.y },
      });
      if (!ok) {
        return false;
      }
      emit();
      return true;
    }

    return false;
  };

  const chooseDirection = (direction: Direction): boolean => {
    if (
      store.isLocked() ||
      targeting === null ||
      targeting.kind !== 'gale-direction'
    ) {
      return false;
    }
    const current = targeting;
    const legalDirections = legalGaleDirections(
      store.getState(),
      current.wizard,
      current.targetId,
    );
    if (!legalDirections.includes(direction)) {
      return false;
    }
    const ok = dispatchAction({
      type: 'gale',
      wizard: current.wizard,
      target: current.targetId,
      direction,
    });
    if (!ok) {
      return false;
    }
    clearTargeting();
    emit();
    return true;
  };

  const startGaleDrag = (coord: Coord): boolean => {
    if (
      store.isLocked() ||
      targeting === null ||
      (targeting.kind !== 'gale-target' &&
        targeting.kind !== 'gale-direction')
    ) {
      return false;
    }
    const state = store.getState();
    const occupant = unitAt(state, coord);
    if (occupant === null || occupant.kind !== 'enemy') {
      return false;
    }
    const wizard = targeting.wizard;
    const legalTargets = legalGaleDirections(
      state,
      wizard,
      occupant.enemyId,
    );
    const view = getViewModel();
    const card = view.spells.find((item) => item.spell === 'Gale');
    if (
      !card ||
      !card.legalTargets.includes(occupant.enemyId) ||
      legalTargets.length === 0
    ) {
      return false;
    }
    targeting = {
      kind: 'gale-direction',
      wizard,
      targetId: occupant.enemyId,
    };
    galeDrag = {
      active: true,
      wizard,
      targetId: occupant.enemyId,
      direction: null,
    };
    emit();
    return true;
  };

  const updateGaleDrag = (coord: Coord): Direction | null => {
    if (
      store.isLocked() ||
      !galeDrag.active ||
      targeting === null ||
      targeting.kind !== 'gale-direction'
    ) {
      return null;
    }
    const state = store.getState();
    const target = state.enemies.find(
      (enemy) => enemy.id === galeDrag.targetId && enemy.hp > 0,
    );
    if (!target) {
      clearTargeting();
      emit();
      return null;
    }
    const inferred = inferDirection(
      { x: target.x, y: target.y },
      coord,
    );
    let direction: Direction | null = null;
    if (inferred !== null) {
      const legal = legalGaleDirections(
        state,
        galeDrag.wizard,
        galeDrag.targetId,
      );
      direction = legal.includes(inferred) ? inferred : null;
    }
    if (galeDrag.direction !== direction) {
      galeDrag = { ...galeDrag, direction };
      emit();
    }
    return direction;
  };

  const endGaleDrag = (): boolean => {
    if (
      store.isLocked() ||
      !galeDrag.active ||
      targeting === null ||
      targeting.kind !== 'gale-direction'
    ) {
      galeDrag = NO_DRAG;
      return false;
    }
    const wizard = targeting.wizard;
    const targetId = targeting.targetId;
    const direction = galeDrag.direction;
    if (direction === null) {
      // Dragged back to center or released without a legal direction: cancel.
      clearTargeting();
      emit();
      return false;
    }
    const legalDirections = legalGaleDirections(
      store.getState(),
      wizard,
      targetId,
    );
    if (!legalDirections.includes(direction)) {
      galeDrag = NO_DRAG;
      emit();
      return false;
    }
    const ok = dispatchAction({
      type: 'gale',
      wizard,
      target: targetId,
      direction,
    });
    if (!ok) {
      return false;
    }
    clearTargeting();
    emit();
    return true;
  };

  const cancelGaleDrag = (): boolean => {
    if (store.isLocked()) {
      return false;
    }
    if (!galeDrag.active && targeting?.kind !== 'gale-direction') {
      return false;
    }
    clearTargeting();
    emit();
    return true;
  };

  const cancel = (): boolean => {
    if (store.isLocked() || targeting === null) {
      return false;
    }
    clearTargeting();
    emit();
    return true;
  };

  const endTurn = (): ActionResult | null => {
    if (store.isLocked()) {
      return null;
    }
    const hadTargeting = targeting !== null;
    clearTargeting();
    const result = store.dispatch({ type: 'endTurn' });
    if (result.ok || hadTargeting) {
      emit();
    }
    return result;
  };

  const undo = (): boolean => {
    if (!store.undo()) {
      return false;
    }
    clearTargeting();
    emit();
    return true;
  };

  const rewind = (): boolean => {
    if (!store.rewind()) {
      return false;
    }
    clearTargeting();
    emit();
    return true;
  };

  const setLabels = (enabled: boolean): void => {
    if (labels === enabled) {
      return;
    }
    labels = enabled;
    emit();
  };

  const controller: GameController = {
    store,
    getState: () => ({ selectedWizard, targeting, galeDrag }),
    getViewModel,
    subscribe(listener: ControllerListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    selectWizard,
    selectSpell,
    tapTile,
    chooseDirection,
    startGaleDrag,
    updateGaleDrag,
    endGaleDrag,
    cancelGaleDrag,
    cancel,
    endTurn,
    undo,
    rewind,
    setLabels,
  };

  return controller;
}
