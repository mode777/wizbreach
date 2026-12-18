import { defineConfig } from 'vite';

/**
 * Resolve the Vite `base` for the app.
 *
 * `VITE_BASE_PATH` is exported by the GitHub Pages workflow (for example
 * `/wizbreach/`). Empty or whitespace-only values fall back to the relative
 * base `./` so the build also works from any subdirectory or local preview.
 * Non-empty values are normalized to end with a trailing slash.
 */
export function resolveBasePath(raw: string | undefined): string {
  const value = raw?.trim() ?? '';
  if (value === '') {
    return './';
  }
  return value.endsWith('/') ? value : `${value}/`;
}

export default defineConfig(() => ({
  base: resolveBasePath(process.env.VITE_BASE_PATH),
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
}));
