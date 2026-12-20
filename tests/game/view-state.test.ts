// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseWalkthrough } from '../../src/content/walkthrough';
import { tileCenter } from '../../src/render/iso';
import type { Coord } from '../../src/rules/types';
import { mountApp, type GameHandle } from '../../src/ui/app';
import { installFakeCanvas } from '../helpers/canvas';

const STYLES_PATH = resolve(process.cwd(), 'src/styles.css');

let fake: ReturnType<typeof installFakeCanvas>;
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
let handle: GameHandle | null = null;

function query<K extends keyof HTMLElementTagNameMap>(
  root: ParentNode,
  selector: string,
): HTMLElementTagNameMap[K] {
  const element = root.querySelector<HTMLElementTagNameMap[K]>(selector);
  expect(element, `expected ${selector}`).not.toBeNull();
  if (!element) {
    throw new Error(`Missing ${selector}`);
  }
  return element;
}

function click(root: ParentNode, selector: string): void {
  const button = query<'button'>(root, selector);
  expect(button.disabled, `${selector} disabled`).toBe(false);
  button.click();
}

function assertTargets(root: ParentNode): void {
  const controls = [
    ...root.querySelectorAll<HTMLElement>('button, input'),
  ];
  expect(controls.length).toBeGreaterThan(0);
  for (const control of controls) {
    expect(
      Number.parseFloat(control.style.minWidth || '0'),
      `${control.tagName}.${control.className} minWidth`,
    ).toBeGreaterThanOrEqual(44);
    expect(
      Number.parseFloat(control.style.minHeight || '0'),
      `${control.tagName}.${control.className} minHeight`,
    ).toBeGreaterThanOrEqual(44);
    if (control.classList.contains('direction-btn')) {
      expect(Number.parseFloat(control.style.width || '0')).toBe(48);
      expect(Number.parseFloat(control.style.height || '0')).toBe(48);
    }
  }
}

function prepareCanvas(active: GameHandle): void {
  const layout = active.getLayout();
  vi.spyOn(active.canvas, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: layout.canvasWidth,
    height: layout.canvasHeight,
    right: layout.canvasWidth,
    bottom: layout.canvasHeight,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
}

function tapCanvas(
  active: GameHandle,
  root: ParentNode,
  coord: Coord,
): void {
  const layout = active.getLayout();
  const center = tileCenter(layout, coord);
  query<'canvas'>(root, 'canvas.board-canvas').dispatchEvent(
    new MouseEvent('click', {
      clientX: center.x,
      clientY: center.y,
      bubbles: true,
    }),
  );
}

function targetCoord(active: GameHandle, targetId: string): Coord {
  const state = active.store.getState();
  const enemy = state.enemies.find((item) => item.id === targetId);
  if (enemy) {
    return { x: enemy.x, y: enemy.y };
  }
  const wizard = state.wizards[targetId];
  if (wizard) {
    return { x: wizard.x, y: wizard.y };
  }
  throw new Error(`Unknown target ${targetId}`);
}

function playLevelThroughUI(
  root: HTMLElement,
  active: GameHandle,
  levelId: string,
): void {
  const parsed = parseWalkthrough(active.store.level.walkthrough);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) {
    return;
  }
  for (const action of parsed.value.actions) {
    switch (action.type) {
      case 'move':
        click(root, `.squad-chip[data-wizard="${action.wizard}"]`);
        tapCanvas(active, root, action.to);
        break;
      case 'bolt':
        click(root, `.squad-chip[data-wizard="${action.wizard}"]`);
        click(root, '[data-spell="Bolt"]');
        tapCanvas(active, root, targetCoord(active, action.target));
        break;
      case 'gale':
        click(root, `.squad-chip[data-wizard="${action.wizard}"]`);
        click(root, '[data-spell="Gale"]');
        tapCanvas(active, root, targetCoord(active, action.target));
        click(root, `.direction-btn[data-direction="${action.direction}"]`);
        break;
      case 'swap':
        click(root, `.squad-chip[data-wizard="${action.wizard}"]`);
        click(root, '[data-spell="Swap"]');
        tapCanvas(active, root, targetCoord(active, action.target));
        break;
      case 'ward':
        click(root, `.squad-chip[data-wizard="${action.wizard}"]`);
        click(root, '[data-spell="Ward"]');
        tapCanvas(active, root, action.tile);
        break;
      case 'endTurn':
        click(root, '.end-turn-btn');
        break;
    }
  }
  expect(active.store.getState().won, `${levelId} won`).toBe(true);
}

