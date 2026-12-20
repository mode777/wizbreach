// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requireLevel } from '../../src/content/levels';
import { createAnimationPlayer, type FxFrame, type FxTiming } from '../../src/render/fx';
import { tileCenter } from '../../src/render/iso';
import { applyAction } from '../../src/rules/engine';
import { createGameStore } from '../../src/state/store';
import { mountApp, type GameHandle } from '../../src/ui/app';
import { installFakeCanvas } from '../helpers/canvas';

class ManualTiming implements FxTiming {
  nowValue = 0;
  private nextHandle = 1;
  readonly callbacks = new Map<number, (timestamp: number) => void>();

  now(): number {
    return this.nowValue;
  }

  requestAnimationFrame(callback: (timestamp: number) => void): number {
    const handle = this.nextHandle;
    this.nextHandle += 1;
    this.callbacks.set(handle, callback);
    return handle;
  }

  cancelAnimationFrame(handle: number): void {
    this.callbacks.delete(handle);
  }

  advance(ms: number): void {
    this.nowValue += ms;
  }

  flush(): void {
    const pending = [...this.callbacks.entries()];
    this.callbacks.clear();
    for (const [, callback] of pending) {
      callback(this.nowValue);
    }
  }
}

let fake: ReturnType<typeof installFakeCanvas>;
let handle: GameHandle | null = null;
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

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

describe('presentation animation player (T2)', () => {
  it('replays GDD timelines with injectable timing, reports frames, and cleans up on finish/cancel', () => {
    const timing = new ManualTiming();
    const frames: FxFrame[] = [];
    const player = createAnimationPlayer({
      timing,
      onFrame: (frame) => frames.push(frame),
    });

    const timeline = player.play([
      {
        type: 'wizardMoved',
        wizard: 'Gust',
        from: { x: 3, y: 1 },
        to: { x: 4, y: 1 },
      },
    ]);
    expect(timeline.totalDurationMs).toBe(140);
    expect(player.isActive()).toBe(true);
    expect(player.getFrame().step?.effect).toBe('slide');
    expect(timing.callbacks.size).toBe(1);

    timing.advance(70);
    timing.flush();
    expect(player.isActive()).toBe(true);
    expect(player.getFrame().progress).toBeCloseTo(0.5, 1);
    expect(timing.callbacks.size).toBe(1);

    timing.advance(80);
    timing.flush();
    expect(player.isActive()).toBe(false);
    expect(player.getFrame().finished).toBe(true);
    expect(timing.callbacks.size).toBe(0);
    expect(frames.length).toBeGreaterThanOrEqual(3);

    // Cancel clears pending rAF work and marks the frame cancelled.
    player.play([
      {
        type: 'enemyMoved',
        enemyId: 'M1',
        kind: 'Mite',
        from: { x: 3, y: 2 },
        to: { x: 2, y: 2 },
      },
    ]);
    expect(player.isActive()).toBe(true);
    player.cancel();
    expect(player.isActive()).toBe(false);
    expect(player.getFrame().cancelled).toBe(true);
    expect(timing.callbacks.size).toBe(0);

    // finish() skips remaining frames without invoking rAF again.
    player.play([
      {
        type: 'enemyAttack',
        enemyId: 'M1',
        kind: 'Mite',
        damage: 1,
      },
    ]);
    player.finish();
    expect(player.isActive()).toBe(false);
    expect(player.getFrame().finished).toBe(true);
    expect(timing.callbacks.size).toBe(0);

    player.destroy();
  });

  it('toggling Reduced Motion changes an active timeline to crossfade-only immediately', () => {
    const timing = new ManualTiming();
    const player = createAnimationPlayer({ timing });
    player.play(
      [
        {
          type: 'cast',
          wizard: 'Gust',
          spell: 'Gale',
          target: 'M1',
          direction: 'N',
        },
        {
          type: 'pushStep',
          enemyId: 'M1',
          from: { x: 4, y: 1 },
          to: { x: 4, y: 2 },
        },
      ],
      { enemyPhase: false },
    );
    expect(player.getFrame().steps.some((step) => step.translate !== null)).toBe(
      true,
    );
    expect(player.getTimeline().reducedMotion).toBe(false);
    player.setReducedMotion(true);
    expect(player.getTimeline().reducedMotion).toBe(true);
    expect(player.getFrame().reducedMotion).toBe(true);
    for (const step of player.getFrame().steps) {
      expect(step.effect).toBe('crossfade');
      expect(step.translate).toBeNull();
      expect(step.shakePx).toBe(0);
      expect(step.nudgePx).toBe(0);
    }
    player.destroy();
  });
});

