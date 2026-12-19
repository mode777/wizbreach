/**
 * Plain immutable data model for the WIZBREACH rules engine.
 *
 * All state and action values are JSON-like and are never mutated in place.
 * The functions in `src/rules/` return new state objects plus ordered events.
 */

export interface Coord {
  readonly x: number;
  readonly y: number;
}

export type Direction = 'N' | 'E' | 'S' | 'W';

export type WizardName = 'Gust' | 'Slipp' | 'Bram';

export type EnemyKind = 'Mite' | 'Spitter' | 'Brute';

export type Spell = 'Bolt' | 'Gale' | 'Swap' | 'Ward';

export interface WizardState {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly moved: boolean;
  readonly cast: boolean;
}

export interface EnemyState {
  readonly id: string;
  readonly kind: EnemyKind;
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly maxHp: number;
}

export interface GameState {
  readonly wizards: Readonly<Record<string, WizardState>>;
  readonly enemies: readonly EnemyState[];
  readonly walls: readonly Coord[];
  readonly rifts: readonly Coord[];
  readonly core: Coord;
  readonly coreHp: number;
  readonly coreMax: number;
  readonly ward: Coord | null;
  readonly turn: number;
  readonly squad: readonly string[];
  readonly won: boolean;
  readonly lost: boolean;
}

export type DamageReason =
  | 'bolt'
  | 'edge'
  | 'wall'
  | 'core'
  | 'ward'
  | 'unit'
  | 'collision'
  | 'rift';

export type PushObstacle = 'edge' | 'wall' | 'core' | 'ward' | 'rift' | 'unit';

export type WardRemovalReason = 'collision' | 'expiry' | 'replaced';

export interface WizardMovedEvent {
  readonly type: 'wizardMoved';
  readonly wizard: string;
  readonly from: Coord;
  readonly to: Coord;
}

export interface CastEvent {
  readonly type: 'cast';
  readonly wizard: string;
  readonly spell: Spell;
  readonly target?: string;
  readonly tile?: Coord;
  readonly direction?: Direction;
}

export interface PushStepEvent {
  readonly type: 'pushStep';
  readonly enemyId: string;
  readonly from: Coord;
  readonly to: Coord;
}

export interface PushBlockedEvent {
  readonly type: 'pushBlocked';
  readonly enemyId: string;
  readonly obstacle: PushObstacle;
  readonly tile: Coord;
}

export interface EnemyDamagedEvent {
  readonly type: 'enemyDamaged';
  readonly enemyId: string;
  readonly kind: EnemyKind;
  readonly amount: number;
  readonly hpBefore: number;
  readonly hpAfter: number;
  readonly reason: DamageReason;
}

export interface EnemyDiedEvent {
  readonly type: 'enemyDied';
  readonly enemyId: string;
  readonly kind: EnemyKind;
  readonly tile: Coord;
  readonly reason: DamageReason;
}

export interface WardPlacedEvent {
  readonly type: 'wardPlaced';
  readonly wizard: string;
  readonly tile: Coord;
}

export interface WardRemovedEvent {
  readonly type: 'wardRemoved';
  readonly tile: Coord;
  readonly reason: WardRemovalReason;
}

export interface SwapEvent {
  readonly type: 'swap';
  readonly wizard: string;
  readonly target: string;
  readonly wizardFrom: Coord;
  readonly wizardTo: Coord;
  readonly targetFrom: Coord;
  readonly targetTo: Coord;
}

export interface EnemyMovedEvent {
  readonly type: 'enemyMoved';
  readonly enemyId: string;
  readonly kind: EnemyKind;
  readonly from: Coord;
  readonly to: Coord;
}

export interface EnemyAttackEvent {
  readonly type: 'enemyAttack';
  readonly enemyId: string;
  readonly kind: 'Mite' | 'Brute';
  readonly damage: number;
}

export interface EnemySpitEvent {
  readonly type: 'enemySpit';
  readonly enemyId: string;
  readonly damage: number;
}

