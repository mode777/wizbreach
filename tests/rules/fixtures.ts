import { parseCoord } from '../../src/rules/geometry';
import type {
  Coord,
  EnemyKind,
  EnemyState,
  GameState,
  WizardState,
} from '../../src/rules/types';

export const BASE_HP: Readonly<Record<EnemyKind, number>> = {
  Mite: 1,
  Spitter: 2,
  Brute: 4,
};

export interface WizardSpec {
  readonly name: string;
  readonly tile: string;
  readonly moved?: boolean;
  readonly cast?: boolean;
}

export interface EnemySpec {
  readonly id: string;
  readonly kind: EnemyKind;
  readonly tile: string;
  readonly hp?: number;
  readonly maxHp?: number;
}

export interface StateSpec {
  readonly wizards?: readonly WizardSpec[];
  readonly squad?: readonly string[];
  readonly enemies?: readonly EnemySpec[];
  readonly walls?: readonly string[];
  readonly rifts?: readonly string[];
  readonly core?: string;
  readonly coreHp?: number;
  readonly coreMax?: number;
  readonly ward?: string | null;
  readonly turn?: number;
  readonly won?: boolean;
  readonly lost?: boolean;
}

export function tile(name: string): Coord {
  return parseCoord(name);
}

export function makeWizard(spec: WizardSpec): WizardState {
  const pos = tile(spec.tile);
  return {
    name: spec.name,
    x: pos.x,
    y: pos.y,
    moved: spec.moved ?? false,
    cast: spec.cast ?? false,
  };
}

export function makeEnemy(spec: EnemySpec): EnemyState {
  const pos = tile(spec.tile);
  const hp = spec.hp ?? BASE_HP[spec.kind];
  return {
    id: spec.id,
    kind: spec.kind,
    x: pos.x,
    y: pos.y,
    hp,
    maxHp: spec.maxHp ?? hp,
  };
}

export function makeState(spec: StateSpec = {}): GameState {
  const wizards: Record<string, WizardState> = {};
  for (const w of spec.wizards ?? []) {
    wizards[w.name] = makeWizard(w);
  }
  const squad = spec.squad ?? Object.keys(wizards);
  const coreHp = spec.coreHp ?? 3;
  return {
    wizards,
    enemies: (spec.enemies ?? []).map(makeEnemy),
    walls: (spec.walls ?? []).map(tile),
    rifts: (spec.rifts ?? []).map(tile),
    core: tile(spec.core ?? 'E1'),
    coreHp,
    coreMax: spec.coreMax ?? coreHp,
    ward: spec.ward ? tile(spec.ward) : null,
    turn: spec.turn ?? 1,
    squad: [...squad],
    won: spec.won ?? false,
    lost: spec.lost ?? false,
  };
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}
