import type {
  Coord,
  DamageReason,
  Direction,
  GameEvent,
} from '../rules/types';

/**
 * Pure GDD §6.3 event-to-motion timeline mapping.
 *
 * Every core feedback event maps to the exact GDD §6.3 duration and visual
 * vocabulary. Reduced Motion substitutes opacity crossfades and strips all
 * slides, lifts, shake, and nudge. Animation timing is presentation only and
 * never gates rules resolution or input.
 */

export const MOTION_TIMINGS = {
  select: 80,
  movePerTile: 140,
  bolt: 200,
  galeCast: 160,
  galePerTile: 110,
  galeImpact: 220,
  rift: 320,
  swap: 240,
  wardRaise: 180,
  wardBreak: 160,
  enemyMove: 140,
  enemyAttack: 260,
  result: 600,
  turnTransition: 150,
} as const;

export type MotionTimingKey = keyof typeof MOTION_TIMINGS;

/** GDD §6.3 per-step durations keyed by motion vocabulary event. */
export const STEP_TIMINGS = {
  select: MOTION_TIMINGS.select,
  move: MOTION_TIMINGS.movePerTile,
  bolt: MOTION_TIMINGS.bolt,
  galeCast: MOTION_TIMINGS.galeCast,
  galePush: MOTION_TIMINGS.galePerTile,
  galeImpact: MOTION_TIMINGS.galeImpact,
  rift: MOTION_TIMINGS.rift,
  swap: MOTION_TIMINGS.swap,
  wardRaise: MOTION_TIMINGS.wardRaise,
  wardBreak: MOTION_TIMINGS.wardBreak,
  enemyMove: MOTION_TIMINGS.enemyMove,
  enemyAttack: MOTION_TIMINGS.enemyAttack,
  enemyStuck: MOTION_TIMINGS.enemyMove,
  victory: MOTION_TIMINGS.result,
  defeat: MOTION_TIMINGS.result,
  turnTransition: MOTION_TIMINGS.turnTransition,
} as const;

export type MotionEventKind = keyof typeof STEP_TIMINGS;

export type MotionEffect =
  | 'glow'
  | 'slide'
  | 'projectile'
  | 'wind'
  | 'hit'
  | 'spiral'
  | 'ribbon'
  | 'rise'
  | 'shatter'
  | 'hop'
  | 'wave'
  | 'overlay'
  | 'fade'
  | 'crossfade';

export interface MotionStep {
  readonly event: MotionEventKind;
  readonly effect: MotionEffect;
  readonly label: string;
  readonly durationMs: number;
  readonly from: Coord | null;
  readonly to: Coord | null;
  readonly tiles: number;
  readonly liftPx: number;
  readonly translate: Coord | null;
  readonly shakePx: number;
  readonly nudgePx: number;
  readonly opacity: readonly [number, number];
  readonly reducedMotion: boolean;
  readonly crossfadeOnly: boolean;
  readonly unitId: string | null;
  readonly damage: number | null;
  readonly direction: Direction | null;
}

export interface MotionTimeline {
  readonly steps: readonly MotionStep[];
  readonly reducedMotion: boolean;
  readonly totalDurationMs: number;
  readonly maxStepMs: number;
}

export interface MotionOptions {
  readonly reducedMotion?: boolean;
}

type StepInput = Partial<Omit<MotionStep, 'event'>> &
  Pick<MotionStep, 'event'>;

