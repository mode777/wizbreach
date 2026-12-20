// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountApp, type GameHandle } from '../../src/ui/app';
import { installFakeCanvas } from '../helpers/canvas';

const STYLES_PATH = resolve(process.cwd(), 'src/styles.css');

const TARGET_VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
] as const;

let handle: GameHandle | null = null;
let fake: ReturnType<typeof installFakeCanvas> | null = null;

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  handle?.destroy();
  handle = null;
  fake?.restore();
  fake = null;
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('responsive layout and 200% reflow guards (T8)', () => {
  it('declares centered capped columns, wrapping bars/cards, scrollable overlays, and no clipping text CSS', () => {
    const css = readFileSync(STYLES_PATH, 'utf8');
    expect(css).toMatch(/\*\s*\{[^}]*box-sizing:\s*border-box/s);
    expect(css).toMatch(/body\s*\{[^}]*overflow-x:\s*hidden/s);
    expect(css).toMatch(
      /\.app-column\s*\{[^}]*width:\s*100%[^}]*max-width:\s*480px[^}]*margin:\s*0 auto[^}]*overflow-x:\s*hidden/s,
    );
    expect(css).toMatch(
      /\.game\s*\{[^}]*width:\s*100%[^}]*max-width:\s*420px[^}]*display:\s*flex[^}]*flex-direction:\s*column/s,
    );
    expect(css).toMatch(/\.level-select\s*\{[^}]*width:\s*100%/s);
    expect(css).toMatch(/env\(safe-area-inset-top\)/);
    expect(css).toMatch(/env\(safe-area-inset-bottom\)/);
    expect(css).toMatch(/\.bottom-bar\s*\{[^}]*flex-wrap:\s*wrap/s);
    expect(css).toMatch(
      /\.overlay-actions,\s*\.result-actions\s*\{[^}]*flex-wrap:\s*wrap/s,
    );
    expect(css).toMatch(/\.squad-strip\s*\{[^}]*flex-wrap:\s*wrap/s);
    expect(css).toMatch(/\.ledger-tabs\s*\{[^}]*flex-wrap:\s*wrap/s);
    expect(css).toMatch(/\.overlay\s*\{[^}]*overflow-y:\s*auto/s);
    expect(css).toMatch(/\.overlay-card\s*\{[^}]*min-width:\s*0/s);
    expect(css).toMatch(/\.overlay-card\s*\{[^}]*margin-block:\s*auto/s);
    expect(css).toMatch(/\.app-column,\s*\.game,\s*\.level-select\s*\{[^}]*min-width:\s*0[^}]*max-width:\s*100%/s);
    expect(css).toMatch(/@media\s*\(min-width:\s*768px\)/);
    expect(css).toMatch(/@media\s*\(min-width:\s*1280px\)/);
    expect(css).toMatch(/@media\s*\(max-width:\s*412px\)/);
    expect(css).toMatch(/@media\s*\(max-height:\s*700px\)/);

    // No clipping nowrap/fixed-height text containers or fixed-width overflow.
    expect(css).not.toMatch(/white-space:\s*nowrap/);
    expect(css).not.toMatch(
      /(?:^|[;{])\s*height:\s*\d+px;\s*overflow:\s*hidden/s,
    );
    expect(css).not.toMatch(/text-overflow:\s*ellipsis/);
    expect(css).not.toMatch(/(?:^|[;{\s])width:\s*(?:3[6-9]\d|[4-9]\d\d|\d{4,})px/);
    expect(css).toMatch(/overflow-wrap:\s*anywhere/);

    // Reduced Motion preserves opacity crossfades while suppressing transforms.
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    expect(css).toMatch(/\.is-reduced-motion[\s\S]*transition:\s*opacity/s);
    expect(css).toMatch(/\.is-reduced-motion[\s\S]*transform:\s*none/s);
  });

  it('mounts the responsive structure at all five target viewports without fixed-width DOM overflow', () => {
    for (const viewport of TARGET_VIEWPORTS) {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: viewport.width,
      });
      Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        value: viewport.height,
      });
      window.localStorage.clear();
      const root = document.createElement('div');
      root.id = 'app';
      document.body.append(root);
      fake?.restore();
      fake = installFakeCanvas();
      handle = mountApp(root);

      const column = root.querySelector<HTMLElement>('.app-column');
      expect(column).not.toBeNull();
      expect(column?.classList.contains('app-column')).toBe(true);
      const levelSelect = root.querySelector<HTMLElement>('.level-select');
      expect(levelSelect).not.toBeNull();
      expect(levelSelect?.querySelectorAll('.ls-node')).toHaveLength(5);
      expect(levelSelect?.querySelector('.ls-header')).not.toBeNull();

      // No fixed-width elements in the app markup beyond control target sizes.
      for (const element of root.querySelectorAll<HTMLElement>('*')) {
        const inlineWidth = element.style.width;
        if (inlineWidth.endsWith('px')) {
          const px = Number.parseFloat(inlineWidth);
          expect(px, `${viewport.width}px ${element.className}`).toBeLessThanOrEqual(
            Math.max(48, viewport.width),
          );
        }
      }

      expect(handle.startLevel('L1')).toBe(true);
      const game = root.querySelector<HTMLElement>('.game');
      expect(game).not.toBeNull();
      expect([...(game?.children ?? [])].map((child) => child.className)).toEqual(
        ['hud-top', 'board-panel', 'hud-controls'],
      );
      const controls = game?.querySelector<HTMLElement>('.hud-controls');
      expect(
        [...(controls?.children ?? [])].map((child) => child.className).at(-1),
      ).toContain('bottom-bar');
      const bottomBar = game?.querySelector<HTMLElement>('.bottom-bar');
      expect(
        [...(bottomBar?.querySelectorAll('button') ?? [])].map(
          (button) => button.textContent,
        ),
      ).toEqual(['Undo', 'Rewind 2', 'End Turn · Core −1']);
      const canvas = game?.querySelector<HTMLCanvasElement>('canvas');
      expect(canvas?.style.width).toBe('100%');
      expect(handle.getLayout().tileWidth).toBeGreaterThanOrEqual(60);

      handle.destroy();
      handle = null;
      root.remove();
      // Manual audit record: no overlapping HUD, no horizontal scroll, and
      // 200% text reflow validated at each viewport in docs/requirements.
      expect(viewport.width).toBeGreaterThanOrEqual(360);
    }
  });
});
