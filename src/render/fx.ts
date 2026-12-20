import type { Coord, GameEvent, GameState } from '../rules/types';
import { tileCenter, type IsoLayout } from './iso';
import {
  buildMotionTimeline,
  selectionMotion,
  type MotionStep,
  type MotionTimeline,
} from './motion';

/**
 * Canvas2D presentation playback for committed rules events.
 *
 * The store resolves immediately; this player only replays the GDD §6.3
 * timeline over the already-resolved state. It never dispatches actions or
 * mutates state. Timings are injectable so tests can drive frames without
 * real timers.
 */

export interface FxTiming {
  now(): number;
  requestAnimationFrame(callback: (timestamp: number) => void): number;
  cancelAnimationFrame(handle: number): void;
}

/** Looser timing shape accepted for injectable test harnesses. */
export interface FxTimingInput {
  readonly now?: () => number;
  readonly requestAnimationFrame?: (callback: (timestamp: number) => void) => number;
  readonly cancelAnimationFrame?: (handle: number) => void;
  readonly raf?: (callback: (timestamp: number) => void) => number;
  readonly cancel?: (handle: number) => void;
}

function normalizeTiming(
  timing: FxTiming | FxTimingInput | null | undefined,
): FxTiming | null {
  if (timing === undefined) {
    return createDefaultFxTiming();
  }
  if (timing === null) {
    return null;
  }
  const source = timing as FxTimingInput;
  const now =
    typeof source.now === 'function'
      ? () => source.now!()
      : () => Date.now();
  const raf =
    typeof source.requestAnimationFrame === 'function'
      ? source.requestAnimationFrame.bind(timing)
      : source.raf;
  const cancel =
    typeof source.cancelAnimationFrame === 'function'
      ? source.cancelAnimationFrame.bind(timing)
      : source.cancel;
  if (typeof raf !== 'function' || typeof cancel !== 'function') {
    return null;
  }
  return {
    now,
    requestAnimationFrame: (callback) => raf(callback),
    cancelAnimationFrame: (handle) => cancel(handle),
  };
}

export function createDefaultFxTiming(): FxTiming | null {
  if (typeof globalThis === 'undefined') {
    return null;
  }
  const scope = globalThis as unknown as Partial<FxTiming>;
  if (
    typeof scope.requestAnimationFrame !== 'function' ||
    typeof scope.cancelAnimationFrame !== 'function'
  ) {
    return null;
  }
  return {
    now: () => Date.now(),
    requestAnimationFrame: (callback) =>
      scope.requestAnimationFrame!(callback),
    cancelAnimationFrame: (handle) =>
      scope.cancelAnimationFrame!(handle),
  };
}

export interface FxFrame {
  readonly active: boolean;
  readonly finished: boolean;
  readonly cancelled: boolean;
  readonly elapsedMs: number;
  readonly totalMs: number;
  readonly progress: number;
  readonly stepIndex: number;
  readonly step: MotionStep | null;
  readonly steps: readonly MotionStep[];
  readonly reducedMotion: boolean;
  readonly enemyPhase: boolean;
  readonly previousState: GameState | null;
  readonly nextState: GameState | null;
  readonly events: readonly GameEvent[];
  readonly visualOffset: { readonly x: number; readonly y: number };
}

export interface AnimationPlaybackOptions {
  readonly previousState?: GameState | null;
  readonly nextState?: GameState | null;
  readonly previous?: GameState | null;
  readonly next?: GameState | null;
  readonly enemyPhase?: boolean;
  readonly reducedMotion?: boolean;
}

export interface SelectionPlaybackOptions {
  readonly unitId?: string | null;
  readonly coord?: Coord | null;
}

export interface AnimationPlayerOptions {
  readonly timing?: FxTiming | FxTimingInput | null;
  readonly onFrame?: (frame: FxFrame) => void;
  readonly reducedMotion?: boolean;
}