function makeStep(
  input: StepInput,
  options: MotionOptions = {},
): MotionStep {
  const event = input.event;
  const durationMs = input.durationMs ?? STEP_TIMINGS[event];
  const reduced = options.reducedMotion === true;
  const effect = reduced ? 'crossfade' : input.effect ?? 'fade';
  const label = input.label ?? eventLabel(event);
  return {
    event,
    effect,
    label: reduced ? `${label} (crossfade)` : label,
    durationMs,
    from: input.from ?? null,
    to: input.to ?? null,
    tiles: input.tiles ?? 1,
    liftPx: reduced ? 0 : input.liftPx ?? 0,
    translate: reduced ? null : input.translate ?? null,
    shakePx: reduced ? 0 : input.shakePx ?? 0,
    nudgePx: reduced ? 0 : input.nudgePx ?? 0,
    opacity: reduced ? [0, 1] : input.opacity ?? [0, 1],
    reducedMotion: reduced,
    crossfadeOnly: reduced,
    unitId: input.unitId ?? null,
    damage: input.damage ?? null,
    direction: input.direction ?? null,
  };
}

function eventLabel(event: MotionEventKind): string {
  switch (event) {
    case 'select':
      return 'Outline glow, 6 px lift, tile ring';
    case 'move':
      return 'Arc slide, 1 tile at a time, dust puff';
    case 'bolt':
      return 'Snap projectile, impact star, damage number';
    case 'galeCast':
      return 'Wind crescent';
    case 'galePush':
      return 'Target slide';
    case 'galeImpact':
      return 'Collision starburst, screen nudge';
    case 'rift':
      return 'Target tips in, violet spiral, plop ring';
    case 'swap':
      return 'Two ribbons trade tiles, small pop';
    case 'wardRaise':
      return 'Mint glass bricks snap up, soft chime';
    case 'wardBreak':
      return 'Glass shatter, reward tick';
    case 'enemyMove':
      return 'Hop/slide';
    case 'enemyAttack':
      return 'Core pulse and crack line on hit';
    case 'enemyStuck':
      return 'Confused squeak';
    case 'victory':
      return 'Board-wide wave + star stamps';
    case 'defeat':
      return 'Core dims + dust';
    case 'turnTransition':
      return 'Ward fades, budgets refill';
  }
}

/** Selection/target reticle feedback (not a rules event). */
export function selectionMotion(options: MotionOptions = {}): MotionStep {
  return makeStep(
    {
      event: 'select',
      effect: 'glow',
      label: eventLabel('select'),
      liftPx: 6,
      opacity: [0.4, 1],
    },
    options,
  );
}

function manhattanDistance(from: Coord, to: Coord): number {
  return Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
}

function pathSteps(from: Coord, to: Coord): readonly Coord[] {
  const steps: Coord[] = [];
  let current = { x: from.x, y: from.y };
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  let maxX = 0;
  let maxY = 0;
  if (dx !== 0) {
    // Use x steps first, then y steps; either order is presentation-only.
    while (current.x !== to.x) {
      current = { x: current.x + dx, y: current.y };
      steps.push(current);
      maxX += 1;
      if (maxX > 25) {
        break;
      }
    }
  }
  if (dy !== 0) {
    while (current.y !== to.y) {
      current = { x: current.x, y: current.y + dy };
      steps.push(current);
      maxY += 1;
      if (maxY > 25) {
        break;
      }
    }
  }
  return steps;
}

function moveSteps(
  event: Extract<GameEvent, { type: 'wizardMoved' }>,
  options: MotionOptions,
): MotionStep[] {
  const steps: MotionStep[] = [];
  let previous = event.from;
  const path = pathSteps(event.from, event.to);
  if (path.length === 0) {
    return [
      makeStep(
        {
          event: 'move',
          effect: 'slide',
          label: eventLabel('move'),
          from: event.from,
          to: event.to,
          tiles: 1,
          translate: { x: 0, y: 0 },
          unitId: event.wizard,
        },
        options,
      ),
    ];
  }
  for (const point of path) {
    steps.push(
      makeStep(
        {
          event: 'move',
          effect: 'slide',
          label: eventLabel('move'),
          from: previous,
          to: point,
          tiles: 1,
          translate: {
            x: point.x - previous.x,
            y: point.y - previous.y,
          },
          unitId: event.wizard,
        },
        options,
      ),
    );
    previous = point;
  }
  return steps;
}

