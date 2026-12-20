import { describe, expect, it } from 'vitest';
import {
  MOTION_TIMINGS,
  applyReducedMotion,
  buildMotionTimeline,
  eventToMotionSteps,
  motionForSelection,
  selectionMotion,
} from '../../src/render/motion';
import type { GameEvent } from '../../src/rules/types';

const coords = {
  from: { x: 2, y: 2 },
  to: { x: 3, y: 2 },
};

function durations(events: readonly GameEvent[]) {
  return buildMotionTimeline(events).steps.map((step) => step.durationMs);
}

describe('GDD §6.3 event-to-motion timeline (T1)', () => {
  it('maps select, move, Bolt, Gale, Rift, Swap, Ward, enemy, result, and turn timings', () => {
    expect(MOTION_TIMINGS).toMatchObject({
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
    });

    const select = motionForSelection();
    expect(select).toMatchObject({
      event: 'select',
      durationMs: 80,
      liftPx: 6,
    });

    expect(selectionMotion({ reducedMotion: true })).toMatchObject({
      effect: 'crossfade',
      durationMs: 80,
      liftPx: 0,
    });

    // Move: 140 ms per tile, two tiles produces two 140 ms steps.
    const moveTimeline = buildMotionTimeline([
      {
        type: 'wizardMoved',
        wizard: 'Gust',
        from: { x: 3, y: 1 },
        to: { x: 5, y: 1 },
      },
    ]);
    expect(moveTimeline.steps).toHaveLength(2);
    expect(moveTimeline.steps.map((step) => step.durationMs)).toEqual([
      140, 140,
    ]);
    expect(moveTimeline.steps[0]?.effect).toBe('slide');

    // Bolt: cast + damage/died collapse to a single 200 ms projectile.
    expect(
      durations([
        { type: 'cast', wizard: 'Gust', spell: 'Bolt', target: 'M1' },
        {
          type: 'enemyDamaged',
          enemyId: 'M1',
          kind: 'Mite',
          amount: 1,
          hpBefore: 1,
          hpAfter: 0,
          reason: 'bolt',
        },
        {
          type: 'enemyDied',
          enemyId: 'M1',
          kind: 'Mite',
          tile: { x: 4, y: 1 },
          reason: 'bolt',
        },
      ]),
    ).toEqual([200]);

    // Gale: 160 ms cast + 110 ms/tile + 220 ms impact (max 600 ms).
    const gale: GameEvent[] = [
      {
        type: 'cast',
        wizard: 'Gust',
        spell: 'Gale',
        target: 'M2',
        direction: 'N',
      },
      { type: 'pushStep', enemyId: 'M2', from: coords.from, to: coords.to },
      {
        type: 'pushStep',
        enemyId: 'M2',
        from: coords.to,
        to: { x: 4, y: 2 },
      },
      {
        type: 'pushBlocked',
        enemyId: 'M2',
        obstacle: 'unit',
        tile: { x: 4, y: 3 },
      },
      {
        type: 'enemyDamaged',
        enemyId: 'M2',
        kind: 'Mite',
        amount: 1,
        hpBefore: 1,
        hpAfter: 0,
        reason: 'collision',
      },
      {
        type: 'enemyDamaged',
        enemyId: 'M3',
        kind: 'Mite',
        amount: 1,
        hpBefore: 1,
        hpAfter: 0,
        reason: 'collision',
      },
    ];
    const galeTimeline = buildMotionTimeline(gale);
    expect(galeTimeline.steps.map((step) => step.durationMs)).toEqual([
      160, 110, 110, 220,
    ]);
    expect(galeTimeline.totalDurationMs).toBe(600);
    expect(galeTimeline.steps.map((step) => step.effect)).toEqual([
      'wind',
      'slide',
      'slide',
      'hit',
    ]);

    // Rift fall is its own 320 ms spiral.
    const riftSteps = eventToMotionSteps({
      type: 'enemyDied',
      enemyId: 'M1',
      kind: 'Mite',
      tile: { x: 3, y: 3 },
      reason: 'rift',
    });
    expect(riftSteps).toHaveLength(1);
    expect(riftSteps[0]).toMatchObject({
      event: 'rift',
      effect: 'spiral',
      durationMs: 320,
    });

    expect(
      durations([
        {
          type: 'swap',
          wizard: 'Slipp',
          target: 'M1',
          wizardFrom: { x: 1, y: 1 },
          wizardTo: { x: 2, y: 2 },
          targetFrom: { x: 2, y: 2 },
          targetTo: { x: 1, y: 1 },
        },
      ]),
    ).toEqual([240]);

    expect(
      durations([
        { type: 'wardPlaced', wizard: 'Bram', tile: { x: 4, y: 4 } },
      ]),
    ).toEqual([180]);
    expect(
      durations([
        { type: 'wardRemoved', tile: { x: 4, y: 4 }, reason: 'collision' },
      ]),
    ).toEqual([160]);

    expect(
      durations([
        {
          type: 'enemyMoved',
          enemyId: 'M1',
          kind: 'Mite',
          from: { x: 2, y: 2 },
          to: { x: 3, y: 2 },
        },
      ]),
    ).toEqual([140]);
    expect(
      durations([
        {
          type: 'enemyAttack',
          enemyId: 'B1',
          kind: 'Brute',
          damage: 2,
        },
        {
          type: 'coreDamaged',
          enemyId: 'B1',
          amount: 2,
          nominal: 2,
          hpBefore: 4,
          hpAfter: 2,
        },
      ]),
    ).toEqual([260]);
    expect(
      durations([{ type: 'turnStarted', turn: 2 }]),
    ).toEqual([150]);
    expect(
      durations([{ type: 'victory', turn: 2 }]),
    ).toEqual([600]);
    expect(
      durations([{ type: 'defeat', turn: 2 }]),
    ).toEqual([600]);
  });

  it('maps every Gale collision obstacle (wall, edge, Core, Ward, Rift) to one impact step', () => {
    const cast: GameEvent = {
      type: 'cast',
      wizard: 'Gust',
      spell: 'Gale',
      target: 'M1',
      direction: 'E',
    };

    const wall = buildMotionTimeline([
      cast,
      {
        type: 'pushStep',
        enemyId: 'M1',
        from: { x: 4, y: 1 },
        to: { x: 4, y: 2 },
      },
      {
        type: 'pushBlocked',
        enemyId: 'M1',
        obstacle: 'wall',
        tile: { x: 4, y: 3 },
      },
      {
        type: 'enemyDamaged',
        enemyId: 'M1',
        kind: 'Mite',
        amount: 1,
        hpBefore: 2,
        hpAfter: 1,
        reason: 'wall',
      },
    ]);
    expect(wall.steps.map((step) => step.event)).toEqual([
      'galeCast',
      'galePush',
      'galeImpact',
    ]);
    expect(wall.steps.map((step) => step.durationMs)).toEqual([160, 110, 220]);
    expect(wall.steps[2]).toMatchObject({
      event: 'galeImpact',
      effect: 'hit',
      nudgePx: 3,
      shakePx: 2,
      to: { x: 4, y: 3 },
    });

    const edge = buildMotionTimeline([
      cast,
      {
        type: 'pushBlocked',
        enemyId: 'M1',
        obstacle: 'edge',
        tile: { x: 5, y: 1 },
      },
      {
        type: 'enemyDamaged',
        enemyId: 'M1',
        kind: 'Mite',
        amount: 1,
        hpBefore: 1,
        hpAfter: 0,
        reason: 'edge',
      },
      {
        type: 'enemyDied',
        enemyId: 'M1',
        kind: 'Mite',
        tile: { x: 4, y: 1 },
        reason: 'edge',
      },
    ]);
    expect(edge.steps.map((step) => step.event)).toEqual([
      'galeCast',
      'galeImpact',
    ]);
    expect(edge.steps.map((step) => step.durationMs)).toEqual([160, 220]);

    const core = buildMotionTimeline([
      cast,
      {
        type: 'pushBlocked',
        enemyId: 'M1',
        obstacle: 'core',
        tile: { x: 4, y: 1 },
      },
      {
        type: 'enemyDamaged',
        enemyId: 'M1',
        kind: 'Mite',
        amount: 1,
        hpBefore: 1,
        hpAfter: 0,
        reason: 'core',
      },
      {
        type: 'enemyDied',
        enemyId: 'M1',
        kind: 'Mite',
        tile: { x: 4, y: 1 },
        reason: 'core',
      },
    ]);
    expect(core.steps.map((step) => step.event)).toEqual([
      'galeCast',
      'galeImpact',
    ]);
    expect(core.steps.map((step) => step.durationMs)).toEqual([160, 220]);

    const ward = buildMotionTimeline([
      cast,
      {
        type: 'pushBlocked',
        enemyId: 'M1',
        obstacle: 'ward',
        tile: { x: 4, y: 1 },
      },
      {
        type: 'wardRemoved',
        tile: { x: 4, y: 1 },
        reason: 'collision',
      },
      {
        type: 'enemyDamaged',
        enemyId: 'M1',
        kind: 'Mite',
        amount: 1,
        hpBefore: 1,
        hpAfter: 0,
        reason: 'ward',
      },
      {
        type: 'enemyDied',
        enemyId: 'M1',
        kind: 'Mite',
        tile: { x: 4, y: 1 },
        reason: 'ward',
      },
    ]);
    expect(ward.steps.map((step) => step.event)).toEqual([
      'galeCast',
      'galeImpact',
      'wardBreak',
    ]);
    expect(ward.steps.map((step) => step.durationMs)).toEqual([160, 220, 160]);

    const rift = buildMotionTimeline([
      cast,
      {
        type: 'pushBlocked',
        enemyId: 'M1',
        obstacle: 'rift',
        tile: { x: 4, y: 1 },
      },
      {
        type: 'enemyDied',
        enemyId: 'M1',
        kind: 'Mite',
        tile: { x: 4, y: 1 },
        reason: 'rift',
      },
    ]);
    expect(rift.steps.map((step) => step.event)).toEqual([
      'galeCast',
      'rift',
    ]);
    expect(rift.steps.map((step) => step.durationMs)).toEqual([160, 320]);

    for (const reason of ['wall', 'edge', 'core', 'ward', 'unit', 'collision'] as const) {
      const steps = eventToMotionSteps({
        type: 'enemyDamaged',
        enemyId: 'M1',
        kind: 'Mite',
        amount: 1,
        hpBefore: 2,
        hpAfter: 1,
        reason,
      });
      expect(steps).toHaveLength(1);
      expect(steps[0]).toMatchObject({
        event: 'galeImpact',
        effect: 'hit',
        durationMs: 220,
      });
    }
  });

  it('keeps every step at or below the 600 ms GDD ceiling', () => {
    const events: GameEvent[] = [
      { type: 'cast', wizard: 'Gust', spell: 'Gale', target: 'M2', direction: 'N' },
      { type: 'pushStep', enemyId: 'M2', from: { x: 2, y: 2 }, to: { x: 2, y: 3 } },
      { type: 'pushStep', enemyId: 'M2', from: { x: 2, y: 3 }, to: { x: 2, y: 4 } },
      { type: 'pushBlocked', enemyId: 'M2', obstacle: 'unit', tile: { x: 2, y: 5 } },
      {
        type: 'enemyDamaged',
        enemyId: 'M2',
        kind: 'Mite',
        amount: 1,
        hpBefore: 1,
        hpAfter: 0,
        reason: 'collision',
      },
      { type: 'wardRemoved', tile: { x: 3, y: 3 }, reason: 'expiry' },
      {
        type: 'enemyAttack',
        enemyId: 'B1',
        kind: 'Brute',
        damage: 2,
      },
      { type: 'coreDamaged', enemyId: 'B1', amount: 2, nominal: 2, hpBefore: 4, hpAfter: 2 },
      { type: 'turnStarted', turn: 3 },
      { type: 'victory', turn: 3 },
      { type: 'defeat', turn: 3 },
    ];
    const timeline = buildMotionTimeline(events);
    expect(timeline.steps.length).toBeGreaterThan(0);
    for (const step of timeline.steps) {
      expect(step.durationMs).toBeGreaterThan(0);
      expect(step.durationMs).toBeLessThanOrEqual(600);
    }
    expect(timeline.maxStepMs).toBeLessThanOrEqual(600);
  });

  it('Reduced Motion substitutes opacity crossfades and removes slides, shake, and nudge', () => {
    const events: GameEvent[] = [
      { type: 'wizardMoved', wizard: 'Gust', from: { x: 3, y: 1 }, to: { x: 4, y: 1 } },
      { type: 'cast', wizard: 'Gust', spell: 'Gale', target: 'M1', direction: 'N' },
      { type: 'pushStep', enemyId: 'M1', from: { x: 4, y: 1 }, to: { x: 4, y: 2 } },
      { type: 'pushBlocked', enemyId: 'M1', obstacle: 'wall', tile: { x: 4, y: 3 } },
      {
        type: 'enemyDamaged',
        enemyId: 'M1',
        kind: 'Mite',
        amount: 1,
        hpBefore: 1,
        hpAfter: 0,
        reason: 'wall',
      },
      { type: 'enemyDied', enemyId: 'M1', kind: 'Mite', tile: { x: 4, y: 2 }, reason: 'rift' },
      { type: 'enemyAttack', enemyId: 'B1', kind: 'Brute', damage: 2 },
      { type: 'victory', turn: 2 },
    ];
    const normal = buildMotionTimeline(events);
    const reduced = buildMotionTimeline(events, { reducedMotion: true });
    expect(normal.steps.some((step) => step.translate !== null)).toBe(true);
    expect(normal.steps.some((step) => step.shakePx > 0)).toBe(true);
    expect(normal.steps.some((step) => step.nudgePx > 0)).toBe(true);

    expect(reduced.reducedMotion).toBe(true);
    expect(reduced.steps).toHaveLength(normal.steps.length);
    for (const step of reduced.steps) {
      expect(step.crossfadeOnly).toBe(true);
      expect(step.effect).toBe('crossfade');
      expect(step.translate).toBeNull();
      expect(step.shakePx).toBe(0);
      expect(step.nudgePx).toBe(0);
      expect(step.liftPx).toBe(0);
      expect(step.opacity).toEqual([0, 1]);
      expect(step.label).toContain('crossfade');
    }

    const converted = applyReducedMotion(normal);
    expect(converted.reducedMotion).toBe(true);
    for (const step of converted.steps) {
      expect(step.effect).toBe('crossfade');
      expect(step.translate).toBeNull();
      expect(step.shakePx).toBe(0);
      expect(step.nudgePx).toBe(0);
    }
  });
});
