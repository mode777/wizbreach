import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LEVELS, levelToGameState } from '../../src/content/levels';
import { parseAction } from '../../src/content/walkthrough';
import type { LevelData } from '../../src/content/types';
import { applyAction } from '../../src/rules/engine';
import { formatCoord } from '../../src/rules/geometry';
import { preview } from '../../src/rules/preview';
import type { EnemyIntent, GameState } from '../../src/rules/types';

interface PythonLevel {
  readonly id: string;
  readonly name: string;
  readonly par: number;
  readonly core: { readonly tile: string; readonly hp: number };
  readonly squad: readonly string[];
  readonly wizards: Readonly<Record<string, string>>;
  readonly walls: readonly string[];
  readonly rifts: readonly string[];
  readonly enemies: readonly {
    readonly id: string;
    readonly kind: string;
    readonly tile: string;
    readonly hp: number;
  }[];
  readonly walkthrough: readonly string[];
}

interface PythonState {
  readonly wizards: Readonly<
    Record<
      string,
      {
        readonly x: number;
        readonly y: number;
        readonly moved: boolean;
        readonly cast: boolean;
      }
    >
  >;
  readonly enemies: readonly {
    readonly id: string;
    readonly kind: string;
    readonly x: number;
    readonly y: number;
    readonly hp: number;
    readonly maxHp: number;
  }[];
  readonly walls: readonly string[];
  readonly rifts: readonly string[];
  readonly core: string;
  readonly coreHp: number;
  readonly coreMax: number;
  readonly ward: string | null;
  readonly turn: number;
  readonly squad: readonly string[];
  readonly won: boolean;
  readonly lost: boolean;
}

interface PythonPreview {
  readonly lines: readonly string[];
  readonly totalCoreDamage: number;
}

interface PythonTrace {
  readonly id: string;
  readonly actions: readonly string[];
  readonly states: readonly PythonState[];
  readonly previews: readonly PythonPreview[];
}

interface OraclePayload {
  readonly levels: readonly PythonLevel[];
  readonly traces: readonly PythonTrace[];
}

const oracleScript = fileURLToPath(
  new URL('./oracle_trace.py', import.meta.url),
);

function loadOracle(): OraclePayload {
  const raw = execFileSync('python3', [oracleScript, 'all'], {
    encoding: 'utf8',
  });
  return JSON.parse(raw) as OraclePayload;
}

function canonicalMetadata(level: LevelData): PythonLevel {
  return {
    id: level.id,
    name: level.name,
    par: level.par,
    core: { tile: level.core.tile, hp: level.core.hp },
    squad: [...level.squad],
    wizards: { ...level.wizards },
    walls: [...level.walls],
    rifts: [...level.rifts],
    enemies: level.enemies.map((enemy) => ({
      id: enemy.id,
      kind: enemy.kind,
      tile: enemy.tile,
      hp: enemy.hp,
    })),
    walkthrough: [...level.walkthrough],
  };
}

function normalizeState(state: GameState): PythonState {
  const wizards: Record<
    string,
    { x: number; y: number; moved: boolean; cast: boolean }
  > = {};
  for (const name of Object.keys(state.wizards).sort()) {
    const wizard = state.wizards[name];
    if (!wizard) {
      continue;
    }
    wizards[name] = {
      x: wizard.x,
      y: wizard.y,
      moved: wizard.moved,
      cast: wizard.cast,
    };
  }
  return {
    wizards,
    enemies: [...state.enemies]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((enemy) => ({
        id: enemy.id,
        kind: enemy.kind,
        x: enemy.x,
        y: enemy.y,
        hp: enemy.hp,
        maxHp: enemy.maxHp,
      })),
    walls: state.walls.map(formatCoord).sort(),
    rifts: state.rifts.map(formatCoord).sort(),
    core: formatCoord(state.core),
    coreHp: state.coreHp,
    coreMax: state.coreMax,
    ward: state.ward ? formatCoord(state.ward) : null,
    turn: state.turn,
    squad: [...state.squad].sort(),
    won: state.won,
    lost: state.lost,
  };
}

