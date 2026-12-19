import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const rulesDir = fileURLToPath(new URL('../../src/rules', import.meta.url));
const rulesFiles = readdirSync(rulesDir)
  .filter((name) => name.endsWith('.ts'))
  .sort();

const bannedPatterns: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: 'Math.random', pattern: /\bMath\s*\.\s*random\b/ },
  { label: 'crypto RNG', pattern: /\bcrypto\b/ },
  {
    label: 'crypto RNG helper',
    pattern: /\b(?:getRandomValues|randomUUID)\b/,
  },
  {
    label: 'DOM/storage global',
    pattern:
      /\b(?:document|window|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|navigator|alert|confirm|prompt)\b/,
  },
  { label: 'ambient runtime global', pattern: /\b(?:globalThis|process|require)\b/ },
  { label: 'dynamic import', pattern: /\bimport\s*\(/ },
];

function importSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const fromPattern = /\bfrom\s+['"]([^'"]+)['"]/g;
  for (const match of source.matchAll(fromPattern)) {
    if (match[1]) {
      specifiers.push(match[1]);
    }
  }
  const sideEffectPattern = /^\s*import\s+['"]([^'"]+)['"]/gm;
  for (const match of source.matchAll(sideEffectPattern)) {
    if (match[1]) {
      specifiers.push(match[1]);
    }
  }
  return specifiers;
}

describe('rules source purity (T12)', () => {
  it('scans the expected production rules modules', () => {
    expect(rulesFiles).toEqual(
      expect.arrayContaining([
        'engine.ts',
        'enemyPhase.ts',
        'geometry.ts',
        'preview.ts',
        'push.ts',
        'spells.ts',
        'stars.ts',
        'types.ts',
      ]),
    );
  });

  it('contains no RNG, DOM, storage, or runtime side-effect usage', () => {
    for (const file of rulesFiles) {
      const source = readFileSync(path.join(rulesDir, file), 'utf8');
      for (const { label, pattern } of bannedPatterns) {
        expect(
          pattern.test(source),
          `${file} must not use ${label}`,
        ).toBe(false);
      }
    }
  });

  it('only imports project modules inside src/rules/', () => {
    const resolvedRulesDir = path.resolve(rulesDir);
    for (const file of rulesFiles) {
      const source = readFileSync(path.join(rulesDir, file), 'utf8');
      const fromFileDir = path.dirname(path.join(resolvedRulesDir, file));
      for (const specifier of importSpecifiers(source)) {
        expect(
          specifier.startsWith('./') || specifier.startsWith('../'),
          `${file} must use a relative rules import, got ${specifier}`,
        ).toBe(true);
        const resolved = path.resolve(fromFileDir, specifier);
        expect(
          resolved === resolvedRulesDir ||
            resolved.startsWith(`${resolvedRulesDir}${path.sep}`),
          `${file} import escapes src/rules/: ${specifier}`,
        ).toBe(true);
      }
    }
  });
});
