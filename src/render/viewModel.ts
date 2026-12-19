import { applyAction } from '../rules/engine';
import {
  DIRECTIONS,
  formatCoord,
  parseCoord,
  reachableTiles,
} from '../rules/geometry';
import { preview, type PreviewResult } from '../rules/preview';
import { evaluateStars } from '../rules/stars';
import { spellsForWizard } from '../rules/spells';
import type {
  Coord,
  Direction,
  EnemyIntent,
  EnemyKind,
  GameState,
  Spell,
  StarEvaluation,
} from '../rules/types';

/**
 * Pure, DOM-free selectors for the minimal Stage 4 gameplay slice.
 *
 * Every legality/availability decision comes from the rules engine helpers or
 * read-only `applyAction` trials, and every prediction comes from `preview`.
 */

export interface LevelMeta {
  readonly id: string;
  readonly name: string;
  readonly par: number;
}

export type TargetingMode =
  | { readonly kind: 'bolt'; readonly wizard: string }
  | { readonly kind: 'gale-target'; readonly wizard: string }
  | { readonly kind: 'gale-direction'; readonly wizard: string; readonly targetId: string };

export interface ViewSelection {
  readonly selectedWizard: string | null;
  readonly targeting: TargetingMode | null;
}

export interface BoardEntityView {
  readonly id: string;
  readonly kind: 'wizard' | 'enemy';
  readonly name: string;
  readonly enemyKind: EnemyKind | null;
  readonly coord: Coord;
  readonly hp: number | null;
  readonly maxHp: number | null;
  readonly hpPips: number;
  readonly maxHpPips: number;
  readonly selected: boolean;
  readonly moved: boolean | null;
  readonly cast: boolean | null;
  readonly actionsRemaining: number;
}

export interface IntentView {
  readonly enemyId: string;
  readonly enemyKind: EnemyKind;
  readonly kind: EnemyIntent['kind'];
  readonly label: string;
  readonly badge: string;
  readonly damage: number | null;
  readonly to: Coord | null;
  readonly from: Coord | null;
  readonly order: number;
}

export interface SpellCardView {
  readonly spell: Spell;
  readonly name: string;
  readonly range: string;
  readonly description: string;
  readonly tooltip: string;
  readonly available: boolean;
  readonly disabled: boolean;
  readonly reason: string;
  readonly legalTargets: readonly string[];
  readonly active: boolean;
}

export interface SquadChipView {
  readonly name: string;
  readonly selected: boolean;
  readonly moved: boolean;
  readonly cast: boolean;
  readonly movePip: boolean;
  readonly castPip: boolean;
  readonly actionsRemaining: number;
  readonly disabled: boolean;
  readonly label: string;
}

export interface TargetingView {
  readonly kind: TargetingMode['kind'] | null;
  readonly wizard: string | null;
  readonly targetId: string | null;
  readonly targetCoord: Coord | null;
  readonly legalTargets: readonly string[];
  readonly legalTargetCoords: readonly Coord[];
  readonly directions: readonly Direction[];
  readonly disabledDirections: readonly Direction[];
}

export interface EndTurnView {
  readonly totalCoreDamage: number;
  readonly coreHpAfter: number;
  readonly lethal: boolean;
  readonly safe: boolean;
  readonly label: string;
  readonly accessibleLabel: string;
}

export interface LiveStarsView {
  readonly slots: readonly boolean[];
  readonly count: number;
  readonly label: string;
  readonly accessibleLabel: string;
}

export interface VictoryView {
  readonly active: boolean;
  readonly won: boolean;
  readonly lost: boolean;
  readonly title: string;
  readonly stars: number;
  readonly maxStars: number;
  readonly starsLabel: string;
  readonly starsAccessibleLabel: string;
  readonly turn: number;
  readonly par: number;
  readonly turnSummary: string;
  readonly coreHp: number;
  readonly coreMax: number;
  readonly coreSummary: string;
}

