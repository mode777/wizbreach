import { isDirection } from '../rules/geometry';
import type { Action, Coord } from '../rules/types';
import { tryParseCoord } from '../rules/geometry';
import type {
  ContentIssue,
  ContentResult,
  ParsedWalkthrough,
} from './types';

const VALID_TILE = /^[A-E][1-5]$/;

function issue(path: string, message: string): ContentIssue {
  return { path, message };
}

function parseTile(
  token: string,
  path: string,
  errors: ContentIssue[],
): Coord | null {
  if (!VALID_TILE.test(token)) {
    errors.push(
      issue(path, `Invalid tile coordinate "${token}" (expected A-E and 1-5).`),
    );
    return null;
  }
  const parsed = tryParseCoord(token);
  if (!parsed) {
    errors.push(issue(path, `Invalid tile coordinate "${token}".`));
    return null;
  }
  return parsed;
}

function expectTokens(
  tokens: readonly string[],
  expected: number,
  path: string,
  errors: ContentIssue[],
): boolean {
  if (tokens.length !== expected) {
    errors.push(
      issue(
        path,
        `Expected ${expected} token${expected === 1 ? '' : 's'}, got ${tokens.length}.`,
      ),
    );
    return false;
  }
  return true;
}

function parseActionAt(
  line: string,
  path: string,
): ContentResult<Action> {
  if (typeof line !== 'string') {
    return { ok: false, errors: [issue(path, 'Action must be a string.')] };
  }
  const trimmed = line.trim();
  if (trimmed === '') {
    return { ok: false, errors: [issue(path, 'Action cannot be empty.')] };
  }
  const tokens = trimmed.split(/\s+/);
  const opcode = tokens[0];
  const errors: ContentIssue[] = [];

  switch (opcode) {
    case 'M': {
      if (!expectTokens(tokens, 3, path, errors)) {
        return { ok: false, errors };
      }
      const wizard = tokens[1] ?? '';
      const tile = parseTile(tokens[2] ?? '', `${path}.tile`, errors);
      if (errors.length > 0 || !tile) {
        return { ok: false, errors };
      }
      return {
        ok: true,
        value: { type: 'move', wizard, to: tile },
      };
    }
    case 'B': {
      if (!expectTokens(tokens, 3, path, errors)) {
        return { ok: false, errors };
      }
      return {
        ok: true,
        value: {
          type: 'bolt',
          wizard: tokens[1] ?? '',
          target: tokens[2] ?? '',
        },
      };
    }
    case 'G': {
      if (!expectTokens(tokens, 4, path, errors)) {
        return { ok: false, errors };
      }
      const direction = tokens[3] ?? '';
      if (!isDirection(direction)) {
        errors.push(
          issue(
            `${path}.direction`,
            `Invalid Gale direction "${direction}" (expected N, E, S, or W).`,
          ),
        );
        return { ok: false, errors };
      }
      return {
        ok: true,
        value: {
          type: 'gale',
          wizard: tokens[1] ?? '',
          target: tokens[2] ?? '',
          direction,
        },
      };
    }
    case 'X': {
      if (!expectTokens(tokens, 3, path, errors)) {
        return { ok: false, errors };
      }
      return {
        ok: true,
        value: {
          type: 'swap',
          wizard: tokens[1] ?? '',
          target: tokens[2] ?? '',
        },
      };
    }
    case 'W': {
      if (!expectTokens(tokens, 3, path, errors)) {
        return { ok: false, errors };
      }
      const wizard = tokens[1] ?? '';
      const tile = parseTile(tokens[2] ?? '', `${path}.tile`, errors);
      if (errors.length > 0 || !tile) {
        return { ok: false, errors };
      }
      return {
        ok: true,
        value: { type: 'ward', wizard, tile },
      };
    }
    case 'E': {
      if (!expectTokens(tokens, 1, path, errors)) {
        return { ok: false, errors };
      }
      return { ok: true, value: { type: 'endTurn' } };
    }
    default:
      return {
        ok: false,
        errors: [
          issue(
            `${path}.opcode`,
            `Unknown action opcode "${opcode ?? ''}" (expected M, B, G, X, W, or E).`,
          ),
        ],
      };
  }
}

/**
 * Parse one `M/B/G/X/W/E` reference action into a rules-engine `Action`.
 */
export function parseAction(line: string): ContentResult<Action> {
  return parseActionAt(line, 'action');
}

/**
 * Parse a reference walkthrough into typed actions, reporting every malformed
 * line with its index.
 */
export function parseWalkthrough(
  lines: readonly string[],
  basePath = 'walkthrough',
): ContentResult<ParsedWalkthrough> {
  if (!Array.isArray(lines)) {
    return {
      ok: false,
      errors: [issue(basePath, 'Walkthrough must be an array of action lines.')],
    };
  }
  const actions: Action[] = [];
  const errors: ContentIssue[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (typeof line !== 'string') {
      errors.push(
        issue(`${basePath}[${index}]`, 'Walkthrough entry must be a string.'),
      );
      continue;
    }
    const parsed = parseActionAt(line, `${basePath}[${index}]`);
    if (!parsed.ok) {
      errors.push(...parsed.errors);
      continue;
    }
    actions.push(parsed.value);
  }
  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, value: { actions } };
}
