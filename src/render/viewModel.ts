import { applyAction } from '../rules/engine';
import {
  DIRECTIONS,
  allCoords,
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
import {
  SPELL_REFERENCE,
  formatShareString,
  starGlyphs,
} from '../content/reference';

/**
 * Pure, DOM-free selectors for the browser gameplay layer.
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
  | {
      readonly kind: 'gale-direction';
      readonly wizard: string;
      readonly targetId: string;
    }
  | { readonly kind: 'swap'; readonly wizard: string }
  | { readonly kind: 'ward'; readonly wizard: string };

export interface ViewSelection {
  readonly selectedWizard: string | null;
  readonly targeting: TargetingMode | null;
  readonly galePreviewDirection?: Direction | null;
  readonly labels?: boolean;
  readonly revealLabels?: boolean;
  readonly revealedEnemyIds?: readonly string[];
  readonly undoAvailable?: boolean;
  readonly rewindAvailable?: boolean;
  readonly rewindCharges?: number;
  readonly rewindsUsed?: number;
  readonly undoDepth?: number;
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
  readonly idLabel: string | null;
  readonly showLabel: boolean;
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
  readonly legalTiles: readonly Coord[];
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

export type GaleObstacle = 'edge' | 'wall' | 'core' | 'ward' | 'rift' | 'unit';

export interface GaleTrajectoryMarker {
  readonly coord: Coord;
  readonly kind: 'path' | 'stop' | 'collision' | 'rift';
  readonly label: string | null;
}

export interface GaleTrajectoryView {
  readonly wizard: string;
  readonly targetId: string;
  readonly direction: Direction;
  readonly legal: boolean;
  readonly path: readonly Coord[];
  readonly steps: readonly Coord[];
  readonly stoppingPoint: Coord | null;
  readonly collisionCoord: Coord | null;
  readonly collision: GaleObstacle | null;
  readonly collisionLabel: string | null;
  readonly damage: number;
  readonly rift: boolean;
  readonly destroyed: boolean;
  readonly markers: readonly GaleTrajectoryMarker[];
}

export interface TargetingView {
  readonly kind: TargetingMode['kind'] | null;
  readonly wizard: string | null;
  readonly targetId: string | null;
  readonly targetCoord: Coord | null;
  readonly legalTargets: readonly string[];
  readonly legalTargetCoords: readonly Coord[];
  readonly legalTiles: readonly Coord[];
  readonly directions: readonly Direction[];
  readonly disabledDirections: readonly Direction[];
  readonly trajectory: GaleTrajectoryView | null;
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

export interface UndoView {
  readonly available: boolean;
  readonly disabled: boolean;
  readonly depth: number;
  readonly label: string;
  readonly accessibleLabel: string;
  readonly reason: string;
}

export interface RewindView {
  readonly available: boolean;
  readonly disabled: boolean;
  readonly charges: number;
  readonly rewindsUsed: number;
  readonly label: string;
  readonly accessibleLabel: string;
  readonly reason: string;
}

export interface VictoryView {
  readonly active: boolean;
  readonly won: boolean;
  readonly lost: boolean;
  readonly title: string;
  readonly levelId: string;
  readonly levelName: string;
  readonly stars: number;
  readonly maxStars: number;
  readonly starsLabel: string;
  readonly starsText: string;
  readonly starsAccessibleLabel: string;
  readonly turn: number;
  readonly par: number;
  readonly turnSummary: string;
  readonly coreHp: number;
  readonly coreMax: number;
  readonly coreSummary: string;
  readonly rewinds: number;
  readonly shareString: string;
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
  readonly galeTrajectory: GaleTrajectoryView | null;
  readonly labels: boolean;
  readonly intentList: readonly IntentView[];
  readonly endTurn: EndTurnView;
  readonly undo: UndoView;
  readonly rewind: RewindView;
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

export function legalSwapTargets(
  state: GameState,
  wizardName: string | null,
): readonly string[] {
  if (!wizardName || state.won || state.lost) {
    return [];
  }
  const wizard = state.wizards[wizardName];
  if (!wizard || !state.squad.includes(wizardName)) {
    return [];
  }
  const targets: string[] = [];
  for (const ally of state.squad) {
    if (ally === wizardName) {
      continue;
    }
    if (
      applyAction(state, {
        type: 'swap',
        wizard: wizardName,
        target: ally,
      }).ok
    ) {
      targets.push(ally);
    }
  }
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) {
      continue;
    }
    if (
      applyAction(state, {
        type: 'swap',
        wizard: wizardName,
        target: enemy.id,
      }).ok
    ) {
      targets.push(enemy.id);
    }
  }
  return targets;
}

export function legalWardTiles(
  state: GameState,
  wizardName: string | null,
): readonly Coord[] {
  if (!wizardName || state.won || state.lost) {
    return [];
  }
  const wizard = state.wizards[wizardName];
  if (!wizard || !state.squad.includes(wizardName)) {
    return [];
  }
  const tiles: Coord[] = [];
  for (const coord of allCoords()) {
    if (
      applyAction(state, {
        type: 'ward',
        wizard: wizardName,
        tile: coord,
      }).ok
    ) {
      tiles.push(coord);
    }
  }
  return tiles;
}

export function legalSpellTargets(
  state: GameState,
  wizardName: string | null,
  spell: Spell,
): readonly string[] {
  if (!wizardName || state.won || state.lost) {
    return [];
  }
  const wizard = state.wizards[wizardName];
  if (!wizard || !state.squad.includes(wizardName)) {
    return [];
  }
  if (spell === 'Swap') {
    return legalSwapTargets(state, wizardName);
  }
  if (spell === 'Ward') {
    return legalWardTiles(state, wizardName).map(formatCoord);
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

function obstacleLabel(obstacle: GaleObstacle): string {
  switch (obstacle) {
    case 'edge':
      return 'Edge −1';
    case 'wall':
      return 'Wall −1';
    case 'core':
      return 'Core −1';
    case 'ward':
      return 'Ward −1';
    case 'rift':
      return 'Rift';
    case 'unit':
      return 'Collision −1';
  }
}

/**
 * Pure trial ghost trajectory for a Gale direction, derived from the same
 * read-only `applyAction` used by commit. Returns `legal: false` when the cast
 * would be rejected.
 */
export function buildGaleTrajectory(
  state: GameState,
  wizardName: string | null,
  targetId: string | null,
  direction: Direction | null,
): GaleTrajectoryView | null {
  if (!wizardName || !targetId || !direction) {
    return null;
  }
  const empty: GaleTrajectoryView = {
    wizard: wizardName,
    targetId,
    direction,
    legal: false,
    path: [],
    steps: [],
    stoppingPoint: null,
    collisionCoord: null,
    collision: null,
    collisionLabel: null,
    damage: 0,
    rift: false,
    destroyed: false,
    markers: [],
  };
  const target = state.enemies.find(
    (enemy) => enemy.id === targetId && enemy.hp > 0,
  );
  if (!target) {
    return empty;
  }
  const result = applyAction(state, {
    type: 'gale',
    wizard: wizardName,
    target: targetId,
    direction,
  });
  if (!result.ok) {
    return empty;
  }

  const path: Coord[] = [];
  let collision: GaleObstacle | null = null;
  let collisionCoord: Coord | null = null;
  let damage = 0;
  let destroyed = false;
  let rift = false;

  for (const event of result.events) {
    if (event.type === 'pushStep' && event.enemyId === targetId) {
      path.push({ x: event.to.x, y: event.to.y });
    } else if (event.type === 'pushBlocked' && event.enemyId === targetId) {
      collision = event.obstacle;
      collisionCoord = { x: event.tile.x, y: event.tile.y };
    } else if (event.type === 'enemyDamaged' && event.enemyId === targetId) {
      damage += event.amount;
    } else if (event.type === 'enemyDied' && event.enemyId === targetId) {
      destroyed = true;
      if (event.reason === 'rift') {
        rift = true;
        collision = collision ?? 'rift';
        collisionCoord = collisionCoord ?? { x: event.tile.x, y: event.tile.y };
      }
    }
  }

  const lastPath = path.at(-1);
  const stoppingPoint: Coord = lastPath
    ? { x: lastPath.x, y: lastPath.y }
    : { x: target.x, y: target.y };
  if (collision === 'edge' && collisionCoord) {
    // Keep the collision marker on the last in-bounds tile for the renderer.
    collisionCoord = { x: stoppingPoint.x, y: stoppingPoint.y };
  }

  const markers: GaleTrajectoryMarker[] = [];
  for (const coord of path) {
    markers.push({ coord, kind: 'path', label: null });
  }
  if (collision === 'rift' && collisionCoord) {
    markers.push({
      coord: collisionCoord,
      kind: 'rift',
      label: obstacleLabel('rift'),
    });
  } else if (collision && collisionCoord) {
    markers.push({
      coord: collisionCoord,
      kind: 'collision',
      label: obstacleLabel(collision),
    });
  }
  if (stoppingPoint) {
    markers.push({
      coord: stoppingPoint,
      kind: 'stop',
      label: damage > 0 ? `−${damage}` : null,
    });
  }

  return {
    wizard: wizardName,
    targetId,
    direction,
    legal: true,
    path,
    steps: path,
    stoppingPoint,
    collisionCoord,
    collision,
    collisionLabel: collision ? obstacleLabel(collision) : null,
    damage,
    rift,
    destroyed,
    markers,
  };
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

function targetingMatchesSpell(
  targeting: TargetingMode | null,
  wizardName: string,
  spell: Spell,
): boolean {
  if (!targeting || targeting.wizard !== wizardName) {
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
  const spells = spellsForWizard(wizardName);
  return spells.map((spell) => {
    const meta = SPELL_REFERENCE[spell];
    const legalTargets = legalSpellTargets(state, wizardName, spell);
    const legalTiles =
      spell === 'Ward' ? legalWardTiles(state, wizardName) : [];
    let reason = '';
    if (state.won || state.lost) {
      reason = 'The level has ended.';
    } else if (wizard.cast) {
      reason = 'Already cast this turn.';
    } else if (legalTargets.length === 0) {
      reason = 'No legal target.';
    }
    const available = reason === '';
    const active = targetingMatchesSpell(targeting, wizardName, spell);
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
      legalTiles,
      active,
    };
  });
}

function buildEntities(
  state: GameState,
  selectedWizard: string | null,
  labels: boolean,
  revealLabels: boolean,
  revealedEnemyIds: readonly string[],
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
      idLabel: null,
      showLabel: false,
    });
  }
  for (const enemy of state.enemies) {
    const revealed =
      revealLabels || revealedEnemyIds.includes(enemy.id);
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
      idLabel: enemy.id,
      showLabel: labels || revealed,
    });
  }
  return entities;
}

