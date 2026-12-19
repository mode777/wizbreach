import { unitAt } from '../rules/geometry';
import type { Coord, Direction, ActionResult } from '../rules/types';
import {
  buildViewModel,
  legalGaleDirections,
  type GameViewModel,
  type TargetingMode,
} from '../render/viewModel';
import {
  createGameStore,
  type GameStore,
} from '../state/store';

/**
 * Tap/input state machine for the minimal L1 slice.
 *
 * The controller owns UI selection/targeting state only. Every gameplay
 * transition is dispatched to the store (and therefore to the pure rules
 * engine); disabled controls and illegal taps never dispatch.
 */

export interface ControllerState {
  readonly selectedWizard: string | null;
  readonly targeting: TargetingMode | null;
}

export type ControllerListener = (controller: GameController) => void;

export interface GameController {
  readonly store: GameStore;
  getState(): ControllerState;
  getViewModel(): GameViewModel;
  subscribe(listener: ControllerListener): () => void;
  selectWizard(name: string): boolean;
  selectSpell(spell: 'Bolt' | 'Gale'): boolean;
  tapTile(coord: Coord): boolean;
  chooseDirection(direction: Direction): boolean;
  cancel(): boolean;
  endTurn(): ActionResult | null;
}

export interface CreateControllerOptions {
  readonly store?: GameStore;
}

function isTargetingSpell(
  targeting: TargetingMode | null,
  spell: 'Bolt' | 'Gale',
  wizard: string | null,
): boolean {
  if (!targeting || wizard === null || targeting.wizard !== wizard) {
    return false;
  }
  if (spell === 'Bolt') {
    return targeting.kind === 'bolt';
  }
  return targeting.kind === 'gale-target' || targeting.kind === 'gale-direction';
}

export function createController(
  options: CreateControllerOptions = {},
): GameController {
  const store = options.store ?? createGameStore();
  const initialState = store.getState();
  let selectedWizard: string | null =
    store.level.squad.find((name) => initialState.wizards[name]) ?? null;
  let targeting: TargetingMode | null = null;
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
    });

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
    targeting = null;
    emit();
    return true;
  };

  const selectSpell = (spell: 'Bolt' | 'Gale'): boolean => {
    if (store.isLocked() || selectedWizard === null) {
      return false;
    }
    if (isTargetingSpell(targeting, spell, selectedWizard)) {
      targeting = null;
      emit();
      return true;
    }
    const view = getViewModel();
    const card = view.spells.find((item) => item.spell === spell);
    if (!card || card.disabled || !card.available) {
      return false;
    }
    targeting =
      spell === 'Bolt'
        ? { kind: 'bolt', wizard: selectedWizard }
        : { kind: 'gale-target', wizard: selectedWizard };
    emit();
    return true;
  };

  const dispatchAction = (action: Parameters<GameStore['dispatch']>[0]): boolean => {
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
            targeting = null;
            emit();
            return true;
          }
          targeting = {
            kind: 'gale-direction',
            wizard: current.wizard,
            targetId: occupant.enemyId,
          };
          emit();
          return true;
        }
        if (occupant === null) {
          targeting = null;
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
          emit();
          return true;
        }
        if (occupant === null) {
          targeting = null;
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
    if (store.isLocked() || targeting === null || targeting.kind !== 'gale-direction') {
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
    targeting = null;
    emit();
    return true;
  };

  const cancel = (): boolean => {
    if (store.isLocked() || targeting === null) {
      return false;
    }
    targeting = null;
    emit();
    return true;
  };

  const endTurn = (): ActionResult | null => {
    if (store.isLocked()) {
      return null;
    }
    const hadTargeting = targeting !== null;
    targeting = null;
    const result = store.dispatch({ type: 'endTurn' });
    if (result.ok || hadTargeting) {
      emit();
    }
    return result;
  };

  const controller: GameController = {
    store,
    getState: () => ({ selectedWizard, targeting }),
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
    cancel,
    endTurn,
  };

  return controller;
}