/** Build a single GDD §6.3 Gale collision impact step. */
function galeImpactStep(
  input: {
    readonly unitId?: string | null;
    readonly coord?: Coord | null;
    readonly damage?: number | null;
  },
  options: MotionOptions,
): MotionStep {
  return makeStep(
    {
      event: 'galeImpact',
      effect: 'hit',
      label: eventLabel('galeImpact'),
      to: input.coord ?? null,
      nudgePx: 3,
      shakePx: 2,
      unitId: input.unitId ?? null,
      damage: input.damage ?? null,
    },
    options,
  );
}

/** All non-Bolt/non-Rift damage reasons come from a Gale push collision. */
function isGaleImpactReason(reason: DamageReason): boolean {
  return reason !== 'bolt' && reason !== 'rift';
}

function singleEvent(
  event: GameEvent,
  options: MotionOptions,
): MotionStep[] {
  switch (event.type) {
    case 'wizardMoved':
      return moveSteps(event, options);
    case 'cast':
      if (event.spell === 'Bolt') {
        return [
          makeStep(
            {
              event: 'bolt',
              effect: 'projectile',
              label: eventLabel('bolt'),
              unitId: event.target ?? null,
            },
            options,
          ),
        ];
      }
      if (event.spell === 'Gale') {
        return [
          makeStep(
            {
              event: 'galeCast',
              effect: 'wind',
              label: eventLabel('galeCast'),
              direction: event.direction ?? null,
              unitId: event.target ?? null,
            },
            options,
          ),
        ];
      }
      return [];
    case 'pushStep':
      return [
        makeStep(
          {
            event: 'galePush',
            effect: 'slide',
            label: eventLabel('galePush'),
            from: event.from,
            to: event.to,
            tiles: 1,
            translate: {
              x: event.to.x - event.from.x,
              y: event.to.y - event.from.y,
            },
            unitId: event.enemyId,
          },
          options,
        ),
      ];
    case 'pushBlocked':
      if (event.obstacle === 'rift') {
        // The Rift fall step carries the timing.
        return [];
      }
      return [
        galeImpactStep(
          { unitId: event.enemyId, coord: event.tile },
          options,
        ),
      ];
    case 'enemyDamaged': {
      if (event.reason === 'bolt') {
        return [
          makeStep(
            {
              event: 'bolt',
              effect: 'projectile',
              label: eventLabel('bolt'),
              unitId: event.enemyId,
              damage: event.amount,
            },
            options,
          ),
        ];
      }
      if (event.reason === 'rift') {
        return [];
      }
      if (isGaleImpactReason(event.reason)) {
        return [
          galeImpactStep(
            {
              unitId: event.enemyId,
              damage: event.amount,
            },
            options,
          ),
        ];
      }
      return [];
    }
    case 'enemyDied':
      if (event.reason === 'rift') {
        return [
          makeStep(
            {
              event: 'rift',
              effect: 'spiral',
              label: eventLabel('rift'),
              unitId: event.enemyId,
            },
            options,
          ),
        ];
      }
      if (event.reason === 'bolt') {
        return [
          makeStep(
            {
              event: 'bolt',
              effect: 'projectile',
              label: eventLabel('bolt'),
              unitId: event.enemyId,
            },
            options,
          ),
        ];
      }
      if (isGaleImpactReason(event.reason)) {
        return [
          galeImpactStep(
            { unitId: event.enemyId, coord: event.tile },
            options,
          ),
        ];
      }
      return [];
    case 'swap':
      return [
        makeStep(
          {
            event: 'swap',
            effect: 'ribbon',
            label: eventLabel('swap'),
            from: event.wizardFrom,
            to: event.wizardTo,
            translate: {
              x: event.wizardTo.x - event.wizardFrom.x,
              y: event.wizardTo.y - event.wizardFrom.y,
            },
            unitId: event.wizard,
          },
          options,
        ),
      ];
    case 'wardPlaced':
      return [
        makeStep(
          {
            event: 'wardRaise',
            effect: 'rise',
            label: eventLabel('wardRaise'),
            to: event.tile,
            liftPx: 6,
            unitId: event.wizard,
          },
          options,
        ),
      ];
    case 'wardRemoved':
      return [
        makeStep(
          {
            event: 'wardBreak',
            effect: 'shatter',
            label: eventLabel('wardBreak'),
            from: event.tile,
          },
          options,
        ),
      ];
    case 'enemyMoved':
      return [
        makeStep(
          {
            event: 'enemyMove',
            effect: 'hop',
            label: eventLabel('enemyMove'),
            from: event.from,
            to: event.to,
            translate: {
              x: event.to.x - event.from.x,
              y: event.to.y - event.from.y,
            },
            unitId: event.enemyId,
          },
          options,
        ),
      ];
    case 'enemyAttack':
      return [
        makeStep(
          {
            event: 'enemyAttack',
            effect: 'hit',
            label: eventLabel('enemyAttack'),
            shakePx: 3,
            nudgePx: 3,
            unitId: event.enemyId,
            damage: event.damage,
          },
          options,
        ),
      ];
    case 'enemySpit':
      return [
        makeStep(
          {
            event: 'enemyAttack',
            effect: 'hit',
            label: eventLabel('enemyAttack'),
            shakePx: 3,
            nudgePx: 3,
            unitId: event.enemyId,
            damage: event.damage,
          },
          options,
        ),
      ];
    case 'enemyBlocked':
    case 'enemyStuck':
      return [
        makeStep(
          {
            event: 'enemyStuck',
            effect: 'hop',
            label: eventLabel('enemyStuck'),
            unitId: event.enemyId,
          },
          options,
        ),
      ];
    case 'coreDamaged':
      return [
        makeStep(
          {
            event: 'enemyAttack',
            effect: 'hit',
            label: eventLabel('enemyAttack'),
            shakePx: 3,
            nudgePx: 3,
            unitId: event.enemyId,
            damage: event.amount,
          },
          options,
        ),
      ];
    case 'turnStarted':
      return [
        makeStep(
          {
            event: 'turnTransition',
            effect: 'fade',
            label: eventLabel('turnTransition'),
          },
          options,
        ),
      ];
    case 'victory':
      return [
        makeStep(
          {
            event: 'victory',
            effect: 'wave',
            label: eventLabel('victory'),
          },
          options,
        ),
      ];
    case 'defeat':
      return [
        makeStep(
          {
            event: 'defeat',
            effect: 'overlay',
            label: eventLabel('defeat'),
          },
          options,
        ),
      ];
  }
}

