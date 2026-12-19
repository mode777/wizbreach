import { describe, expect, it } from 'vitest';
import { assertCanonicalLevels, LEVELS } from '../../src/content/levels';
import { contentValidationPlugin } from '../../vite.config';

interface MutableLevel {
  id: string;
  walls: string[];
}

function cloneFirstLevel(): MutableLevel {
  return JSON.parse(JSON.stringify(LEVELS[0])) as MutableLevel;
}

describe('build-time content validation (T7)', () => {
  it('accepts canonical L1–L5 through the shared validation entry point', () => {
    const levels = assertCanonicalLevels();
    expect(levels.map((level) => level.id)).toEqual([
      'L1',
      'L2',
      'L3',
      'L4',
      'L5',
    ]);
    expect(levels).toEqual(LEVELS);
  });

  it('throws with validation details when malformed levels are supplied', () => {
    const malformed = cloneFirstLevel();
    malformed.walls = ['Z9'];
    expect(() => assertCanonicalLevels([malformed])).toThrow(
      /Invalid tile coordinate/,
    );

    const duplicate = [cloneFirstLevel(), cloneFirstLevel()];
    expect(() => assertCanonicalLevels(duplicate)).toThrow(
      /Duplicate level id "L1"/,
    );
  });

  it('wires validation into the Vite build-start hook', () => {
    const plugin = contentValidationPlugin();
    expect(plugin.name).toBe('wizbreach-content-validation');
    expect(plugin.buildStart).toBeTypeOf('function');
  });
});