export interface CoreHealthView {
  readonly hp: number;
  readonly max: number;
  readonly pips: readonly boolean[];
  readonly label: string;
  readonly accessibleLabel: string;
}

export interface GameViewModel {
  readonly levelId: string;
  readonly levelName: string;
  readonly titleLabel: string;
  readonly par: number;
  readonly turn: number;
  readonly turnLabel: string;
  readonly core: CoreHealthView;
  readonly coreCoord: Coord;
  readonly liveStars: LiveStarsView;
  readonly stars: StarEvaluation;
  readonly selectedWizard: string | null;
  readonly squad: readonly SquadChipView[];
  readonly spells: readonly SpellCardView[];
  readonly entities: readonly BoardEntityView[];
  readonly legalMoves: readonly Coord[];
  readonly targeting: TargetingView;
  readonly intentList: readonly IntentView[];
  readonly endTurn: EndTurnView;
  readonly walls: readonly Coord[];
  readonly rifts: readonly Coord[];
  readonly ward: Coord | null;
  readonly terminal: {
    readonly locked: boolean;
    readonly won: boolean;
    readonly lost: boolean;
  };
  readonly victory: VictoryView;
  readonly statusLabel: string;
}

const SPELL_META: Readonly<
  Record<
    'Bolt' | 'Gale',
    { readonly range: string; readonly description: string; readonly tooltip: string }
  >
> = {
  Bolt: {
    range: '≤3',
    description: '1 dmg, no push',
    tooltip: 'Bolt: 1 damage to any enemy within range 3. No push.',
  },
  Gale: {
    range: '≤3',
    description: 'Push P=2 (Brute P=1)',
    tooltip:
      'Gale: push an enemy within range 3 one tile N/E/S/W. Push budget 2 (Brute 1); collisions deal 1 damage.',
  },
};

const SUPPORTED_SPELLS: readonly ('Bolt' | 'Gale')[] = ['Bolt', 'Gale'];

export function legalMoveTiles(
  state: GameState,
  wizardName: string | null,
): readonly Coord[] {
  if (!wizardName || state.won || state.lost) {
    return [];
  }
  const wizard = state.wizards[wizardName];
  if (!wizard || !state.squad.includes(wizardName) || wizard.moved) {
    return [];
  }
  const reachable = reachableTiles(state, wizardName);
  const coords: Coord[] = [];
  for (const [key, distance] of reachable.entries()) {
    if (distance > 0) {
      coords.push(parseCoord(key));
    }
  }
  coords.sort((a, b) => a.y - b.y || a.x - b.x);
  return coords;
}

export function legalSpellTargets(
  state: GameState,
  wizardName: string | null,
  spell: 'Bolt' | 'Gale',
): readonly string[] {
  if (!wizardName || state.won || state.lost) {
    return [];
  }
  const wizard = state.wizards[wizardName];
  if (!wizard || !state.squad.includes(wizardName)) {
    return [];
  }
  const targets: string[] = [];
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) {
      continue;
    }
    const legal =
      spell === 'Bolt'
        ? applyAction(state, {
            type: 'bolt',
            wizard: wizardName,
            target: enemy.id,
          }).ok
        : DIRECTIONS.some((direction) =>
            applyAction(state, {
              type: 'gale',
              wizard: wizardName,
              target: enemy.id,
              direction,
            }).ok,
          );
    if (legal) {
      targets.push(enemy.id);
    }
  }
  return targets;
}

export function legalGaleDirections(
  state: GameState,
  wizardName: string | null,
  targetId: string | null,
): readonly Direction[] {
  if (!wizardName || !targetId || state.won || state.lost) {
    return [];
  }
  return DIRECTIONS.filter(
    (direction) =>
      applyAction(state, {
        type: 'gale',
        wizard: wizardName,
        target: targetId,
        direction,
      }).ok,
  );
}