interface TimelineContext {
  boltCast: boolean;
  galeActive: boolean;
  galeImpact: boolean;
  attackActive: boolean;
}

function freshContext(): TimelineContext {
  return {
    boltCast: false,
    galeActive: false,
    galeImpact: false,
    attackActive: false,
  };
}

/** Map a single rules event to its GDD §6.3 motion step(s). */
export function eventToMotionSteps(
  event: GameEvent,
  options: MotionOptions = {},
): readonly MotionStep[] {
  return singleEvent(event, options);
}

/** Map one event as part of an ordered timeline (context-aware). */
function timelineEventSteps(
  event: GameEvent,
  context: TimelineContext,
  options: MotionOptions,
): MotionStep[] {
  switch (event.type) {
    case 'cast':
      context.boltCast = event.spell === 'Bolt';
      context.galeActive = event.spell === 'Gale';
      context.galeImpact = false;
      context.attackActive = false;
      if (event.spell === 'Swap' || event.spell === 'Ward') {
        return [];
      }
      return singleEvent(event, options);
    case 'enemyDamaged':
      if (event.reason === 'bolt' && context.boltCast) {
        return [];
      }
      if (event.reason === 'rift') {
        return [];
      }
      if (isGaleImpactReason(event.reason)) {
        if (context.galeImpact) {
          return [];
        }
        context.galeImpact = true;
        return singleEvent(event, options);
      }
      return singleEvent(event, options);
    case 'enemyDied':
      if (event.reason === 'bolt' && context.boltCast) {
        context.boltCast = false;
        return [];
      }
      if (event.reason === 'rift') {
        context.galeActive = false;
        return singleEvent(event, options);
      }
      if (isGaleImpactReason(event.reason)) {
        context.galeActive = false;
        if (context.galeImpact) {
          return [];
        }
        context.galeImpact = true;
        return singleEvent(event, options);
      }
      return singleEvent(event, options);
    case 'pushStep':
      return singleEvent(event, options);
    case 'pushBlocked':
      if (event.obstacle === 'rift') {
        // The Rift fall step carries the timing.
        return [];
      }
      if (context.galeImpact) {
        return [];
      }
      context.galeImpact = true;
      return singleEvent(event, options);
    case 'wardPlaced':
      context.galeActive = false;
      return singleEvent(event, options);
    case 'swap':
      return singleEvent(event, options);
    case 'enemyMoved':
      context.attackActive = false;
      return singleEvent(event, options);
    case 'enemyAttack':
    case 'enemySpit':
      context.attackActive = true;
      return singleEvent(event, options);
    case 'coreDamaged':
      if (context.attackActive) {
        return [];
      }
      return singleEvent(event, options);
    case 'enemyBlocked':
    case 'enemyStuck':
      context.attackActive = false;
      return singleEvent(event, options);
    case 'turnStarted':
      context.attackActive = false;
      return singleEvent(event, options);
    case 'victory':
    case 'defeat':
      context.attackActive = false;
      return singleEvent(event, options);
    default:
      return singleEvent(event, options);
  }
}

