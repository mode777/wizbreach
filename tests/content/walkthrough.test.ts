import { describe, expect, it } from 'vitest';
import {
  parseAction,
  parseWalkthrough,
} from '../../src/content/walkthrough';

function expectParseFailure(
  line: string,
  pattern: RegExp,
): void {
  const result = parseAction(line);
  expect(result.ok).toBe(false);
  if (!result.ok) {
    const text = result.errors
      .map((error) => `${error.path}: ${error.message}`)
      .join('\n');
    expect(text).toMatch(pattern);
  }
}

describe('walkthrough action parser (T2)', () => {
  it('parses every notation form into typed actions', () => {
    expect(parseAction('M Gust D3')).toEqual({
      ok: true,
      value: { type: 'move', wizard: 'Gust', to: { x: 4, y: 3 } },
    });
    expect(parseAction('B Gust M1')).toEqual({
      ok: true,
      value: { type: 'bolt', wizard: 'Gust', target: 'M1' },
    });
    expect(parseAction('G Gust M2 N')).toEqual({
      ok: true,
      value: {
        type: 'gale',
        wizard: 'Gust',
        target: 'M2',
        direction: 'N',
      },
    });
    expect(parseAction('X Slipp S1')).toEqual({
      ok: true,
      value: { type: 'swap', wizard: 'Slipp', target: 'S1' },
    });
    expect(parseAction('W Bram E4')).toEqual({
      ok: true,
      value: { type: 'ward', wizard: 'Bram', tile: { x: 5, y: 4 } },
    });
    expect(parseAction('E')).toEqual({
      ok: true,
      value: { type: 'endTurn' },
    });
  });

  it('parses a walkthrough in order', () => {
    const result = parseWalkthrough(['B Gust M1', 'E', 'G Gust M2 N']);
    expect(result).toEqual({
      ok: true,
      value: {
        actions: [
          { type: 'bolt', wizard: 'Gust', target: 'M1' },
          { type: 'endTurn' },
          {
            type: 'gale',
            wizard: 'Gust',
            target: 'M2',
            direction: 'N',
          },
        ],
      },
    });
  });

  it('rejects unknown opcodes and wrong argument counts', () => {
    expectParseFailure('Q Gust M1', /Unknown action opcode/);
    expectParseFailure('M Gust', /Expected 3 tokens, got 2/);
    expectParseFailure('M Gust A1 extra', /Expected 3 tokens, got 4/);
    expectParseFailure('B Gust M1 extra', /Expected 3 tokens, got 4/);
    expectParseFailure('G Gust M1 N extra', /Expected 4 tokens, got 5/);
    expectParseFailure('X Slipp', /Expected 3 tokens, got 2/);
    expectParseFailure('W Bram', /Expected 3 tokens, got 2/);
    expectParseFailure('E now', /Expected 1 token, got 2/);
    expectParseFailure('', /cannot be empty/);
  });

  it('rejects invalid coordinates', () => {
    expectParseFailure('M Gust Z9', /Invalid tile coordinate/);
    expectParseFailure('M Gust A6', /Invalid tile coordinate/);
    expectParseFailure('M Gust a1', /Invalid tile coordinate/);
    expectParseFailure('W Bram F0', /Invalid tile coordinate/);
  });

  it('rejects invalid Gale directions', () => {
    expectParseFailure('G Gust M1 Q', /Invalid Gale direction/);
    expectParseFailure('G Gust M1 n', /Invalid Gale direction/);
  });

  it('reports malformed walkthrough lines with their index', () => {
    const result = parseWalkthrough(['B Gust M1', 'E extra']);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]?.path).toBe('walkthrough[1]');
      expect(result.errors[0]?.message).toMatch(/Expected 1 token, got 2/);
    }
  });
});
