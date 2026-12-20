import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { build } from 'vite';
import {
  AUDIO_BUDGET_BYTES,
  COMBINED_BUDGET_BYTES,
  calculateAssetBudget,
  evaluateAssetBudget,
  type AssetFileSize,
} from '../../src/audio/budget';
import {
  AUDIO_MANIFEST,
  listAudioAssetUrls,
} from '../../src/audio/manifest';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const viteConfigPath = path.join(repoRoot, 'vite.config.ts');

function filesIn(dir: string, base = dir, out: AssetFileSize[] = []): AssetFileSize[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      filesIn(full, base, out);
    } else {
      out.push({
        path: path.relative(base, full).split(path.sep).join('/'),
        bytes: statSync(full).size,
      });
    }
  }
  return out;
}

async function buildToTemp(base: string | undefined, name: string) {
  const parent = mkdtempSync(path.join(tmpdir(), 'wizbreach-assets-'));
  const outDir = path.join(parent, name);
  const previous = process.env.VITE_BASE_PATH;
  if (base === undefined) {
    delete process.env.VITE_BASE_PATH;
  } else {
    process.env.VITE_BASE_PATH = base;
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
  return { parent, outDir };
}

describe('asset budget evaluator (T9)', () => {
  it('accepts audio at the 800 KB limit and fails one byte over', () => {
    const atLimit: AssetFileSize[] = [
      { path: 'assets/music.wav', bytes: AUDIO_BUDGET_BYTES },
    ];
    const ok = evaluateAssetBudget(atLimit);
    expect(ok.ok).toBe(true);
    expect(ok.audioBytes).toBe(AUDIO_BUDGET_BYTES);
    expect(ok.audioOverBudget).toBe(false);

    const over = evaluateAssetBudget([
      { path: 'assets/music.wav', bytes: AUDIO_BUDGET_BYTES + 1 },
    ]);
    expect(over.ok).toBe(false);
    expect(over.audioOverBudget).toBe(true);
    expect(over.combinedOverBudget).toBe(false);
    expect(over.overByBytes).toBe(1);
  });

  it('accepts combined art+audio at the 1.25 MB limit and fails one byte over', () => {
    const artBytes = COMBINED_BUDGET_BYTES - AUDIO_BUDGET_BYTES;
    const atLimit = calculateAssetBudget([
      { path: 'assets/audio.wav', bytes: AUDIO_BUDGET_BYTES },
      { path: 'assets/atlas.png', bytes: artBytes },
    ]);
    expect(atLimit.audioBytes).toBe(AUDIO_BUDGET_BYTES);
    expect(atLimit.artBytes).toBe(artBytes);
    expect(atLimit.combinedBytes).toBe(COMBINED_BUDGET_BYTES);
    const ok = evaluateAssetBudget(atLimit);
    expect(ok.ok).toBe(true);
    expect(ok.combinedOverBudget).toBe(false);

    const over = evaluateAssetBudget([
      { path: 'assets/audio.wav', bytes: AUDIO_BUDGET_BYTES },
      { path: 'assets/atlas.png', bytes: artBytes + 1 },
    ]);
    expect(over.ok).toBe(false);
    expect(over.combinedOverBudget).toBe(true);
    expect(over.audioOverBudget).toBe(false);
    expect(over.overByBytes).toBe(1);

    // Over the audio cap even while under the combined cap still fails.
    const audioOver = evaluateAssetBudget([
      { path: 'assets/audio.wav', bytes: AUDIO_BUDGET_BYTES + 10 },
      { path: 'assets/atlas.png', bytes: 100 },
    ]);
    expect(audioOver.ok).toBe(false);
    expect(audioOver.audioOverBudget).toBe(true);
  });

  it('passes actual local audio assets well under budget and uses local URLs only', () => {
    const sourceAudioDir = path.join(repoRoot, 'src/audio/assets');
    expect(existsSync(sourceAudioDir)).toBe(true);
    const files = filesIn(sourceAudioDir).filter((file) =>
      file.path.endsWith('.wav'),
    );
    expect(files.length).toBeGreaterThanOrEqual(15);
    const budget = evaluateAssetBudget(files);
    expect(budget.ok).toBe(true);
    expect(budget.audioBytes).toBeLessThanOrEqual(AUDIO_BUDGET_BYTES);
    expect(budget.audioBytes).toBeGreaterThan(0);
    expect(budget.artBytes).toBe(0);

    const manifestUrls = listAudioAssetUrls();
    expect(manifestUrls.length).toBe(files.length);
    for (const url of manifestUrls) {
      expect(url).not.toMatch(/^https?:\/\//);
      expect(url.startsWith('//')).toBe(false);
      expect(url.startsWith('data:')).toBe(false);
      expect(url).toMatch(/\.wav(?:\?.*)?$/);
    }
    expect(Object.keys(AUDIO_MANIFEST.music)).toEqual(['menu', 'gameplay']);
  });

  it('emits local audio assets under both bases within budget and the check script passes', async () => {
    for (const [base, label] of [
      [undefined, 'relative'],
      ['/wizbreach/', 'wizbreach'],
    ] as const) {
      const { parent, outDir } = await buildToTemp(base, `dist-${label}`);
      try {
        const files = filesIn(outDir);
        const emitted = evaluateAssetBudget(files);
        expect(emitted.ok, `${label} budget`).toBe(true);
        expect(emitted.audioFiles.length).toBeGreaterThanOrEqual(15);
        expect(emitted.audioBytes).toBeLessThanOrEqual(AUDIO_BUDGET_BYTES);
        expect(emitted.combinedBytes).toBeLessThanOrEqual(COMBINED_BUDGET_BYTES);

        // Every emitted wav is a local asset with a hashed local file name.
        for (const file of emitted.audioFiles) {
          expect(file.path.startsWith('assets/')).toBe(true);
          expect(existsSync(path.join(outDir, file.path))).toBe(true);
        }

        // Imported audio URLs resolve relatively to the JS chunk via
        // import.meta.url, which works for both /wizbreach/ and ./ bases;
        // no external/absolute root /assets or data: audio URLs are emitted.
        const assetFiles = readdirSync(path.join(outDir, 'assets'));
        const jsFiles = assetFiles.filter((name) => name.endsWith('.js'));
        expect(jsFiles.length).toBeGreaterThan(0);
        let joiner = '';
        for (const js of jsFiles) {
          joiner += readFileSync(path.join(outDir, 'assets', js), 'utf8');
        }
        const wavFiles = emitted.audioFiles.map((file) =>
          path.basename(file.path),
        );
        expect(wavFiles.length).toBeGreaterThanOrEqual(15);
        for (const name of wavFiles) {
          const index = joiner.indexOf(name);
          expect(index, `${label} references ${name}`).toBeGreaterThan(-1);
          const context = joiner.slice(
            Math.max(0, index - 40),
            index + name.length + 40,
          );
          if (base === '/wizbreach/') {
            expect(context).toContain(`/wizbreach/assets/${name}`);
          } else {
            expect(context).toContain('import.meta.url');
          }
          expect(context).not.toMatch(/https?:\/\//);
          expect(context).not.toContain('data:');
          expect(context).not.toMatch(/["'`]\/assets\//);
        }
        if (base === '/wizbreach/') {
          expect(joiner).toContain('/wizbreach/assets/');
          expect(joiner).not.toContain('./assets/');
        }
        expect(joiner).not.toContain('data:audio/');
        expect(joiner).not.toMatch(/https?:\/\/[^`"']*\.wav/);

        const html = readFileSync(path.join(outDir, 'index.html'), 'utf8');
        expect(html).not.toMatch(/(?:src|href)="https?:\/\//);
        expect(html).not.toMatch(/<link[^>]+fonts/i);
        if (base === '/wizbreach/') {
          expect(html).toContain('/wizbreach/assets/');
        } else {
          expect(html).toContain('./assets/');
        }

        const script = spawnSync(
          process.execPath,
          [path.join(repoRoot, 'scripts/check-assets.mjs'), outDir],
          { cwd: repoRoot, encoding: 'utf8' },
        );
        expect(script.status, script.stderr || script.stdout).toBe(0);
        expect(script.stdout).toContain('Asset budgets OK');
      } finally {
        rmSync(parent, { recursive: true, force: true });
      }
    }
  });

  it('fails the check script when emitted audio exceeds 800 KB', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'wizbreach-overbudget-'));
    try {
      const oversized = Buffer.alloc(AUDIO_BUDGET_BYTES + 1, 0);
      writeFileSync(path.join(dir, 'huge.wav'), oversized);
      const script = spawnSync(
        process.execPath,
        [path.join(repoRoot, 'scripts/check-assets.mjs'), dir],
        { cwd: repoRoot, encoding: 'utf8' },
      );
      expect(script.status).not.toBe(0);
      expect(`${script.stdout}${script.stderr}`).toContain('budget exceeded');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
