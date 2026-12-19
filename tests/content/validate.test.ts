import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/content/levels';
import { validateLevelData, validateLevelSet } from '../../src/content/validate';

interface MutableLevel {
  id: string;
  name: string;
  par: number;
  core: { tile: string; hp: number };
  squad: string[];
  wizards: Record<string, string>;
  walls: string[];
  rifts: string[];
  enemies: Array<{ id: string; kind: string; tile: string; hp: number }>;
  walkthrough: string[];
  quips?: unknown;
}

function cloneLevel(id = 'L1'): MutableLevel {
  const found = LEVELS.find((level) => level.id === id);
  if (!found) {
    throw new Error(`Missing canonical level ${id}`);
  }
  return JSON.parse(JSON.stringify(found)) as MutableLevel;
}

function expectFailure(input: unknown, pattern?: RegExp): void {
  const result = validateLevelData(input);
  expect(result.ok).toBe(false);
  if (result.ok) {
    return;
  }
  expect(result.errors.length).toBeGreaterThan(0);
  if (pattern) {
    const text = result.errors
      .map((error) => `${error.path}: ${error.message}`)
      .join('\n');
    expect(text).toMatch(pattern);
  }
}

describe('level data validation (T1)', () => {
  it('loads canonical L1–L5 in order and validates every level and set', () => {
    expect(LEVELS.map((level) => level.id)).toEqual([
      'L1',
      'L2',
      'L3',
      'L4',
      'L5',
    ]);
    const rawSet = ['L1', 'L2', 'L3', 'L4', 'L5'].map((id) => cloneLevel(id));
    const setResult = validateLevelSet(rawSet);
    expect(setResult.ok).toBe(true);
    if (setResult.ok) {
      expect(setResult.value.map((level) => level.id)).toEqual([
        'L1',
        'L2',
        'L3',
        'L4',
        'L5',
      ]);
    }
    for (const level of LEVELS) {
      expect(validateLevelData(level).ok).toBe(true);
    }
  });

  it('accepts optional valid quips and rejects malformed quips', () => {
    const withoutQuips = cloneLevel('L1');
    delete withoutQuips.quips;
    expect(validateLevelData(withoutQuips).ok).toBe(true);

    const withQuips = cloneLevel('L1');
    withQuips.quips = { start: ['Ready.'] };
    expect(validateLevelData(withQuips).ok).toBe(true);

    const nonObject = cloneLevel('L1');
    nonObject.quips = 'not-quips';
    expectFailure(nonObject, /quips/);

    const nonArrayStart = cloneLevel('L1');
    nonArrayStart.quips = { start: 'not-an-array' };
    expectFailure(nonArrayStart, /quips\.start/);

    const nonStringLine = cloneLevel('L1');
    nonStringLine.quips = { start: [42] };
    expectFailure(nonStringLine, /quips\.start\[0\]/);
  });

  it('rejects invalid and out-of-board tile coordinates', () => {
    const wall = cloneLevel('L1');
    wall.walls = ['F1'];
    expectFailure(wall, /Invalid tile coordinate/);

    const core = cloneLevel('L1');
    core.core.tile = 'A6';
    expectFailure(core, /core\.tile.*Invalid tile coordinate/);

    const wizard = cloneLevel('L1');
    wizard.wizards.Gust = 'Z1';
    expectFailure(wizard, /wizards\.Gust.*Invalid tile coordinate/);

    const enemy = cloneLevel('L1');
    const target = enemy.enemies[0];
    if (target) {
      target.tile = 'A0';
    }
    expectFailure(enemy, /enemies\[0\]\.tile.*Invalid tile coordinate/);
  });

  it('rejects overlapping terrain, Core, and units', () => {
    const wallOnCore = cloneLevel('L1');
    wallOnCore.walls.push(wallOnCore.core.tile);
    expectFailure(wallOnCore, /overlaps Core/);

    const wallOnEnemy = cloneLevel('L1');
    wallOnEnemy.walls = [wallOnEnemy.enemies[0]?.tile ?? 'D1'];
    expectFailure(wallOnEnemy, /overlaps Wall/);

    const wizardOnRift = cloneLevel('L2');
    wizardOnRift.wizards.Gust = 'D5';
    expectFailure(wizardOnRift, /overlaps Rift/);

    const enemyOnEnemy = cloneLevel('L1');
    const first = enemyOnEnemy.enemies[0];
    const second = enemyOnEnemy.enemies[1];
    if (first && second) {
      second.tile = first.tile;
    }
    expectFailure(enemyOnEnemy, /overlaps Enemy/);
  });

  it('rejects duplicate terrain tiles', () => {
    const duplicateWalls = cloneLevel('L1');
    duplicateWalls.walls = ['A5', 'A5'];
    expectFailure(duplicateWalls, /Wall overlaps Wall/);

    const duplicateRifts = cloneLevel('L2');
    duplicateRifts.rifts = ['D5', 'D5'];
    expectFailure(duplicateRifts, /Rift overlaps Rift/);
  });

  it('rejects squad and wizard mismatches', () => {
    const missingWizard = cloneLevel('L1');
    missingWizard.squad = ['Gust', 'Slipp'];
    expectFailure(missingWizard, /Slipp.*no wizard start tile/);

    const extraWizard = cloneLevel('L1');
    extraWizard.wizards.Bram = 'B1';
    expectFailure(extraWizard, /Bram.*not in the declared squad/);

    const duplicateSquad = cloneLevel('L1');
    duplicateSquad.squad = ['Gust', 'Gust'];
    expectFailure(duplicateSquad, /Duplicate squad member/);
  });

  it('rejects unknown enemy kinds, wrong base HP, and duplicate enemy IDs', () => {
    const kind = cloneLevel('L1');
    const kindTarget = kind.enemies[0];
    if (kindTarget) {
      kindTarget.kind = 'Goblin';
    }
    expectFailure(kind, /Unknown enemy kind/);

    const miteHp = cloneLevel('L1');
    const mite = miteHp.enemies[0];
    if (mite) {
      mite.hp = 2;
    }
    expectFailure(miteHp, /Mite base HP must be 1/);

    const bruteHp = cloneLevel('L3');
    const brute = bruteHp.enemies[1];
    if (brute) {
      brute.hp = 3;
    }
    expectFailure(bruteHp, /Brute base HP must be 4/);

    const duplicateId = cloneLevel('L1');
    const second = duplicateId.enemies[1];
    if (second) {
      second.id = 'M1';
    }
    expectFailure(duplicateId, /Duplicate enemy id/);
  });

  it('rejects duplicate level IDs', () => {
    const result = validateLevelSet([cloneLevel('L1'), cloneLevel('L1')]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const text = result.errors
        .map((error) => `${error.path}: ${error.message}`)
        .join('\n');
      expect(text).toMatch(/Duplicate level id "L1"/);
    }
  });

  it('rejects invalid walkthrough syntax and non-positive Par/Core HP', () => {
    const badAction = cloneLevel('L1');
    badAction.walkthrough.push('M Gust Z9');
    expectFailure(badAction, /Invalid tile coordinate/);

    const badOpcode = cloneLevel('L1');
    badOpcode.walkthrough.push('Q Gust M1');
    expectFailure(badOpcode, /Unknown action opcode/);

    const badPar = cloneLevel('L1');
    badPar.par = 0;
    expectFailure(badPar, /positive integer Par/);

    const badCoreHp = cloneLevel('L1');
    badCoreHp.core.hp = 0;
    expectFailure(badCoreHp, /positive integer Core HP/);

    expectFailure(null, /must be an object/);
  });
});
