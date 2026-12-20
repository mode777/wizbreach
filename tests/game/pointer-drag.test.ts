// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tileCenter } from '../../src/render/iso';
import type { Coord } from '../../src/rules/types';
import { mountApp, type GameHandle } from '../../src/ui/app';
import { installFakeCanvas } from '../helpers/canvas';

let fake: ReturnType<typeof installFakeCanvas>;
let handle: GameHandle | null = null;
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

interface PointerInit {
  readonly clientX: number;
  readonly clientY: number;
  readonly pointerId?: number;
  readonly button?: number;
  readonly isPrimary?: boolean;
}

function dispatchPointer(
  target: EventTarget,
  type: string,
  init: PointerInit,
): void {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: init.clientX,
    clientY: init.clientY,
    button: init.button ?? 0,
  });
  Object.defineProperty(event, 'pointerId', {
    value: init.pointerId ?? 1,
  });
  Object.defineProperty(event, 'isPrimary', {
    value: init.isPrimary ?? true,
  });
  target.dispatchEvent(event);
}

function click(root: ParentNode, selector: string): void {
  const button = root.querySelector<HTMLButtonElement>(selector);
  expect(button, `expected ${selector}`).not.toBeNull();
  button?.click();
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

function tapTile(active: GameHandle, root: ParentNode, coord: Coord): void {
  const layout = active.getLayout();
  const center = tileCenter(layout, coord);
  const canvas = root.querySelector<HTMLCanvasElement>('canvas.board-canvas');
  expect(canvas).not.toBeNull();
  canvas?.dispatchEvent(
    new MouseEvent('click', {
      clientX: center.x,
      clientY: center.y,
      bubbles: true,
    }),
  );
}

/** Enter L1, Bolt M1, End Turn, and select Gale so M2 is a legal drag target. */
function prepareL1GaleTarget(active: GameHandle, root: HTMLElement): Coord {
  click(root, '.ls-node[data-level="L1"]');
  expect(active.getView()).toBe('game');
  prepareCanvas(active);
  click(root, '[data-spell="Bolt"]');
  tapTile(active, root, { x: 4, y: 1 });
  click(root, '.end-turn-btn');
  click(root, '[data-spell="Gale"]');
  const target = active.store.getState().enemies.find(
    (enemy) => enemy.id === 'M2',
  );
  expect(target, 'M2 should still be alive after Bolt + End Turn').toBeDefined();
  return { x: target?.x ?? 0, y: target?.y ?? 0 };
}

function installCaptureSpies(active: GameHandle): {
  setPointerCapture: ReturnType<typeof vi.fn>;
  releasePointerCapture: ReturnType<typeof vi.fn>;
} {
  const setPointerCapture = vi.fn();
  const releasePointerCapture = vi.fn();
  Object.defineProperty(active.canvas, 'setPointerCapture', {
    configurable: true,
    value: setPointerCapture,
  });
  Object.defineProperty(active.canvas, 'releasePointerCapture', {
    configurable: true,
    value: releasePointerCapture,
  });
  return { setPointerCapture, releasePointerCapture };
}

beforeEach(() => {
  fake = installFakeCanvas();
  window.localStorage.clear();
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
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

describe('app-level Gale pointer drag (AC4)', () => {
  it('commits a drag released over a direction button outside the canvas', () => {
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    handle = mountApp(root);
    const active = handle;
    const target = prepareL1GaleTarget(active, root);
    const layout = active.getLayout();
    const { setPointerCapture, releasePointerCapture } =
      installCaptureSpies(active);
    const dispatchSpy = vi.spyOn(active.store, 'dispatch');

    const start = tileCenter(layout, target);
    const north = tileCenter(layout, { x: target.x, y: target.y + 1 });

    dispatchPointer(active.canvas, 'pointerdown', {
      clientX: start.x,
      clientY: start.y,
      pointerId: 7,
    });
    expect(setPointerCapture).toHaveBeenCalledWith(7);
    expect(active.controller.getState().galeDrag.active).toBe(true);
    expect(active.canvas.classList.contains('is-dragging')).toBe(true);

    const moveButton = root.querySelector<HTMLButtonElement>(
      '.direction-btn[data-direction="N"]',
    );
    expect(moveButton).not.toBeNull();
    if (!moveButton) {
      return;
    }
    dispatchPointer(moveButton, 'pointermove', {
      clientX: north.x,
      clientY: north.y,
      pointerId: 7,
    });
    expect(active.controller.getViewModel().galeTrajectory).not.toBeNull();

    // The render after the direction update replaced the overlay buttons.
    const releaseButton = root.querySelector<HTMLButtonElement>(
      '.direction-btn[data-direction="N"]',
    );
    expect(releaseButton).not.toBeNull();
    if (!releaseButton) {
      return;
    }
    dispatchPointer(releaseButton, 'pointerup', {
      clientX: north.x,
      clientY: north.y,
      pointerId: 7,
    });

    expect(releasePointerCapture).toHaveBeenCalledWith(7);
    expect(active.canvas.classList.contains('is-dragging')).toBe(false);
    expect(active.controller.getState().galeDrag.active).toBe(false);
    expect(active.store.getState().won).toBe(true);
    expect(dispatchSpy).toHaveBeenCalledWith({
      type: 'gale',
      wizard: 'Gust',
      target: 'M2',
      direction: 'N',
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('cancels when dragged back to the target tile and released outside the canvas', () => {
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    handle = mountApp(root);
    const active = handle;
    const target = prepareL1GaleTarget(active, root);
    const layout = active.getLayout();
    installCaptureSpies(active);
    const dispatchSpy = vi.spyOn(active.store, 'dispatch');

    const center = tileCenter(layout, target);
    const north = tileCenter(layout, { x: target.x, y: target.y + 1 });

    dispatchPointer(active.canvas, 'pointerdown', {
      clientX: center.x,
      clientY: center.y,
      pointerId: 3,
    });
    expect(active.controller.getState().galeDrag.active).toBe(true);

    dispatchPointer(document.body, 'pointermove', {
      clientX: north.x,
      clientY: north.y,
      pointerId: 3,
    });
    expect(active.controller.getViewModel().galeTrajectory).not.toBeNull();

    dispatchPointer(document.body, 'pointermove', {
      clientX: center.x,
      clientY: center.y,
      pointerId: 3,
    });
    expect(active.controller.getViewModel().galeTrajectory).toBeNull();

    dispatchPointer(document.body, 'pointerup', {
      clientX: center.x,
      clientY: center.y,
      pointerId: 3,
    });
    expect(active.controller.getState().galeDrag.active).toBe(false);
    expect(active.controller.getState().targeting).toBeNull();
    expect(active.store.getState().won).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('ignores non-matching pointer ids and cancels on lost pointer capture', () => {
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    handle = mountApp(root);
    const active = handle;
    const target = prepareL1GaleTarget(active, root);
    const layout = active.getLayout();
    installCaptureSpies(active);
    const dispatchSpy = vi.spyOn(active.store, 'dispatch');

    const center = tileCenter(layout, target);
    const north = tileCenter(layout, { x: target.x, y: target.y + 1 });

    // Secondary button and non-primary pointers never start a drag.
    dispatchPointer(active.canvas, 'pointerdown', {
      clientX: center.x,
      clientY: center.y,
      pointerId: 7,
      button: 2,
    });
    expect(active.controller.getState().galeDrag.active).toBe(false);
    dispatchPointer(active.canvas, 'pointerdown', {
      clientX: center.x,
      clientY: center.y,
      pointerId: 7,
      isPrimary: false,
    });
    expect(active.controller.getState().galeDrag.active).toBe(false);

    dispatchPointer(active.canvas, 'pointerdown', {
      clientX: center.x,
      clientY: center.y,
      pointerId: 7,
    });
    expect(active.controller.getState().galeDrag.active).toBe(true);

    const directionButton = root.querySelector<HTMLButtonElement>(
      '.direction-btn[data-direction="N"]',
    );
    expect(directionButton).not.toBeNull();
    if (!directionButton) {
      return;
    }
    // A pointerup from another pointer id must not end this drag.
    dispatchPointer(directionButton, 'pointerup', {
      clientX: north.x,
      clientY: north.y,
      pointerId: 9,
    });
    expect(active.controller.getState().galeDrag.active).toBe(true);

    const lost = new Event('lostpointercapture', { bubbles: true });
    Object.defineProperty(lost, 'pointerId', { value: 7 });
    active.canvas.dispatchEvent(lost);

    expect(active.controller.getState().galeDrag.active).toBe(false);
    expect(active.controller.getState().targeting).toBeNull();
    expect(active.canvas.classList.contains('is-dragging')).toBe(false);
    expect(active.store.getState().won).toBe(false);
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
