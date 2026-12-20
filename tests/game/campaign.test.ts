// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseWalkthrough } from '../../src/content/walkthrough';
import { SAVE_KEY } from '../../src/state/persist';
import { tileCenter } from '../../src/render/iso';
import type { Coord } from '../../src/rules/types';
import { mountApp, type GameHandle } from '../../src/ui/app';
import { installFakeCanvas } from '../helpers/canvas';

const LEVEL_IDS = ['L1', 'L2', 'L3', 'L4', 'L5'] as const;

let fake: ReturnType<typeof installFakeCanvas>;
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
let fetchSpy: ReturnType<typeof vi.fn>;
let storageSpies: ReturnType<typeof vi.spyOn>[];
let handle: GameHandle | null = null;

function setup(): { root: HTMLElement; handle: GameHandle } {
  const root = document.createElement('div');
  root.id = 'app';
  document.body.append(root);
  handle = mountApp(root);
  return { root, handle };
}

function mustQuery<K extends keyof HTMLElementTagNameMap>(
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
  const element = mustQuery<'button'>(root, selector);
  expect(element.disabled, `${selector} should be enabled`).toBe(false);
  element.click();
}

function prepareCanvas(active: GameHandle): void {
  const layout = active.getLayout();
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
  vi.spyOn(active.canvas, 'getBoundingClientRect').mockReturnValue(rect);
}