describe('non-gating app animation wiring (T2)', () => {
  function mountWithTiming(): { root: HTMLElement; active: GameHandle; timing: ManualTiming } {
    const timing = new ManualTiming();
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    handle = mountApp(root, { timing });
    return { root, active: handle, timing };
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

  function tapCanvasTile(
    active: GameHandle,
    coord: { readonly x: number; readonly y: number },
  ): void {
    const center = tileCenter(active.getLayout(), coord);
    active.canvas.dispatchEvent(
      new MouseEvent('click', {
        clientX: center.x,
        clientY: center.y,
        bubbles: true,
      }),
    );
  }

  it('resolves store/controller state immediately while animation replays, and input still resolves', () => {
    const { active } = mountWithTiming();
    expect(active.startLevel('L1')).toBe(true);
    const initial = active.store.getState();
    expect(initial.wizards.Gust).toMatchObject({ x: 3, y: 1 });

    expect(active.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    expect(active.store.getState().wizards.Gust).toMatchObject({
      x: 2,
      y: 1,
      moved: true,
    });
    expect(active.fx.isActive()).toBe(true);
    expect(active.fx.isEnemyPhase()).toBe(false);
    expect(active.fx.getFrame().step?.event).toBe('move');

    // Input is never gated: the next action resolves while animation is live.
    expect(active.controller.selectSpell('Bolt')).toBe(true);
    expect(active.controller.tapTile({ x: 4, y: 1 })).toBe(true);
    expect(active.store.getState().enemies.map((enemy) => enemy.id)).toEqual([
      'M2',
      'M3',
    ]);
    expect(active.fx.isActive()).toBe(true);
    expect(active.fx.getFrame().step?.event).toBe('bolt');
  });

  it('tapping during enemy phase finishes playback without dispatching or changing state', () => {
    const { active, root } = mountWithTiming();
    active.startLevel('L1');
    expect(active.controller.endTurn()?.ok).toBe(true);
    expect(active.store.getState().turn).toBe(2);
    expect(active.fx.isActive()).toBe(true);
    expect(active.fx.isEnemyPhase()).toBe(true);

    const before = active.store.getState();
    const dispatchSpy = vi.spyOn(active.store, 'dispatch');
    const canvas = root.querySelector<HTMLCanvasElement>('canvas.board-canvas');
    expect(canvas).not.toBeNull();
    canvas?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(active.fx.isActive()).toBe(false);
    expect(active.store.getState()).toBe(before);
    expect(dispatchSpy).not.toHaveBeenCalled();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('cancels stale animations on Undo, Rewind, overlay open, and destroy', () => {
    const { active } = mountWithTiming();
    active.startLevel('L1');

    expect(active.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    expect(active.fx.isActive()).toBe(true);
    expect(active.controller.undo()).toBe(true);
    expect(active.fx.isActive()).toBe(false);

    expect(active.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    expect(active.fx.isActive()).toBe(true);
    expect(active.openLedger()).toBe(true);
    expect(active.fx.isActive()).toBe(false);
    expect(active.closeOverlay()).toBe(true);

    expect(active.controller.selectSpell('Bolt')).toBe(true);
    expect(active.controller.tapTile({ x: 4, y: 1 })).toBe(true);
    expect(active.fx.isActive()).toBe(true);
    expect(active.controller.endTurn()?.ok).toBe(true);
    expect(active.fx.isActive()).toBe(true);
    expect(active.controller.rewind()).toBe(true);
    expect(active.fx.isActive()).toBe(false);

    expect(active.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    expect(active.fx.isActive()).toBe(true);
    const fxRef = active.fx;
    active.destroy();
    handle = null;
    expect(fxRef.isActive()).toBe(false);
  });

  it('applies reduced-motion toggles to the active animation immediately', () => {
    const { active } = mountWithTiming();
    active.startLevel('L1');
    active.controller.tapTile({ x: 2, y: 1 });
    expect(active.fx.isActive()).toBe(true);
    expect(active.fx.getTimeline().reducedMotion).toBe(false);

    active.session.setSetting('reducedMotion', true);
    expect(active.fx.isActive()).toBe(true);
    expect(active.fx.getTimeline().reducedMotion).toBe(true);
    for (const step of active.fx.getFrame().steps) {
      expect(step.effect).toBe('crossfade');
      expect(step.translate).toBeNull();
    }
    expect(active.root.classList.contains('is-reduced-motion')).toBe(true);
  });

  it('plays the 80 ms selection timeline for HUD and board-tap wizard selection', () => {
    const { active, root } = mountWithTiming();
    active.session.recordWin('L1', {
      stars: 3,
      turns: 2,
      coreHp: 3,
      coreMax: 3,
    });
    expect(active.startLevel('L2')).toBe(true);

    const slippChip = root.querySelector<HTMLButtonElement>(
      '.squad-chip[data-wizard="Slipp"]',
    );
    expect(slippChip).not.toBeNull();
    slippChip?.click();
    expect(active.controller.getState().selectedWizard).toBe('Slipp');
    expect(active.fx.isActive()).toBe(true);
    expect(active.fx.isEnemyPhase()).toBe(false);
    expect(active.fx.getFrame().steps).toHaveLength(1);
    expect(active.fx.getFrame().step).toMatchObject({
      event: 'select',
      durationMs: 80,
      liftPx: 6,
    });

    // A board tap that changes selection replays the same 80 ms timeline.
    prepareCanvas(active);
    const gust = active.store.getState().wizards.Gust;
    expect(gust).toBeDefined();
    tapCanvasTile(active, { x: gust?.x ?? 0, y: gust?.y ?? 0 });
    expect(active.controller.getState().selectedWizard).toBe('Gust');
    expect(active.fx.isActive()).toBe(true);
    expect(active.fx.getFrame().step).toMatchObject({
      event: 'select',
      durationMs: 80,
      unitId: 'Gust',
    });
  });

  it('emits select SFX and haptic when a board tap changes wizard selection', () => {
    const timing = new ManualTiming();
    const vibrate = vi.fn(() => true);
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    handle = mountApp(root, { timing, hapticsOptions: { vibrate } });
    const active = handle;
    const playSfxSpy = vi.spyOn(active.audio, 'playSfx');
    active.session.recordWin('L1', {
      stars: 3,
      turns: 2,
      coreHp: 3,
      coreMax: 3,
    });
    expect(active.startLevel('L2')).toBe(true);

    prepareCanvas(active);
    const slipp = active.store.getState().wizards.Slipp;
    expect(slipp).toBeDefined();
    tapCanvasTile(active, { x: slipp?.x ?? 0, y: slipp?.y ?? 0 });

    expect(active.controller.getState().selectedWizard).toBe('Slipp');
    expect(playSfxSpy.mock.calls).toContainEqual(['uiSelect']);
    expect(vibrate).toHaveBeenCalledWith(10);
  });
});

describe('store resolution matches animation input (T2)', () => {
  it('uses the resolved state as the source of truth for playback options', () => {
    const store = createGameStore(requireLevel('L1'));
    const before = store.getState();
    const result = applyAction(before, { type: 'endTurn' });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const timing = new ManualTiming();
    const player = createAnimationPlayer({ timing });
    const timeline = player.play(result.events, {
      previousState: before,
      nextState: result.state,
      enemyPhase: true,
    });
    expect(timeline.totalDurationMs).toBeGreaterThan(0);
    expect(player.getFrame().previousState).toBe(before);
    expect(player.getFrame().nextState).toBe(result.state);
    expect(player.getFrame().enemyPhase).toBe(true);
    player.destroy();
  });
});
