import {
  containsCoord,
  inBounds,
  isDirection,
  manhattan,
  sameCoord,
  unitAt,
} from './geometry';
import { applyEnemyDamage, pushBudgetFor, resolvePush } from './push';
import type {
  ActionResult,
  ActionFailure,
  BoltAction,
  Coord,
  Direction,
  GaleAction,
  GameEvent,
  GameState,
  Spell,
  SwapAction,
  WardAction,
  WizardState,
} from './types';

const SIGNATURE_SPELLS: Readonly<Record<string, Spell>> = {
  Gust: 'Gale',
  Slipp: 'Swap',
  Bram: 'Ward',
};

/** Pure read-only lookup for a wizard's signature spell. */
export function signatureSpellFor(wizardName: string): Spell | null {
  return SIGNATURE_SPELLS[wizardName] ?? null;
}

/** Pure read-only spell list for a wizard: Bolt plus signature when known. */
export function spellsForWizard(wizardName: string): readonly Spell[] {
  const signature = signatureSpellFor(wizardName);
  return signature === null ? ['Bolt'] : ['Bolt', signature];
}

function failure(
  state: GameState,
  code: ActionFailure['code'],
  error: string,
): ActionFailure {
  return { ok: false, state, events: [], code, error };
}

function withWizardCast(
  state: GameState,
  wizard: WizardState,
  position?: Coord,
): GameState {
  return {
    ...state,
    wizards: {
      ...state.wizards,
      [wizard.name]: {
        ...wizard,
        ...(position ? { x: position.x, y: position.y } : {}),
        cast: true,
      },
    },
  };
}

function validateCast(
  state: GameState,
  wizardName: string,
  spell: Spell,
): WizardState | ActionFailure {
  if (state.won || state.lost) {
    return failure(state, 'game-over', 'The level has already ended.');
  }
  const wizard = state.wizards[wizardName];
  if (!wizard) {
    return failure(state, 'unknown-wizard', `Unknown wizard: ${wizardName}.`);
  }
  if (!state.squad.includes(wizardName)) {
    return failure(
      state,
      'not-in-squad',
      `${wizardName} is not in the current squad.`,
    );
  }
  if (wizard.cast) {
    return failure(
      state,
      'already-cast',
      `${wizardName} has already cast this turn.`,
    );
  }
  if (spell !== 'Bolt' && SIGNATURE_SPELLS[wizardName] !== spell) {
    return failure(
      state,
      'wizard-cannot-cast',
      `${wizardName} cannot cast ${spell}.`,
    );
  }
  return wizard;
}

function isFailure(
  value: WizardState | ActionFailure,
): value is ActionFailure {
  return 'ok' in value && value.ok === false;
}

export function castBolt(
  state: GameState,
  wizardName: string,
  targetId: string,
): ActionResult {
  const wizard = validateCast(state, wizardName, 'Bolt');
  if (isFailure(wizard)) {
    return wizard;
  }

  const target = state.enemies.find(
    (enemy) => enemy.id === targetId && enemy.hp > 0,
  );
  if (!target) {
    return failure(
      state,
      'invalid-target',
      `No living enemy with id ${targetId}.`,
    );
  }

  const distance = manhattan(
    { x: wizard.x, y: wizard.y },
    { x: target.x, y: target.y },
  );
  if (distance > 3) {
    return failure(
      state,
      'out-of-range',
      `${targetId} is out of range (${distance}).`,
    );
  }

  const events: GameEvent[] = [
    {
      type: 'cast',
      wizard: wizardName,
      spell: 'Bolt',
      target: targetId,
    },
  ];
  const next = withWizardCast(state, wizard);
  const result = applyEnemyDamage(next, targetId, 1, 'bolt', events);
  return { ok: true, state: result.state, events: result.events };
}

export function castGale(
  state: GameState,
  wizardName: string,
  targetId: string,
  direction: Direction,
): ActionResult {
  const wizard = validateCast(state, wizardName, 'Gale');
  if (isFailure(wizard)) {
    return wizard;
  }
  if (!isDirection(direction)) {
    return failure(
      state,
      'invalid-direction',
      `Invalid Gale direction: ${String(direction)}.`,
    );
  }

  const target = state.enemies.find(
    (enemy) => enemy.id === targetId && enemy.hp > 0,
  );
  if (!target) {
    return failure(
      state,
      'invalid-target',
      `No living enemy with id ${targetId}.`,
    );
  }

  const distance = manhattan(
    { x: wizard.x, y: wizard.y },
    { x: target.x, y: target.y },
  );
  if (distance > 3) {
    return failure(
      state,
      'out-of-range',
      `${targetId} is out of range (${distance}).`,
    );
  }

  const events: GameEvent[] = [
    {
      type: 'cast',
      wizard: wizardName,
      spell: 'Gale',
      target: targetId,
      direction,
    },
  ];
  const next = withWizardCast(state, wizard);
  const result = resolvePush(
    next,
    targetId,
    direction,
    pushBudgetFor(target.kind),
    events,
  );
  return { ok: true, state: result.state, events: result.events };
}