function tapCanvas(
  active: GameHandle,
  root: ParentNode,
  coord: Coord,
): void {
  const layout = active.getLayout();
  const center = tileCenter(layout, coord);
  const canvas = mustQuery<'canvas'>(root, 'canvas.board-canvas');
  canvas.dispatchEvent(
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

function playCanonicalThroughUI(
  root: HTMLElement,
  active: GameHandle,
  levelId: string,
): void {
  const parsed = parseWalkthrough(active.store.level.walkthrough);
  expect(parsed.ok, `walkthrough parse ${levelId}`).toBe(true);
  if (!parsed.ok) {
    return;
  }
  const dispatchSpy = vi.spyOn(active.store, 'dispatch');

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

  const dispatched = dispatchSpy.mock.calls.map(([action]) => action);
  expect(dispatched, `dispatched actions for ${levelId}`).toEqual(
    parsed.value.actions,
  );
}

beforeEach(() => {
  fake = installFakeCanvas();
  window.localStorage.clear();
  fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
  storageSpies = [
    vi.spyOn(Storage.prototype, 'getItem'),
    vi.spyOn(Storage.prototype, 'setItem'),
    vi.spyOn(Storage.prototype, 'removeItem'),
    vi.spyOn(Storage.prototype, 'clear'),
    vi.spyOn(Storage.prototype, 'key'),
  ];
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  handle?.destroy();
  handle = null;
  fake.restore();
  window.localStorage.clear();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function expectNoSideEffects(): void {
  expect(fetchSpy).not.toHaveBeenCalled();
  const [getItem, setItem, removeItem, clear, key] = storageSpies;
  for (const call of getItem?.mock.calls ?? []) {
    expect(call[0]).toBe(SAVE_KEY);
  }
  for (const call of setItem?.mock.calls ?? []) {
    expect(call[0]).toBe(SAVE_KEY);
    expect(
      new TextEncoder().encode(String(call[1])).length,
    ).toBeLessThan(50 * 1024);
    const parsed = JSON.parse(String(call[1])) as { version?: number };
    expect(parsed.version).toBe(1);
  }
  expect(removeItem).not.toHaveBeenCalled();
  expect(clear).not.toHaveBeenCalled();
  expect(key).not.toHaveBeenCalled();
  expect(consoleErrorSpy).not.toHaveBeenCalled();
}

describe('L1–L5 tap-only campaign (T11)', () => {
  it('plays all five canonical walkthroughs through tap-only UI to 15/15 and Ward Secured', () => {
    const { root, handle: active } = setup();
    expect(active.getView()).toBe('levelSelect');
    expect(active.session.totalStars).toBe(0);
    expect(active.session.isUnlocked('L1')).toBe(true);
    expect(active.session.isUnlocked('L2')).toBe(false);

    const actionTypes = new Set<string>();

    for (let index = 0; index < LEVEL_IDS.length; index += 1) {
      const levelId = LEVEL_IDS[index];
      if (!levelId) {
        continue;
      }
      if (index === 0) {
        click(root, '.ls-node[data-level="L1"]');
      } else {
        // The previous victory card's Next button loads the newly unlocked level.
        click(root, '.next-btn');
      }
      expect(active.getView(), `view for ${levelId}`).toBe('game');
      expect(active.store.level.id).toBe(levelId);
      expect(active.store.getState().turn).toBe(1);
      prepareCanvas(active);

      const state0 = active.store.getState();
      if (levelId === 'L2') {
        expect(state0.squad).toEqual(['Gust', 'Slipp']);
      } else if (levelId === 'L3' || levelId === 'L4' || levelId === 'L5') {
        expect(state0.squad).toEqual(['Gust', 'Slipp', 'Bram']);
      }
      const enemyKinds = new Set(state0.enemies.map((enemy) => enemy.kind));
      if (levelId === 'L1') {
        expect(enemyKinds.has('Mite')).toBe(true);
      } else if (levelId === 'L2') {
        expect(enemyKinds.has('Spitter')).toBe(true);
        expect(enemyKinds.has('Mite')).toBe(true);
      } else {
        expect(enemyKinds.has('Spitter')).toBe(true);
        expect(enemyKinds.has('Brute')).toBe(true);
        expect(enemyKinds.has('Mite')).toBe(true);
      }

      playCanonicalThroughUI(root, active, levelId);
      const parsedActions = parseWalkthrough(active.store.level.walkthrough);
      if (parsedActions.ok) {
        for (const action of parsedActions.value.actions) {
          actionTypes.add(action.type);
        }
      }

      const finalState = active.store.getState();
      expect(finalState.won, `${levelId} won immediately`).toBe(true);
      expect(finalState.turn).toBe(active.store.level.par);
      expect(finalState.coreHp).toBe(finalState.coreMax);
      expect(active.getView()).toBe('victory');
      expect(active.session.getBest(levelId).stars).toBe(3);
      expect(active.session.totalStars).toBe((index + 1) * 3);

      const card = root.querySelector('.victory-card');
      expect(card?.querySelector('.result-stars-text')?.textContent).toBe(
        '3 of 3',
      );
      expect(card?.querySelector('.share-string')?.textContent).toBe(
        `WIZBREACH ${levelId} ★★★ ${finalState.turn} turns · Core ${finalState.coreHp}/${finalState.coreMax} · 0 rewinds`,
      );

      if (levelId === 'L5') {
        expect(active.session.isGildedWardUnlocked()).toBe(true);
        expect(root.querySelector('.next-btn')).toBeNull();
        click(root, '.continue-btn');
        expect(active.getView()).toBe('wardSecured');
        expect(
          root.querySelector('.ward-total-stars')?.textContent,
        ).toBe('15 / 15');
        expect(root.querySelector('.ward-reward')?.textContent).toContain(
          'Gilded Ward — unlocked',
        );
        click(root, '.level-select-btn');
        expect(active.getView()).toBe('levelSelect');
        expect(root.querySelector('.ls-stars-total')?.textContent).toBe(
          '15 / 15',
        );
      } else {
        const nextId = LEVEL_IDS[index + 1];
        expect(nextId).toBeDefined();
        if (nextId) {
          expect(active.session.isUnlocked(nextId)).toBe(true);
        }
      }
    }

    expect(actionTypes).toEqual(
      new Set(['move', 'bolt', 'gale', 'swap', 'ward', 'endTurn']),
    );
    expectNoSideEffects();
  });
});