export interface AnimationPlayer {
  readonly active: boolean;
  readonly reducedMotion: boolean;
  isActive(): boolean;
  isEnemyPhase(): boolean;
  getTimeline(): MotionTimeline;
  getFrame(): FxFrame;
  play(
    events: readonly GameEvent[],
    options?: AnimationPlaybackOptions,
  ): MotionTimeline;
  playSelection(options?: SelectionPlaybackOptions): MotionTimeline;
  cancel(): void;
  finish(): void;
  setReducedMotion(enabled: boolean): void;
  destroy(): void;
}

const EMPTY_TIMELINE: MotionTimeline = {
  steps: [],
  reducedMotion: false,
  totalDurationMs: 0,
  maxStepMs: 0,
};

function stepAtElapsed(
  steps: readonly MotionStep[],
  elapsedMs: number,
): { index: number; step: MotionStep | null; stepProgress: number } {
  if (steps.length === 0) {
    return { index: -1, step: null, stepProgress: 0 };
  }
  let cursor = 0;
  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];
    if (!step) {
      continue;
    }
    if (elapsedMs < cursor + step.durationMs) {
      return {
        index,
        step,
        stepProgress: Math.min(
          1,
          Math.max(0, (elapsedMs - cursor) / Math.max(1, step.durationMs)),
        ),
      };
    }
    cursor += step.durationMs;
  }
  return {
    index: steps.length - 1,
    step: steps[steps.length - 1] ?? null,
    stepProgress: 1,
  };
}