function coordForUnit(state: GameState, id: string): Coord | null {
  const wizard = state.wizards[id];
  if (wizard) {
    return { x: wizard.x, y: wizard.y };
  }
  const enemy = state.enemies.find(
    (item) => item.id === id && item.hp > 0,
  );
  return enemy ? { x: enemy.x, y: enemy.y } : null;
}

function buildTargeting(
  state: GameState,
  targeting: TargetingMode | null,
  spells: readonly SpellCardView[],
  galePreviewDirection: Direction | null,
): TargetingView {
  const empty: TargetingView = {
    kind: null,
    wizard: null,
    targetId: null,
    targetCoord: null,
    legalTargets: [],
    legalTargetCoords: [],
    legalTiles: [],
    directions: [],
    disabledDirections: [],
    trajectory: null,
  };
  if (!targeting) {
    return empty;
  }
  const coordsForIds = (ids: readonly string[]): Coord[] => {
    const coords: Coord[] = [];
    for (const id of ids) {
      const coord = coordForUnit(state, id);
      if (coord) {
        coords.push(coord);
      }
    }
    return coords;
  };

  if (targeting.kind === 'bolt' || targeting.kind === 'gale-target') {
    const spell = targeting.kind === 'bolt' ? 'Bolt' : 'Gale';
    const card = spells.find((item) => item.spell === spell);
    const legalTargets = card?.legalTargets ?? [];
    return {
      ...empty,
      kind: targeting.kind,
      wizard: targeting.wizard,
      legalTargets,
      legalTargetCoords: coordsForIds(legalTargets),
    };
  }

  if (targeting.kind === 'swap') {
    const card = spells.find((item) => item.spell === 'Swap');
    const legalTargets = card?.legalTargets ?? [];
    return {
      ...empty,
      kind: 'swap',
      wizard: targeting.wizard,
      legalTargets,
      legalTargetCoords: coordsForIds(legalTargets),
    };
  }

  if (targeting.kind === 'ward') {
    const card = spells.find((item) => item.spell === 'Ward');
    const legalTargets = card?.legalTargets ?? [];
    const legalTiles = card?.legalTiles ?? [];
    return {
      ...empty,
      kind: 'ward',
      wizard: targeting.wizard,
      legalTargets,
      legalTargetCoords: legalTiles.map((tile) => ({
        x: tile.x,
        y: tile.y,
      })),
      legalTiles,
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
  const trajectory = galePreviewDirection
    ? buildGaleTrajectory(
        state,
        targeting.wizard,
        targeting.targetId,
        galePreviewDirection,
      )
    : null;
  return {
    ...empty,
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
    trajectory,
  };
}

function buildUndo(
  state: GameState,
  available: boolean,
  depth: number,
): UndoView {
  const terminal = state.won || state.lost;
  const canUndo = !terminal && available;
  let reason = '';
  if (terminal) {
    reason = 'The level has ended.';
  } else if (!canUndo) {
    reason = 'No actions to undo this turn.';
  }
  return {
    available: canUndo,
    disabled: !canUndo,
    depth,
    label: 'Undo',
    accessibleLabel: canUndo
      ? 'Undo last action'
      : `Undo, unavailable: ${reason}`,
    reason,
  };
}

function buildRewind(
  state: GameState,
  available: boolean,
  charges: number,
  rewindsUsed: number,
): RewindView {
  const safeCharges = Math.max(0, Math.trunc(charges));
  const canRewind =
    !state.won && available && safeCharges > 0;
  let reason = '';
  if (state.won) {
    reason = 'The level has ended.';
  } else if (safeCharges === 0) {
    reason = 'No Rewind charges remaining.';
  } else if (!canRewind) {
    reason = 'No completed turn to rewind to.';
  }
  return {
    available: canRewind,
    disabled: !canRewind,
    charges: safeCharges,
    rewindsUsed,
    label: `Rewind ${safeCharges}`,
    accessibleLabel: canRewind
      ? `Rewind ${safeCharges}, restore the previous turn`
      : `Rewind ${safeCharges}, unavailable: ${reason}`,
    reason,
  };
}

function buildVictory(
  state: GameState,
  level: LevelMeta,
  stars: StarEvaluation,
  rewindsUsed: number,
): VictoryView {
  const active = state.won || state.lost;
  const filled = state.won ? stars.stars : 0;
  const turnSummary = `Turn ${state.turn} / Par ${level.par}`;
  const coreSummary = `Core ${state.coreHp}/${state.coreMax}`;
  return {
    active,
    won: state.won,
    lost: state.lost,
    title: state.won ? 'Victory' : state.lost ? 'Defeat' : '',
    levelId: level.id,
    levelName: level.name,
    stars: filled,
    maxStars: 3,
    starsLabel: `${starGlyphs(filled)}${'☆'.repeat(3 - filled)}`,
    starsText: `${filled} of 3`,
    starsAccessibleLabel: `${filled} of 3 stars`,
    turn: state.turn,
    par: level.par,
    turnSummary,
    coreHp: state.coreHp,
    coreMax: state.coreMax,
    coreSummary,
    rewinds: rewindsUsed,
    shareString: formatShareString({
      levelId: level.id,
      stars: filled,
      turns: state.turn,
      coreHp: state.coreHp,
      coreMax: state.coreMax,
      rewinds: rewindsUsed,
    }),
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
  if (targeting?.kind === 'swap') {
    return 'Select a unit for Swap';
  }
  if (targeting?.kind === 'ward') {
    return 'Select an empty Floor tile for Ward';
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
  const labels = view.labels === true;
  const revealLabels = view.revealLabels === true;
  const revealedEnemyIds = view.revealedEnemyIds ?? [];
  const galePreviewDirection = view.galePreviewDirection ?? null;
  const targeting = buildTargeting(
    state,
    view.targeting,
    spells,
    galePreviewDirection,
  );
  const rewindCharges = view.rewindCharges ?? 2;
  const rewindsUsed = view.rewindsUsed ?? 0;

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
    entities: buildEntities(
      state,
      selectedWizard,
      labels,
      revealLabels,
      revealedEnemyIds,
    ),
    legalMoves: legalMoveTiles(state, selectedWizard),
    targeting,
    galeTrajectory: targeting.trajectory,
    labels,
    intentList: buildIntents(previewResult),
    endTurn: endTurnView(previewResult),
    undo: buildUndo(
      state,
      view.undoAvailable === true,
      view.undoDepth ?? 0,
    ),
    rewind: buildRewind(
      state,
      view.rewindAvailable === true,
      rewindCharges,
      rewindsUsed,
    ),
    walls: state.walls,
    rifts: state.rifts,
    ward: state.ward,
    terminal: {
      locked: state.won || state.lost,
      won: state.won,
      lost: state.lost,
    },
    victory: buildVictory(state, level, stars, rewindsUsed),
    statusLabel: statusLabelFor(state, selectedWizard, view.targeting),
  };
}