/** Build an ordered presentation timeline for committed rules events. */
export function buildMotionTimeline(
  events: readonly GameEvent[],
  options: MotionOptions = {},
): MotionTimeline {
  const steps: MotionStep[] = [];
  const context = freshContext();
  for (const event of events) {
    steps.push(...timelineEventSteps(event, context, options));
  }
  const totalDurationMs = steps.reduce(
    (sum, step) => sum + step.durationMs,
    0,
  );
  const maxStepMs = steps.reduce(
    (max, step) => Math.max(max, step.durationMs),
    0,
  );
  return {
    steps,
    reducedMotion: options.reducedMotion === true,
    totalDurationMs,
    maxStepMs,
  };
}

/** Transform an existing timeline into its Reduced Motion crossfade form. */
export function applyReducedMotion(timeline: MotionTimeline): MotionTimeline {
  const steps = timeline.steps.map((step) =>
    makeStep(
      {
        ...step,
        effect: 'crossfade',
        label: step.label,
        liftPx: 0,
        translate: null,
        shakePx: 0,
        nudgePx: 0,
        opacity: [0, 1],
      },
      { reducedMotion: true },
    ),
  );
  return {
    steps,
    reducedMotion: true,
    totalDurationMs: steps.reduce((sum, step) => sum + step.durationMs, 0),
    maxStepMs: steps.reduce((max, step) => Math.max(max, step.durationMs), 0),
  };
}

/** Convenience aliases used by tests/consumers. */
export const motionTimelineForEvents = buildMotionTimeline;
export const buildTimeline = buildMotionTimeline;
export const motionForEvent = eventToMotionSteps;
export const motionForSelection = selectionMotion;
export const reduceTimeline = applyReducedMotion;
export const reduceMotionTimeline = applyReducedMotion;
export const toReducedMotion = applyReducedMotion;
export const EVENT_TIMINGS = MOTION_TIMINGS;
export const GDD_MOTION_TIMINGS = MOTION_TIMINGS;
export const MOTION_DURATIONS = MOTION_TIMINGS;

/** Pure helper: tile distance of a Move event (for timing expectations). */
export function moveEventTiles(from: Coord, to: Coord): number {
  return manhattanDistance(from, to);
}