export function createAnimationPlayer(
  options: AnimationPlayerOptions = {},
): AnimationPlayer {
  const timing = normalizeTiming(options.timing);
  let reducedMotion = options.reducedMotion === true;
  let active = false;
  let finished = false;
  let cancelled = false;
  let elapsedMs = 0;
  let startedAt = 0;
  let rafHandle: number | null = null;
  let sourceEvents: readonly GameEvent[] = [];
  let playbackOptions: AnimationPlaybackOptions = {};
  let timeline: MotionTimeline = { ...EMPTY_TIMELINE, reducedMotion };
  let enemyPhase = false;

  const visualOffsetFor = (step: MotionStep | null): { x: number; y: number } => {
    if (!step || reducedMotion || step.crossfadeOnly) {
      return { x: 0, y: 0 };
    }
    if (step.shakePx <= 0) {
      return { x: 0, y: 0 };
    }
    const phase = Math.sin(elapsedMs / 18);
    return { x: phase * step.shakePx, y: Math.cos(elapsedMs / 15) * step.shakePx * 0.6 };
  };

  const buildFrame = (
    extra: Partial<Pick<FxFrame, 'active' | 'finished' | 'cancelled'>> = {},
  ): FxFrame => {
    const totalMs = timeline.totalDurationMs;
    const progress = totalMs > 0 ? Math.min(1, elapsedMs / totalMs) : 1;
    const { index, step } = stepAtElapsed(timeline.steps, elapsedMs);
    return {
      active: extra.active ?? active,
      finished: extra.finished ?? finished,
      cancelled: extra.cancelled ?? cancelled,
      elapsedMs,
      totalMs,
      progress,
      stepIndex: index,
      step,
      steps: timeline.steps,
      reducedMotion,
      enemyPhase,
      previousState:
        playbackOptions.previousState ?? playbackOptions.previous ?? null,
      nextState: playbackOptions.nextState ?? playbackOptions.next ?? null,
      events: sourceEvents,
      visualOffset: visualOffsetFor(step),
    };
  };

  const emit = (extra?: Partial<Pick<FxFrame, 'active' | 'finished' | 'cancelled'>>): void => {
    options.onFrame?.(buildFrame(extra));
  };

  const clearRaf = (): void => {
    if (rafHandle !== null && timing) {
      try {
        timing.cancelAnimationFrame(rafHandle);
      } catch {
        // Ignore cancel failures from mocks.
      }
      rafHandle = null;
    }
  };

  const schedule = (): void => {
    if (!timing || !active || rafHandle !== null) {
      return;
    }
    try {
      rafHandle = timing.requestAnimationFrame(() => {
        rafHandle = null;
        tick();
      });
    } catch {
      rafHandle = null;
      finishInternal();
    }
  };

  const startPlayback = (
    nextTimeline: MotionTimeline,
    events: readonly GameEvent[],
    playback: AnimationPlaybackOptions,
    nextEnemyPhase: boolean,
  ): MotionTimeline => {
    clearRaf();
    sourceEvents = [...events];
    playbackOptions = { ...playback };
    enemyPhase = nextEnemyPhase;
    timeline = nextTimeline;
    elapsedMs = 0;
    finished = false;
    cancelled = false;
    if (timeline.steps.length === 0) {
      active = false;
      finished = true;
      emit({ active: false, finished: true, cancelled: false });
      return timeline;
    }
    active = true;
    if (!timing) {
      // No rAF available (for example jsdom/node): resolve immediately without
      // gating state or input.
      elapsedMs = timeline.totalDurationMs;
      active = false;
      finished = true;
      emit({ active: false, finished: true, cancelled: false });
      return timeline;
    }
    startedAt = timing.now();
    emit({ active: true, finished: false, cancelled: false });
    schedule();
    return timeline;
  };

  const play = (
    events: readonly GameEvent[],
    playback: AnimationPlaybackOptions = {},
  ): MotionTimeline => {
    if (playback.reducedMotion !== undefined) {
      reducedMotion = playback.reducedMotion === true;
    }
    const nextEnemyPhase =
      playback.enemyPhase === true ||
      events.some(
        (event) =>
          event.type === 'enemyMoved' ||
          event.type === 'enemyAttack' ||
          event.type === 'enemySpit' ||
          event.type === 'enemyBlocked' ||
          event.type === 'enemyStuck' ||
          event.type === 'coreDamaged' ||
          event.type === 'turnStarted',
      );
    const nextTimeline = {
      ...buildMotionTimeline(events, { reducedMotion }),
      reducedMotion,
    };
    return startPlayback(nextTimeline, events, playback, nextEnemyPhase);
  };

  const playSelection = (
    selection: SelectionPlaybackOptions = {},
  ): MotionTimeline => {
    const base = selectionMotion({ reducedMotion });
    const step: MotionStep = {
      ...base,
      unitId: selection.unitId ?? null,
      from: selection.coord ?? null,
      to: selection.coord ?? null,
    };
    const nextTimeline: MotionTimeline = {
      steps: [step],
      reducedMotion,
      totalDurationMs: step.durationMs,
      maxStepMs: step.durationMs,
    };
    return startPlayback(nextTimeline, [], {}, false);
  };

  const finishInternal = (): void => {
    if (!active) {
      return;
    }
    clearRaf();
    elapsedMs = timeline.totalDurationMs;
    active = false;
    finished = true;
    cancelled = false;
    emit({ active: false, finished: true, cancelled: false });
  };

  const tick = (): void => {
    if (!active || !timing) {
      return;
    }
    const now = timing.now();
    elapsedMs = Math.max(0, now - startedAt);
    if (timeline.totalDurationMs <= 0 || elapsedMs >= timeline.totalDurationMs) {
      elapsedMs = timeline.totalDurationMs;
      active = false;
      finished = true;
      cancelled = false;
      emit({ active: false, finished: true, cancelled: false });
      return;
    }
    emit();
    schedule();
  };

  const computeTimeline = (): MotionTimeline => {
    if (sourceEvents.length === 0 && timeline.steps[0]?.event === 'select') {
      const previous = timeline.steps[0];
      const base = selectionMotion({ reducedMotion });
      const step: MotionStep = {
        ...base,
        unitId: previous.unitId,
        from: previous.from,
        to: previous.to,
      };
      return {
        steps: [step],
        reducedMotion,
        totalDurationMs: step.durationMs,
        maxStepMs: step.durationMs,
      };
    }
    return { ...buildMotionTimeline(sourceEvents, { reducedMotion }), reducedMotion };
  };

  const cancel = (): void => {
    if (!active) {
      return;
    }
    clearRaf();
    active = false;
    finished = false;
    cancelled = true;
    emit({ active: false, finished: false, cancelled: true });
  };

  const finish = (): void => {
    finishInternal();
  };

  const setReducedMotion = (enabled: boolean): void => {
    if (reducedMotion === enabled) {
      return;
    }
    reducedMotion = enabled;
    if (!active) {
      if (timeline.steps.length > 0) {
        timeline = computeTimeline();
      }
      return;
    }
    const previousTotal = timeline.totalDurationMs;
    const progress =
      previousTotal > 0 ? Math.min(1, elapsedMs / previousTotal) : 0;
    timeline = computeTimeline();
    elapsedMs = Math.round(progress * timeline.totalDurationMs);
    if (elapsedMs >= timeline.totalDurationMs) {
      finishInternal();
      return;
    }
    emit();
  };

  return {
    get active(): boolean {
      return active;
    },
    get reducedMotion(): boolean {
      return reducedMotion;
    },
    isActive: (): boolean => active,
    isEnemyPhase: (): boolean => enemyPhase,
    getTimeline: (): MotionTimeline => timeline,
    getFrame: (): FxFrame => buildFrame(),
    play,
    playSelection,
    cancel,
    finish,
    setReducedMotion,
    destroy: (): void => {
      clearRaf();
      active = false;
      finished = false;
      sourceEvents = [];
      timeline = { ...EMPTY_TIMELINE, reducedMotion };
    },
  };
}