export function castSwap(
  state: GameState,
  wizardName: string,
  targetName: string,
): ActionResult {
  const wizard = validateCast(state, wizardName, 'Swap');
  if (isFailure(wizard)) {
    return wizard;
  }
  if (targetName === wizardName) {
    return failure(state, 'invalid-target', 'Slipp cannot swap with itself.');
  }

  const wizardFrom: Coord = { x: wizard.x, y: wizard.y };
  const targetWizard = state.wizards[targetName];
  if (targetWizard) {
    if (!state.squad.includes(targetName)) {
      return failure(
        state,
        'invalid-target',
        `${targetName} is not in the current squad.`,
      );
    }
    const targetFrom: Coord = { x: targetWizard.x, y: targetWizard.y };
    const distance = manhattan(wizardFrom, targetFrom);
    if (distance > 3) {
      return failure(
        state,
        'out-of-range',
        `${targetName} is out of range (${distance}).`,
      );
    }

    const events: GameEvent[] = [
      {
        type: 'cast',
        wizard: wizardName,
        spell: 'Swap',
        target: targetName,
      },
      {
        type: 'swap',
        wizard: wizardName,
        target: targetName,
        wizardFrom,
        wizardTo: targetFrom,
        targetFrom,
        targetTo: wizardFrom,
      },
    ];
    const next: GameState = {
      ...state,
      wizards: {
        ...state.wizards,
        [wizardName]: {
          ...wizard,
          x: targetFrom.x,
          y: targetFrom.y,
          cast: true,
        },
        [targetName]: {
          ...targetWizard,
          x: wizardFrom.x,
          y: wizardFrom.y,
        },
      },
    };
    return { ok: true, state: next, events };
  }

  const targetEnemy = state.enemies.find(
    (enemy) => enemy.id === targetName && enemy.hp > 0,
  );
  if (!targetEnemy) {
    return failure(
      state,
      'invalid-target',
      `No living unit with id ${targetName}.`,
    );
  }

  const targetFrom: Coord = { x: targetEnemy.x, y: targetEnemy.y };
  const distance = manhattan(wizardFrom, targetFrom);
  if (distance > 3) {
    return failure(
      state,
      'out-of-range',
      `${targetName} is out of range (${distance}).`,
    );
  }

  const events: GameEvent[] = [
    {
      type: 'cast',
      wizard: wizardName,
      spell: 'Swap',
      target: targetName,
    },
    {
      type: 'swap',
      wizard: wizardName,
      target: targetName,
      wizardFrom,
      wizardTo: targetFrom,
      targetFrom,
      targetTo: wizardFrom,
    },
  ];
  const next: GameState = {
    ...state,
    wizards: {
      ...state.wizards,
      [wizardName]: {
        ...wizard,
        x: targetFrom.x,
        y: targetFrom.y,
        cast: true,
      },
    },
    enemies: state.enemies.map((enemy) =>
      enemy.id === targetName
        ? { ...enemy, x: wizardFrom.x, y: wizardFrom.y }
        : enemy,
    ),
  };
  return { ok: true, state: next, events };
}

export function castWard(
  state: GameState,
  wizardName: string,
  tile: Coord,
): ActionResult {
  const wizard = validateCast(state, wizardName, 'Ward');
  if (isFailure(wizard)) {
    return wizard;
  }

  if (!inBounds(tile)) {
    return failure(state, 'invalid-ward-tile', 'Ward tile is out of bounds.');
  }
  const origin: Coord = { x: wizard.x, y: wizard.y };
  const distance = manhattan(origin, tile);
  if (distance > 3) {
    return failure(
      state,
      'out-of-range',
      `Ward tile is out of range (${distance}).`,
    );
  }
  if (containsCoord(state.walls, tile)) {
    return failure(state, 'invalid-ward-tile', 'Cannot place Ward on a wall.');
  }
  if (containsCoord(state.rifts, tile)) {
    return failure(state, 'invalid-ward-tile', 'Cannot place Ward on a Rift.');
  }
  if (sameCoord(tile, state.core)) {
    return failure(state, 'invalid-ward-tile', 'Cannot place Ward on the Core.');
  }
  if (unitAt(state, tile) !== null) {
    return failure(state, 'invalid-ward-tile', 'Cannot place Ward on a unit.');
  }
  if (state.ward !== null && sameCoord(state.ward, tile)) {
    return failure(
      state,
      'invalid-ward-tile',
      'A Ward already occupies that tile.',
    );
  }

  const events: GameEvent[] = [
    { type: 'cast', wizard: wizardName, spell: 'Ward', tile },
  ];
  if (state.ward !== null) {
    events.push({
      type: 'wardRemoved',
      tile: state.ward,
      reason: 'replaced',
    });
  }
  events.push({ type: 'wardPlaced', wizard: wizardName, tile });

  const next: GameState = {
    ...withWizardCast(state, wizard),
    ward: { x: tile.x, y: tile.y },
  };
  return { ok: true, state: next, events };
}

export function applyCast(
  state: GameState,
  action: BoltAction | GaleAction | SwapAction | WardAction,
): ActionResult {
  switch (action.type) {
    case 'bolt':
      return castBolt(state, action.wizard, action.target);
    case 'gale':
      return castGale(
        state,
        action.wizard,
        action.target,
        action.direction,
      );
    case 'swap':
      return castSwap(state, action.wizard, action.target);
    case 'ward':
      return castWard(state, action.wizard, action.tile);
  }
}
