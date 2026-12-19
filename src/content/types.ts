import type { Action } from '../rules/types';

/** Canonical JSON level schema from `docs/gdd.md` §10.3. */
export interface LevelCoreData {
  readonly tile: string;
  readonly hp: number;
}

export interface LevelEnemyData {
  readonly id: string;
  readonly kind: string;
  readonly tile: string;
  readonly hp: number;
}

export interface LevelQuips {
  readonly start?: readonly string[];
}

export interface LevelData {
  readonly id: string;
  readonly name: string;
  readonly par: number;
  readonly core: LevelCoreData;
  readonly squad: readonly string[];
  readonly wizards: Readonly<Record<string, string>>;
  readonly walls: readonly string[];
  readonly rifts: readonly string[];
  readonly enemies: readonly LevelEnemyData[];
  readonly walkthrough: readonly string[];
  readonly quips?: LevelQuips;
}

export interface ContentIssue {
  readonly path: string;
  readonly message: string;
}

export type ContentResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly errors: readonly ContentIssue[] };

export interface ParsedWalkthrough {
  readonly actions: readonly Action[];
}