export interface EnemyBlockedEvent {
  readonly type: 'enemyBlocked';
  readonly enemyId: string;
}

export interface EnemyStuckEvent {
  readonly type: 'enemyStuck';
  readonly enemyId: string;
  readonly kind: 'Mite' | 'Brute';
}

export interface CoreDamagedEvent {
  readonly type: 'coreDamaged';
  readonly enemyId: string;
  readonly amount: number;
  readonly nominal: number;
  readonly hpBefore: number;
  readonly hpAfter: number;
}

export interface TurnStartedEvent {
  readonly type: 'turnStarted';
  readonly turn: number;
}

export interface VictoryEvent {
  readonly type: 'victory';
  readonly turn: number;
}

export interface DefeatEvent {
  readonly type: 'defeat';
  readonly turn: number;
}

export type GameEvent =
  | WizardMovedEvent
  | CastEvent
  | PushStepEvent
  | PushBlockedEvent
  | EnemyDamagedEvent
  | EnemyDiedEvent
  | WardPlacedEvent
  | WardRemovedEvent
  | SwapEvent
  | EnemyMovedEvent
  | EnemyAttackEvent
  | EnemySpitEvent
  | EnemyBlockedEvent
  | EnemyStuckEvent
  | CoreDamagedEvent
  | TurnStartedEvent
  | VictoryEvent
  | DefeatEvent;

export interface MoveAction {
  readonly type: 'move';
  readonly wizard: string;
  readonly to: Coord;
}

export interface BoltAction {
  readonly type: 'bolt';
  readonly wizard: string;
  readonly target: string;
}

export interface GaleAction {
  readonly type: 'gale';
  readonly wizard: string;
  readonly target: string;
  readonly direction: Direction;
}

export interface SwapAction {
  readonly type: 'swap';
  readonly wizard: string;
  readonly target: string;
}

export interface WardAction {
  readonly type: 'ward';
  readonly wizard: string;
  readonly tile: Coord;
}

export interface EndTurnAction {
  readonly type: 'endTurn';
}

export type Action =
  | MoveAction
  | BoltAction
  | GaleAction
  | SwapAction
  | WardAction
  | EndTurnAction;

export type ActionErrorCode =
  | 'game-over'
  | 'unknown-wizard'
  | 'not-in-squad'
  | 'already-moved'
  | 'already-cast'
  | 'wizard-cannot-cast'
  | 'invalid-direction'
  | 'invalid-target'
  | 'out-of-range'
  | 'unreachable'
  | 'zero-step'
  | 'invalid-ward-tile';

export interface ActionSuccess {
  readonly ok: true;
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

export interface ActionFailure {
  readonly ok: false;
  readonly state: GameState;
  readonly events: readonly GameEvent[];
  readonly code: ActionErrorCode;
  readonly error: string;
}

export type ActionResult = ActionSuccess | ActionFailure;

export type EnemyIntent =
  | {
      readonly kind: 'MOVE';
      readonly enemyId: string;
      readonly enemyKind: EnemyKind;
      readonly from: Coord;
      readonly to: Coord;
    }
  | {
      readonly kind: 'SMASH';
      readonly enemyId: string;
      readonly enemyKind: 'Mite' | 'Brute';
      readonly damage: number;
    }
  | {
      readonly kind: 'SPIT';
      readonly enemyId: string;
      readonly enemyKind: 'Spitter';
      readonly damage: number;
    }
  | {
      readonly kind: 'BLOCKED';
      readonly enemyId: string;
      readonly enemyKind: 'Spitter';
    }
  | {
      readonly kind: 'STUCK';
      readonly enemyId: string;
      readonly enemyKind: 'Mite' | 'Brute';
    };

export interface StarEvaluation {
  readonly won: boolean;
  readonly underPar: boolean;
  readonly flawless: boolean;
  readonly count: number;
  readonly stars: number;
}