function intentToOracleLine(state: GameState, intent: EnemyIntent): string {
  const enemy = state.enemies.find((item) => item.id === intent.enemyId);
  const position =
    intent.kind === 'MOVE'
      ? intent.from
      : enemy
        ? { x: enemy.x, y: enemy.y }
        : null;
  if (!position) {
    throw new Error(`Preview referred to unknown enemy ${intent.enemyId}`);
  }
  const at = formatCoord(position);
  switch (intent.kind) {
    case 'SPIT':
      return `${intent.enemyId} Spitter at ${at}: SPIT Core -${intent.damage}`;
    case 'BLOCKED':
      return `${intent.enemyId} Spitter at ${at}: BLOCKED (no LOS)`;
    case 'SMASH':
      return `${intent.enemyId} ${intent.enemyKind} at ${at}: SMASH Core -${intent.damage}`;
    case 'MOVE':
      return `${intent.enemyId} ${intent.enemyKind} at ${at}: MOVE to ${formatCoord(intent.to)}`;
    case 'STUCK':
      return `${intent.enemyId} ${intent.enemyKind} at ${at}: STUCK`;
  }
}

describe('TypeScript/Python content oracle parity', () => {
  const oracle = loadOracle();

  it('mirrors tools/levels_data.py metadata and walkthroughs (T3)', () => {
    expect(oracle.levels).toEqual(LEVELS.map(canonicalMetadata));
  });

  it('matches Python previews, Core damage, and post-action states (T6)', () => {
    const traces = new Map(oracle.traces.map((trace) => [trace.id, trace]));
    expect([...traces.keys()]).toEqual(LEVELS.map((level) => level.id));

    for (const level of LEVELS) {
      const trace = traces.get(level.id);
      expect(trace, `Missing Python trace for ${level.id}`).toBeDefined();
      if (!trace) {
        continue;
      }
      expect(trace.actions).toEqual([...level.walkthrough]);

      let state = levelToGameState(level);
      expect(
        normalizeState(state),
        `${level.id} initial state mismatch`,
      ).toEqual(trace.states[0]);
      const initialPreview = preview(state);
      expect(
        initialPreview.intents.map((intent) =>
          intentToOracleLine(state, intent),
        ),
        `${level.id} initial preview sequence mismatch`,
      ).toEqual(trace.previews[0]?.lines);
      expect(
        initialPreview.totalCoreDamage,
        `${level.id} initial Core damage mismatch`,
      ).toBe(trace.previews[0]?.totalCoreDamage);

      for (let index = 0; index < trace.actions.length; index += 1) {
        const actionLine = trace.actions[index] ?? '';
        const parsed = parseAction(actionLine);
        expect(
          parsed.ok,
          `${level.id} failed to parse reference action "${actionLine}"`,
        ).toBe(true);
        if (!parsed.ok) {
          return;
        }
        const applied = applyAction(state, parsed.value);
        expect(
          applied.ok,
          `${level.id} action ${index + 1} "${actionLine}" was rejected by TS engine`,
        ).toBe(true);
        if (!applied.ok) {
          return;
        }
        state = applied.state;

        expect(
          normalizeState(state),
          `${level.id} post-action state mismatch after "${actionLine}"`,
        ).toEqual(trace.states[index + 1]);

        const ghost = preview(state);
        const pythonPreview = trace.previews[index + 1];
        expect(
          ghost.intents.map((intent) => intentToOracleLine(state, intent)),
          `${level.id} preview sequence mismatch after "${actionLine}"`,
        ).toEqual(pythonPreview?.lines);
        expect(
          ghost.totalCoreDamage,
          `${level.id} Core damage mismatch after "${actionLine}"`,
        ).toBe(pythonPreview?.totalCoreDamage);
      }
    }
  });
});