export const createFxPlayer = createAnimationPlayer;
export const createMotionPlayer = createAnimationPlayer;
export const createAnimationController = createAnimationPlayer;

/** Draw presentation-only fx over the already-rendered board. */
export function drawFxOverlay(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  frame: FxFrame,
): void {
  const step = frame.step;
  if (!frame.active || !step) {
    return;
  }
  const progress =
    frame.totalMs > 0
      ? Math.min(
          1,
          Math.max(
            0,
            (frame.elapsedMs -
              frame.steps
                .slice(0, Math.max(0, frame.stepIndex))
                .reduce((sum, item) => sum + item.durationMs, 0)) /
              Math.max(1, step.durationMs),
          ),
        )
      : 1;
  const alpha = frame.reducedMotion
    ? Math.sin(Math.PI * progress)
    : Math.min(1, step.opacity[0] + (step.opacity[1] - step.opacity[0]) * progress);

  ctx.save();
  if (!frame.reducedMotion && step.shakePx > 0 && typeof ctx.translate === 'function') {
    ctx.translate(frame.visualOffset.x, frame.visualOffset.y);
  }
  try {
    ctx.globalAlpha = Math.max(0.05, Math.min(1, alpha));
    const coord = step.to ?? step.from;
    const center = coord ? tileCenter(layout, coord) : null;
    if (center) {
      ctx.beginPath();
      if (typeof ctx.arc === 'function') {
        ctx.arc(center.x, center.y, 10 + progress * 8, 0, Math.PI * 2);
      }
      ctx.strokeStyle = frame.reducedMotion ? '#FFFBEB' : '#4FDBC8';
      ctx.lineWidth = frame.reducedMotion ? 1 : 2;
      ctx.stroke();
      if (step.damage !== null && step.damage > 0) {
        if (typeof ctx.fillText === 'function') {
          ctx.fillStyle = '#FFFBEB';
          ctx.font = 'bold 11px "Source Code Pro", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`−${step.damage}`, center.x, center.y - 26 - progress * 10);
        }
      }
    }
  } finally {
    ctx.restore();
  }
}