beforeEach(() => {
  fake = installFakeCanvas();
  window.localStorage.clear();
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: 360,
  });
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: 640,
  });
});

afterEach(() => {
  handle?.destroy();
  handle = null;
  fake.restore();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('360×640 view-state navigation and structure (T12)', () => {
  it('satisfies the portrait-column, no-horizontal-scroll, and target-size CSS contract', () => {
    const css = readFileSync(STYLES_PATH, 'utf8');
    expect(css).toMatch(/box-sizing:\s*border-box/);
    expect(css).toMatch(/body\s*\{[^}]*overflow-x:\s*hidden/s);
    expect(css).toMatch(
      /\.app-column\s*\{[^}]*width:\s*100%[^}]*max-width:\s*480px[^}]*overflow-x:\s*hidden/s,
    );
    expect(css).toMatch(
      /\.game\s*\{[^}]*width:\s*100%[^}]*max-width:\s*420px[^}]*display:\s*flex[^}]*flex-direction:\s*column/s,
    );
    expect(css).toMatch(
      /\.overlay-layer\s*\{[^}]*position:\s*absolute[^}]*inset:\s*0/s,
    );
    expect(css).toMatch(/\.overlay\s*\{[^}]*overflow-y:\s*auto/s);
    expect(css).toMatch(/overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.hud-controls\s*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column/s);
    expect(css).toMatch(/\.bottom-bar\s*\{[^}]*flex-wrap:\s*wrap/s);
    expect(css).not.toMatch(/height:\s*\d+px;\s*overflow:\s*hidden;[^}]*text-overflow/s);
  });

  it('reaches Level Select, Settings, Ledger, HUD, Pause, tutorial, Victory, Defeat, and Ward Secured with required components and targets', () => {
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    handle = mountApp(root);
    const active = handle;

    // ---- Level Select ----
    expect(active.getView()).toBe('levelSelect');
    const levelSelect = query<'main'>(root, '.level-select');
    expect(levelSelect.querySelector('.ls-title')?.textContent).toBe(
      'Level Select',
    );
    expect(levelSelect.querySelectorAll('.ls-node')).toHaveLength(5);
    expect(levelSelect.querySelector('.ls-stars-total')?.textContent).toBe(
      '0 / 15',
    );
    expect(levelSelect.querySelector('.ls-reward')?.textContent).toContain(
      'requires 15 / 15 stars',
    );
    const lsChildren = [...levelSelect.children].map((child) => child.className);
    expect(lsChildren[0]).toBe('ls-header');
    expect(lsChildren.at(-1)).toContain('ls-reward');
    assertTargets(root);

    // Settings opened from Level Select returns to Level Select.
    click(root, '.ls-settings-btn');
    expect(active.getView()).toBe('settings');
    const settings = query<'section'>(root, '.settings-overlay');
    expect(settings.querySelectorAll('[role="switch"]')).toHaveLength(5);
    expect(settings.querySelector('.settings-title')?.textContent).toBe(
      'Settings',
    );
    assertTargets(root);
    click(root, '.settings-close-btn');
    expect(active.getView()).toBe('levelSelect');

    // Ledger opened from Level Select returns to Level Select.
    click(root, '.ls-help-btn');
    expect(active.getView()).toBe('ledger');
    const ledger = query<'section'>(root, '.ledger-overlay');
    expect(ledger.querySelectorAll('[role="tab"]')).toHaveLength(5);
    expect(ledger.querySelector('.ledger-search-input')).not.toBeNull();
    assertTargets(root);
    click(root, '.ledger-close-btn');
    expect(active.getView()).toBe('levelSelect');

    // ---- Start L1: tutorial + HUD ----
    click(root, '.ls-node[data-level="L1"]');
    expect(active.getView()).toBe('game');
    expect(root.querySelector('.enemy-card')).not.toBeNull();
    expect(root.querySelector('.coach-mark')).not.toBeNull();
    expect(root.querySelector('.quip-bubble')).not.toBeNull();
    assertTargets(root);

    const game = query<'main'>(root, '.game');
    expect([...game.children].map((child) => child.className)).toEqual([
      'hud-top',
      'board-panel',
      'hud-controls',
    ]);
    expect(game.querySelector('.hud-title')?.textContent).toBe(
      'L1 · First Spark',
    );
    expect(game.querySelector('.hud-turn')?.textContent).toBe('Turn 1 / Par 2');
    expect(game.querySelector('.core-health')).not.toBeNull();
    expect(game.querySelector('.live-stars')).not.toBeNull();
    expect(
      game.querySelectorAll('.squad-chip'),
    ).toHaveLength(1);
    expect(game.querySelectorAll('.spell-card')).toHaveLength(2);
    const controls = query<'section'>(game, '.hud-controls');
    const controlChildren = [...controls.children].map(
      (child) => child.className,
    );
    expect(controlChildren.at(-1)).toContain('bottom-bar');
    const bottomBar = query<'div'>(controls, '.bottom-bar');
    expect(
      [...bottomBar.querySelectorAll('button')].map(
        (button) => button.textContent,
      ),
    ).toEqual(['Undo', 'Rewind 2', 'End Turn · Core −1']);
    assertTargets(game);

    // Gale direction arrows are 48×48 and all controls remain ≥44.
    prepareCanvas(active);
    click(root, '[data-spell="Gale"]');
    tapCanvas(active, root, { x: 2, y: 2 }); // M2 at B2
    const arrows = [
      ...root.querySelectorAll<HTMLButtonElement>('.direction-btn'),
    ];
    expect(arrows).toHaveLength(4);
    for (const arrow of arrows) {
      expect(arrow.style.width).toBe('48px');
      expect(arrow.style.height).toBe('48px');
    }
    assertTargets(root);
    click(root, '[data-spell="Gale"]'); // re-tap cancels targeting
    expect(root.querySelectorAll('.direction-btn')).toHaveLength(0);

    // ---- Pause and nested overlays ----
    click(root, '.hud-pause-btn');
    expect(active.getView()).toBe('pause');
    expect(root.querySelector('.pause-card')).not.toBeNull();
    assertTargets(root);
    click(root, '.pause-settings-btn');
    expect(active.getView()).toBe('settings');
    assertTargets(root);
    click(root, '.settings-close-btn');
    expect(active.getView()).toBe('pause');
    click(root, '.pause-ledger-btn');
    expect(active.getView()).toBe('ledger');
    assertTargets(root);
    click(root, '.ledger-close-btn');
    expect(active.getView()).toBe('pause');
    click(root, '.pause-resume-btn');
    expect(active.getView()).toBe('game');
    click(root, '.hud-help-btn');
    expect(active.getView()).toBe('ledger');
    click(root, '.ledger-close-btn');
    expect(active.getView()).toBe('game');

    // ---- Victory via tap-only L1 playthrough ----
    click(root, '.hud-pause-btn');
    click(root, '.pause-ledger-btn');
    click(root, '.ledger-close-btn');
    click(root, '.pause-resume-btn');
    // Enemy card/coach/quip may still be in the DOM; dismiss via buttons.
    click(root, '.enemy-card-dismiss');
    click(root, '.coach-mark-dismiss');
    click(root, '.coach-mark-dismiss');
    click(root, '.coach-mark-dismiss');
    click(root, '.coach-mark-dismiss');

    prepareCanvas(active);
    click(root, '[data-spell="Bolt"]');
    tapCanvas(active, root, { x: 4, y: 1 }); // M1 at D1
    click(root, '.end-turn-btn');
    click(root, '[data-spell="Gale"]');
    tapCanvas(active, root, { x: 3, y: 2 }); // M2 moved to C2
    click(root, '.direction-btn[data-direction="N"]');
    expect(active.getView()).toBe('victory');
    const victory = query<'section'>(root, '.victory-overlay');
    expect(victory.querySelector('.victory-card')).not.toBeNull();
    expect(victory.querySelector('.result-stars')?.textContent).toBe('★★★');
    expect(victory.querySelector('.share-string')?.textContent).toBe(
      'WIZBREACH L1 ★★★ 2 turns · Core 3/3 · 0 rewinds',
    );
    expect(victory.querySelector('.replay-btn')).not.toBeNull();
    expect(victory.querySelector('.next-btn')).not.toBeNull();
    expect(victory.querySelector('.level-select-btn')).not.toBeNull();
    assertTargets(root);

    // ---- Replay resets L1, then Defeat through End Turn taps ----
    click(root, '.replay-btn');
    expect(active.getView()).toBe('game');
    expect(active.store.getState().turn).toBe(1);
    expect(active.store.getState().coreHp).toBe(3);
    prepareCanvas(active);
    let guard = 0;
    while (active.getView() === 'game' && guard < 6) {
      click(root, '.end-turn-btn');
      guard += 1;
    }
    expect(active.getView()).toBe('defeat');
    const defeat = query<'section'>(root, '.defeat-overlay');
    expect(defeat.querySelector('.defeat-core')?.textContent).toBe('Core 0/3');
    const defeatRewind = defeat.querySelector<HTMLButtonElement>('.rewind-btn');
    expect(defeatRewind).not.toBeNull();
    expect(defeatRewind?.disabled).toBe(false);
    expect(defeatRewind?.textContent).toBe('Rewind (2)');
    expect(defeat.querySelector('.retry-btn')).not.toBeNull();
    expect(defeat.querySelector('.level-select-btn')).not.toBeNull();
    assertTargets(root);

    click(root, '.retry-btn');
    expect(active.getView()).toBe('game');
    expect(active.store.getState().turn).toBe(1);
    expect(active.store.getState().coreHp).toBe(3);

    // Pause → Level Select returns to the entry view.
    click(root, '.hud-pause-btn');
    click(root, '.pause-levels-btn');
    expect(active.getView()).toBe('levelSelect');

    // ---- L5 victory → Ward Secured ----
    for (const levelId of ['L2', 'L3', 'L4']) {
      active.session.recordWin(levelId, {
        stars: 3,
        turns: 2,
        coreHp: 3,
        coreMax: 3,
        rewinds: 0,
      });
    }
    expect(active.session.isUnlocked('L5')).toBe(true);
    click(root, '.ls-node[data-level="L5"]');
    expect(active.getView()).toBe('game');
    expect(active.store.level.id).toBe('L5');
    prepareCanvas(active);
    playLevelThroughUI(root, active, 'L5');
    expect(active.getView()).toBe('victory');
    expect(root.querySelector('.next-btn')).toBeNull();
    click(root, '.continue-btn');
    expect(active.getView()).toBe('wardSecured');
    const ward = query<'section'>(root, '.ward-secured-overlay');
    expect(ward.querySelector('.ward-secured-title')?.textContent).toBe(
      'Ward Secured',
    );
    expect(ward.querySelector('.ward-total-stars')?.textContent).toBe(
      '15 / 15',
    );
    expect(ward.querySelector('.ward-time')?.textContent).toContain('Time:');
    expect(ward.querySelector('.ward-reward')?.textContent).toContain(
      'Gilded Ward — unlocked',
    );
    assertTargets(root);
    click(root, '.level-select-btn');
    expect(active.getView()).toBe('levelSelect');

    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