function intentLabel(intent: EnemyIntent): string {
  switch (intent.kind) {
    case 'MOVE':
      return `MOVE → ${formatCoord(intent.to)}`;
    case 'SMASH':
      return `SMASH Core −${intent.damage}`;
    case 'SPIT':
      return `SPIT Core −${intent.damage}`;
    case 'BLOCKED':
      return 'BLOCKED';
    case 'STUCK':
      return 'STUCK';
  }
}

function intentBadge(intent: EnemyIntent): string {
  switch (intent.kind) {
    case 'MOVE':
      return `→ ${formatCoord(intent.to)}`;
    case 'SMASH':
      return `−${intent.damage}`;
    case 'SPIT':
      return `−${intent.damage}`;
    case 'BLOCKED':
      return 'BLOCK';
    case 'STUCK':
      return 'STUCK';
  }
}

export function buildIntents(
  previewResult: PreviewResult,
): readonly IntentView[] {
  return previewResult.intents.map((intent, index) => {
    const damage =
      intent.kind === 'SMASH' || intent.kind === 'SPIT'
        ? intent.damage
        : null;
    const to = intent.kind === 'MOVE' ? intent.to : null;
    const from = intent.kind === 'MOVE' ? intent.from : null;
    return {
      enemyId: intent.enemyId,
      enemyKind: intent.enemyKind,
      kind: intent.kind,
      label: intentLabel(intent),
      badge: intentBadge(intent),
      damage,
      to,
      from,
      order: index + 1,
    };
  });
}

export function endTurnView(previewResult: PreviewResult): EndTurnView {
  const totalCoreDamage = previewResult.totalCoreDamage;
  const lethal = previewResult.lethal;
  const safe = !lethal && totalCoreDamage === 0;
  let label: string;
  let accessibleLabel: string;
  if (lethal) {
    label = `End Turn · Core −${totalCoreDamage} (Lethal)`;
    accessibleLabel = `End Turn, Core minus ${totalCoreDamage}, lethal`;
  } else if (safe) {
    label = 'End Turn · Core −0 (Safe)';
    accessibleLabel = 'End Turn, Core minus 0, safe';
  } else {
    label = `End Turn · Core −${totalCoreDamage}`;
    accessibleLabel = `End Turn, Core minus ${totalCoreDamage}`;
  }
  return {
    totalCoreDamage,
    coreHpAfter: previewResult.coreHpAfter,
    lethal,
    safe,
    label,
    accessibleLabel,
  };
}

function buildLiveStars(state: GameState, par: number): LiveStarsView {
  const coreAlive = state.coreHp > 0 && !state.lost;
  const slots = [
    coreAlive,
    coreAlive && state.turn <= par,
    coreAlive && state.coreHp === state.coreMax,
  ];
  const count = slots.filter(Boolean).length;
  return {
    slots,
    count,
    label: `${'★'.repeat(count)}${'☆'.repeat(slots.length - count)}`,
    accessibleLabel: `Live stars: ${count} of ${slots.length} active`,
  };
}

function buildSquad(
  state: GameState,
  selectedWizard: string | null,
): readonly SquadChipView[] {
  const chips: SquadChipView[] = [];
  for (const name of state.squad) {
    const wizard = state.wizards[name];
    if (!wizard) {
      continue;
    }
    const actionsRemaining =
      (wizard.moved ? 0 : 1) + (wizard.cast ? 0 : 1);
    const selected = name === selectedWizard;
    const disabled =
      state.won || state.lost || actionsRemaining === 0;
    chips.push({
      name,
      selected,
      moved: wizard.moved,
      cast: wizard.cast,
      movePip: !wizard.moved,
      castPip: !wizard.cast,
      actionsRemaining,
      disabled,
      label: `${name}, ${selected ? 'selected, ' : ''}Move ${
        wizard.moved ? 'used' : 'available'
      }, Cast ${wizard.cast ? 'used' : 'available'}`,
    });
  }
  return chips;
}

