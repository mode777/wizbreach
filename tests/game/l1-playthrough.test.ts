// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountGame } from '../../src/main';
import { SAVE_KEY } from '../../src/state/persist';
import { tileCenter } from '../../src/render/iso';
import { evaluateStars } from '../../src/rules/stars';
import type { Coord } from '../../src/rules/types';

function createFakeContext(): CanvasRenderingContext2D {
  const calls: Record<string, ReturnType<typeof vi.fn>> = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    setLineDash: vi.fn(),
  };
  const ctx = {
    ...calls,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
  };
  (ctx as unknown as { __calls: Record<string, ReturnType<typeof vi.fn>> }).__calls =
    calls;
  return ctx as unknown as CanvasRenderingContext2D;
}

function contextCalls(
  ctx: CanvasRenderingContext2D,
): Record<string, ReturnType<typeof vi.fn>> {
  return (
    ctx as unknown as { __calls: Record<string, ReturnType<typeof vi.fn>> }
  ).__calls;
}

const originalGetContext = HTMLCanvasElement.prototype.getContext;

describe('L1 tap-only playthrough (T5)', () => {
  let fakeCtx: CanvasRenderingContext2D;
  let fetchSpy: ReturnType<typeof vi.fn>;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
  let storageSpies: ReturnType<typeof vi.spyOn>[];

  beforeEach(() => {
    fakeCtx = createFakeContext();
    HTMLCanvasElement.prototype.getContext = vi.fn(
      () => fakeCtx,
    ) as unknown as HTMLCanvasElement['getContext'];

    fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    window.localStorage.clear();
    storageSpies = [
      vi.spyOn(Storage.prototype, 'getItem'),
      vi.spyOn(Storage.prototype, 'setItem'),
      vi.spyOn(Storage.prototype, 'removeItem'),
      vi.spyOn(Storage.prototype, 'clear'),
      vi.spyOn(Storage.prototype, 'key'),
    ];
    consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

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
    document.body.replaceChildren();
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    window.localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function expectOnlySaveStorage(): void {
    const [getItem, setItem, removeItem, clear, key] = storageSpies;
    for (const call of getItem?.mock.calls ?? []) {
      expect(call[0]).toBe(SAVE_KEY);
    }
    for (const call of setItem?.mock.calls ?? []) {
      expect(call[0]).toBe(SAVE_KEY);
      expect(
        new TextEncoder().encode(String(call[1])).length,
      ).toBeLessThan(50 * 1024);
    }
    expect(removeItem).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
    expect(key).not.toHaveBeenCalled();
  }

  it('launches Level Select, enters L1, and completes the reference line with immediate 3★ victory', () => {
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);

    const handle = mountGame(root);
    expect(handle.getView()).toBe('levelSelect');
    expect(root.textContent).toContain('Level Select');
    expect(root.textContent).toContain('First Spark');
    expect(root.textContent).toContain('Twin Lanes');
    expect(root.textContent).toContain('requires 15 / 15 stars');
    expect(fetchSpy).not.toHaveBeenCalled();
    expectOnlySaveStorage();
    expect(consoleErrorSpy).not.toHaveBeenCalled();

    const l1Node = root.querySelector<HTMLButtonElement>(
      '.ls-node[data-level="L1"]',
    );
    expect(l1Node).not.toBeNull();
    expect(l1Node?.disabled).toBe(false);
    l1Node?.click();
    expect(handle.getView()).toBe('game');

    const dispatchSpy = vi.spyOn(handle.store, 'dispatch');
    const layout = handle.getLayout();
    const initialClearCount =
      contextCalls(fakeCtx).clearRect?.mock.calls.length ?? 0;

    // L1 mounted with board renderer, zero side effects.
    expect(handle.store.level.id).toBe('L1');
    expect(handle.store.getState().turn).toBe(1);
    expect(layout.boardWidth).toBeGreaterThanOrEqual(360 * 0.92);
    expect(layout.tileWidth).toBeGreaterThanOrEqual(60);
    expect(root.textContent).toContain('L1 · First Spark');
    expect(root.textContent).toContain('Turn 1 / Par 2');
    expect(root.textContent).toContain('Core 3/3');
    const launchCalls = contextCalls(fakeCtx);
    expect(launchCalls.clearRect?.mock.calls.length ?? 0).toBeGreaterThan(0);
    expect(launchCalls.fill?.mock.calls.length ?? 0).toBeGreaterThan(0);
    expect(launchCalls.stroke?.mock.calls.length ?? 0).toBeGreaterThan(0);
    expect(launchCalls.fillRect?.mock.calls.length ?? 0).toBeGreaterThan(0);
    // Entity silhouettes/shadows and selection ring draw with arcs/ellipses.
    expect(launchCalls.ellipse?.mock.calls.length ?? 0).toBeGreaterThan(0);
    // Three one-HP Mites each draw a 2.4px-radius HP pip.
    const hpPips = (launchCalls.arc?.mock.calls ?? []).filter(
      (args) => Number(args[2]) === 2.4,
    );
    expect(hpPips.length).toBeGreaterThanOrEqual(3);
    // Intent overlay badges draw text such as the M3 move preview.
    const badgeTexts = (launchCalls.fillText?.mock.calls ?? []).map((args) =>
      String(args[0]),
    );
    expect(badgeTexts).toContain('→ C3');
    expect(fetchSpy).not.toHaveBeenCalled();
    expectOnlySaveStorage();
    expect(consoleErrorSpy).not.toHaveBeenCalled();

    // Board taps go through the canvas click -> iso picking -> controller path.
    const rect = {
      left: 0,
      top: 0,
      width: layout.canvasWidth,
      height: layout.canvasHeight,
      right: layout.canvasWidth,
      bottom: layout.canvasHeight,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect;
    vi.spyOn(handle.canvas, 'getBoundingClientRect').mockReturnValue(rect);
    const tapCanvas = (coord: Coord) => {
      const center = tileCenter(layout, coord);
      handle.canvas.dispatchEvent(
        new MouseEvent('click', {
          clientX: center.x,
          clientY: center.y,
          bubbles: true,
        }),
      );
    };
    const clickDom = (selector: string) => {
      const element = root.querySelector<HTMLButtonElement>(selector);
      expect(element, `expected control ${selector}`).not.toBeNull();
      element?.click();
    };

    // Tap squad chip (selection), Bolt, then M1.
    clickDom('button.squad-chip[data-wizard="Gust"]');
    clickDom('[data-spell="Bolt"]');
    expect(root.querySelector('[data-spell="Bolt"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    tapCanvas({ x: 4, y: 1 });
    expect(handle.store.getState().enemies.map((enemy) => enemy.id)).toEqual([
      'M2',
      'M3',
    ]);
    expect(root.querySelector('.end-turn-btn')?.textContent).toBe(
      'End Turn · Core −0 (Safe)',
    );
    expect(root.querySelectorAll('.intent-list li')).toHaveLength(2);

    // End Turn.
    clickDom('.end-turn-btn');
    expect(handle.store.getState().turn).toBe(2);
    expect(handle.store.getState().coreHp).toBe(3);
    expect(root.querySelector('.hud-turn')?.textContent).toBe(
      'Turn 2 / Par 2',
    );
    expect(
      [...root.querySelectorAll('.intent-list li')].map(
        (item) => item.textContent,
      ),
    ).toEqual(['1. M3 MOVE → D3', '2. M2 MOVE → D2']);

    // Gale target M2, then choose N by tap.
    clickDom('[data-spell="Gale"]');
    tapCanvas({ x: 3, y: 2 });
    const directionButtons = [
      ...root.querySelectorAll<HTMLButtonElement>('.direction-btn'),
    ];
    expect(directionButtons).toHaveLength(4);
    expect(handle.store.getState().won).toBe(false);
    expect(
      handle.store
        .getState()
        .enemies.map((enemy) => enemy.id),
    ).toEqual(['M2', 'M3']);

    clickDom('.direction-btn[data-direction="N"]');

    // Victory is immediate: no End Turn after the Gale cast.
    const state = handle.store.getState();
    expect(state.won).toBe(true);
    expect(state.lost).toBe(false);
    expect(state.turn).toBe(2);
    expect(state.coreHp).toBe(3);
    expect(evaluateStars(state, handle.store.level.par).stars).toBe(3);
    const calls = handle.store.getLastEvents();
    expect(calls.length).toBeGreaterThan(0);

    const dispatchActions = dispatchSpy.mock.calls.map(
      ([action]) => action.type,
    );
    expect(dispatchActions).toEqual(['bolt', 'endTurn', 'gale']);

    const card = root.querySelector('.victory-card');
    expect(card?.hasAttribute('hidden')).toBe(false);
    expect(card?.textContent).toContain('Victory');
    expect(card?.textContent).toContain('★★★');
    expect(card?.textContent).toContain('3 of 3');
    expect(card?.textContent).toContain('Turns: 2 / Par 2');
    expect(card?.textContent).toContain('Core 3/3');

    // Further DOM/controller taps are locked and do not dispatch.
    const callsBeforeLocked = dispatchSpy.mock.calls.length;
    clickDom('.end-turn-btn');
    clickDom('[data-spell="Bolt"]');
    handle.controller.selectSpell('Gale');
    handle.controller.tapTile({ x: 1, y: 1 });
    expect(handle.store.getState()).toBe(state);
    expect(dispatchSpy.mock.calls.length).toBe(callsBeforeLocked);

    // Final zero-side-effect and renderer checks across the whole playthrough.
    expect(
      contextCalls(fakeCtx).clearRect?.mock.calls.length ?? 0,
    ).toBeGreaterThan(initialClearCount);
    expect(fetchSpy).not.toHaveBeenCalled();
    expectOnlySaveStorage();
    expect(consoleErrorSpy).not.toHaveBeenCalled();

    handle.destroy();
  });
});
