import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const viteConfigPath = path.join(repoRoot, 'vite.config.ts');

const tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

function extractLocalAssetUrls(html: string): string[] {
  return [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((match) => match[1] ?? '')
    .filter(
      (url) =>
        url !== '' &&
        !url.startsWith('data:') &&
        !url.startsWith('http://') &&
        !url.startsWith('https://') &&
        !url.startsWith('#'),
    );
}

async function buildToTemp(basePath: string | undefined, outDirName: string) {
  const parent = await mkdtemp(path.join(tmpdir(), 'wizbreach-build-'));
  tempDirs.push(parent);
  const outDir = path.join(parent, outDirName);

  const previous = process.env.VITE_BASE_PATH;
  if (basePath === undefined) {
    delete process.env.VITE_BASE_PATH;
  } else {
    process.env.VITE_BASE_PATH = basePath;
  }

  try {
    await build({
      configFile: viteConfigPath,
      root: repoRoot,
      build: { outDir, emptyOutDir: true },
      logLevel: 'silent',
    });
  } finally {
    if (previous === undefined) {
      delete process.env.VITE_BASE_PATH;
    } else {
      process.env.VITE_BASE_PATH = previous;
    }
  }

  const html = await readFile(path.join(outDir, 'index.html'), 'utf8');
  return { outDir, html };
}

describe('production build output', () => {
  it('emits a loadable relative shell for the default base', async () => {
    const { outDir, html } = await buildToTemp(undefined, 'dist-relative');
    const urls = extractLocalAssetUrls(html);

    expect(existsSync(path.join(outDir, 'index.html'))).toBe(true);
    expect(urls.some((url) => url.endsWith('.js'))).toBe(true);
    expect(urls.some((url) => url.endsWith('.css'))).toBe(true);

    for (const url of urls) {
      expect(url.startsWith('/assets/')).toBe(false);
      expect(url.startsWith('./assets/')).toBe(true);
      expect(existsSync(path.join(outDir, url.slice(2)))).toBe(true);
    }
  });

  it('prefixes project-site assets with /wizbreach/ for VITE_BASE_PATH', async () => {
    const { outDir, html } = await buildToTemp(
      '/wizbreach/',
      'dist-wizbreach',
    );
    const urls = extractLocalAssetUrls(html);

    expect(existsSync(path.join(outDir, 'index.html'))).toBe(true);
    expect(urls.some((url) => url.endsWith('.js'))).toBe(true);
    expect(urls.some((url) => url.endsWith('.css'))).toBe(true);

    for (const url of urls) {
      expect(url.startsWith('/assets/')).toBe(false);
      expect(url.startsWith('/wizbreach/assets/')).toBe(true);
      expect(existsSync(path.join(outDir, url.slice('/wizbreach/'.length)))).toBe(
        true,
      );
    }
  });
});
