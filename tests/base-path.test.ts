import { describe, expect, it } from 'vitest';
import { resolveBasePath } from '../vite.config';

describe('resolveBasePath', () => {
  it('falls back to relative current directory for undefined, empty, and whitespace values', () => {
    expect(resolveBasePath(undefined)).toBe('./');
    expect(resolveBasePath('')).toBe('./');
    expect(resolveBasePath('   \t\n')).toBe('./');
  });

  it('preserves an already normalized project base path', () => {
    expect(resolveBasePath('/wizbreach/')).toBe('/wizbreach/');
  });

  it('normalizes a missing trailing slash', () => {
    expect(resolveBasePath('/wizbreach')).toBe('/wizbreach/');
    expect(resolveBasePath('  /wizbreach  ')).toBe('/wizbreach/');
  });

  it('preserves the relative ./ base', () => {
    expect(resolveBasePath('./')).toBe('./');
  });
});