function buildSpells(
  state: GameState,
  wizardName: string | null,
  targeting: TargetingMode | null,
): readonly SpellCardView[] {
  if (!wizardName) {
    return [];
  }
  const wizard = state.wizards[wizardName];
  if (!wizard || !state.squad.includes(wizardName)) {
    return [];
  }
  const spells = spellsForWizard(wizardName).filter(
    (spell): spell is 'Bolt' | 'Gale' =>
      SUPPORTED_SPELLS.includes(spell as 'Bolt' | 'Gale'),
  );
  return spells.map((spell) => {
    const meta = SPELL_META[spell];
    const legalTargets = legalSpellTargets(state, wizardName, spell);
    let reason = '';
    if (state.won || state.lost) {
      reason = 'The level has ended.';
    } else if (wizard.cast) {
      reason = 'Already cast this turn.';
    } else if (legalTargets.length === 0) {
      reason = 'No legal target.';
    }
    const available = reason === '';
    const active =
      targeting !== null &&
      targeting.wizard === wizardName &&
      ((spell === 'Bolt' && targeting.kind === 'bolt') ||
        (spell === 'Gale' &&
          (targeting.kind === 'gale-target' ||
            targeting.kind === 'gale-direction')));
    return {
      spell,
      name: spell,
      range: meta.range,
      description: meta.description,
      tooltip: meta.tooltip,
      available,
      disabled: !available,
      reason,
      legalTargets,
      active,
    };
  });
}

function buildEntities(
  state: GameState,
  selectedWizard: string | null,
): readonly BoardEntityView[] {
  const entities: BoardEntityView[] = [];
  for (const name of state.squad) {
    const wizard = state.wizards[name];
    if (!wizard) {
      continue;
    }
    entities.push({
      id: name,
      kind: 'wizard',
      name,
      enemyKind: null,
      coord: { x: wizard.x, y: wizard.y },
      hp: null,
      maxHp: null,
      hpPips: 0,
      maxHpPips: 0,
      selected: name === selectedWizard,
      moved: wizard.moved,
      cast: wizard.cast,
      actionsRemaining:
        (wizard.moved ? 0 : 1) + (wizard.cast ? 0 : 1),
    });
  }
  for (const enemy of state.enemies) {
    entities.push({
      id: enemy.id,
      kind: 'enemy',
      name: enemy.id,
      enemyKind: enemy.kind,
      coord: { x: enemy.x, y: enemy.y },
      hp: enemy.hp,
      maxHp: enemy.maxHp,
      hpPips: enemy.hp,
      maxHpPips: enemy.maxHp,
      selected: false,
      moved: null,
      cast: null,
      actionsRemaining: 0,
    });
  }
  return entities;
}

function buildTargeting(
  state: GameState,
  targeting: TargetingMode | null,
  spells: readonly SpellCardView[],
): TargetingView {
  const empty: TargetingView = {
    kind: null,
    wizard: null,
    targetId: null,
    targetCoord: null,
    legalTargets: [],
    legalTargetCoords: [],
    directions: [],
    disabledDirections: [],
  };
  if (!targeting) {
    return empty;
  }
  const coordForTargets = (targetIds: readonly string[]): Coord[] => {
    const coords: Coord[] = [];
    for (const id of targetIds) {
      const enemy = state.enemies.find((item) => item.id === id);
      if (enemy) {
        coords.push({ x: enemy.x, y: enemy.y });
      }
    }
    return coords;
  };

  if (targeting.kind === 'bolt' || targeting.kind === 'gale-target') {
    const spell = targeting.kind === 'bolt' ? 'Bolt' : 'Gale';
    const card = spells.find((item) => item.spell === spell);
    const legalTargets = card?.legalTargets ?? [];
    return {
      kind: targeting.kind,
      wizard: targeting.wizard,
      targetId: null,
      targetCoord: null,
      legalTargets,
      legalTargetCoords: coordForTargets(legalTargets),
      directions: [],
      disabledDirections: [],
    };
  }

  const target = state.enemies.find(
    (enemy) => enemy.id === targeting.targetId && enemy.hp > 0,
  );
  const directions = legalGaleDirections(
    state,
    targeting.wizard,
    targeting.targetId,
  );
  return {
    kind: 'gale-direction',
    wizard: targeting.wizard,
    targetId: targeting.targetId,
    targetCoord: target ? { x: target.x, y: target.y } : null,
    legalTargets: target ? [target.id] : [],
    legalTargetCoords: target ? [{ x: target.x, y: target.y }] : [],
    directions,
    disabledDirections: DIRECTIONS.filter(
      (direction) => !directions.includes(direction),
    ),
  };
}

function buildVictory(
  state: GameState,
  par: number,
  stars: StarEvaluation,
): VictoryView {
  const active = state.won || state.lost;
  const filled = state.won ? stars.stars : 0;
  return {
    active,
    won: state.won,
    lost: state.lost,
    title: state.won ? 'Victory' : state.lost ? 'Defeat' : '',
    stars: filled,
    maxStars: 3,
    starsLabel: `${'★'.repeat(filled)}${'☆'.repeat(3 - filled)}`,
    starsAccessibleLabel: `${filled} of 3 stars`,
    turn: state.turn,
    par,
    turnSummary: `Turn ${state.turn} / Par ${par}`,
    coreHp: state.coreHp,
    coreMax: state.coreMax,
    coreSummary: `Core ${state.coreHp}/${state.coreMax}`,
  };
}

function statusLabelFor(
  state: GameState,
  selectedWizard: string | null,
  targeting: TargetingMode | null,
): string {
  if (state.won) {
    return 'Victory';
  }
  if (state.lost) {
    return 'Defeat';
  }
  if (targeting?.kind === 'bolt') {
    return 'Select an enemy for Bolt';
  }
  if (targeting?.kind === 'gale-target') {
    return 'Select an enemy for Gale';
  }
  if (targeting?.kind === 'gale-direction') {
    return 'Choose a Gale push direction';
  }
  if (selectedWizard) {
    return `${selectedWizard} selected`;
  }
  return 'Select a wizard';
}

export function buildViewModel(
  state: GameState,
  level: LevelMeta,
  view: ViewSelection,
): GameViewModel {
  const previewResult = preview(state);
  const selectedWizard =
    view.selectedWizard !== null &&
    state.wizards[view.selectedWizard] !== undefined &&
    state.squad.includes(view.selectedWizard)
      ? view.selectedWizard
      : null;
  const spells = buildSpells(state, selectedWizard, view.targeting);
  const stars = evaluateStars(state, level.par);
  const corePips = Array.from(
    { length: state.coreMax },
    (_, index) => index < state.coreHp,
  );

  return {
    levelId: level.id,
    levelName: level.name,
    titleLabel: `${level.id} · ${level.name}`,
    par: level.par,
    turn: state.turn,
    turnLabel: `Turn ${state.turn} / Par ${level.par}`,
    core: {
      hp: state.coreHp,
      max: state.coreMax,
      pips: corePips,
      label: `Core ${state.coreHp}/${state.coreMax}`,
      accessibleLabel: `Core health: ${state.coreHp} of ${state.coreMax}`,
    },
    coreCoord: state.core,
    liveStars: buildLiveStars(state, level.par),
    stars,
    selectedWizard,
    squad: buildSquad(state, selectedWizard),
    spells,
    entities: buildEntities(state, selectedWizard),
    legalMoves: legalMoveTiles(state, selectedWizard),
    targeting: buildTargeting(state, view.targeting, spells),
    intentList: buildIntents(previewResult),
    endTurn: endTurnView(previewResult),
    walls: state.walls,
    rifts: state.rifts,
    ward: state.ward,
    terminal: {
      locked: state.won || state.lost,
      won: state.won,
      lost: state.lost,
    },
    victory: buildVictory(state, level.par, stars),
    statusLabel: statusLabelFor(state, selectedWizard, view.targeting),
  };
}
