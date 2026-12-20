// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { levelToGameState, requireLevel } from '../../src/content/levels';
import { renderBoard } from '../../src/render/board';
import { baselineIsoLayout } from '../../src/render/iso';
import { BOARD_COLORS, GILDED_CORE_COLORS } from '../../src/render/theme';
import { buildViewModel } from '../../src/render/viewModel';
import { makeState } from '../rules/fixtures';

interface RecordedOp {
  readonly op: string;
  readonly fillStyle?: string;
  readonly strokeStyle?: string;
  readonly text?: string;
}

function createRecordingContext(): {
  ctx: CanvasRenderingContext2D;
  ops: RecordedOp[];
} {
  const ops: RecordedOp[] = [];
  let fillStyle = '';
  let strokeStyle = '';
  const ctx = {
    get fillStyle(): string {
      return fillStyle;
    },
    set fillStyle(value: string) {
      fillStyle = value;
    },
    get strokeStyle(): string {
      return strokeStyle;
    },
    set strokeStyle(value: string) {
      strokeStyle = value;
    },
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    lineWidth: 1,
    globalAlpha: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(() => ops.push({ op: 'fill', fillStyle })),
    stroke: vi.fn(() => ops.push({ op: 'stroke', strokeStyle })),
    fillRect: vi.fn(() => ops.push({ op: 'fillRect', fillStyle })),
    strokeRect: vi.fn(() => ops.push({ op: 'strokeRect', strokeStyle })),
    fillText: vi.fn((text: string) =>
      ops.push({ op: 'fillText', text, fillStyle }),
    ),
    arc: vi.fn(),
    ellipse: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    setLineDash: vi.fn(),
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, ops };
}

const originalGetContext = HTMLCanvasElement.prototype.getContext;
const layout = baselineIsoLayout();
const L1 = requireLevel('L1');
const L3 = requireLevel('L3');

describe('board Stage 5 highlights, trajectory, and labels (T6)', () => {
  let recording: ReturnType<typeof createRecordingContext>;
  let canvas: HTMLCanvasElement;

  beforeEach(() => {
    recording = createRecordingContext();
    HTMLCanvasElement.prototype.getContext = vi.fn(
      () => recording.ctx,
    ) as unknown as HTMLCanvasElement['getContext'];
    canvas = document.createElement('canvas');
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    vi.restoreAllMocks();
  });

  it('draws distinct Swap and Ward target highlights', () => {
    const state = levelToGameState(L3);
    const swapView = buildViewModel(state, L3, {
      selectedWizard: 'Slipp',
      targeting: { kind: 'swap', wizard: 'Slipp' },
    });
    expect(
      renderBoard(canvas, layout, swapView, { devicePixelRatio: 1 }),
    ).toBe(true);
    expect(
      recording.ops.some(
        (op) =>
          op.op === 'fill' &&
          op.fillStyle === 'rgba(255, 185, 95, 0.25)',
      ),
    ).toBe(true);

    recording.ops.length = 0;
    const wardView = buildViewModel(state, L3, {
      selectedWizard: 'Bram',
      targeting: { kind: 'ward', wizard: 'Bram' },
    });
    expect(
      renderBoard(canvas, layout, wardView, { devicePixelRatio: 1 }),
    ).toBe(true);
    expect(
      recording.ops.some(
        (op) =>
          op.op === 'fill' &&
          op.fillStyle === 'rgba(52, 211, 153, 0.22)',
      ),
    ).toBe(true);
    expect(wardView.targeting.legalTiles.length).toBeGreaterThan(0);
  });

  it('draws Gale trial trajectory path, stopping, collision/damage, and Rift markers', () => {
    const state = levelToGameState(L1);
    const collisionView = buildViewModel(state, L1, {
      selectedWizard: 'Gust',
      targeting: {
        kind: 'gale-direction',
        wizard: 'Gust',
        targetId: 'M2',
      },
      galePreviewDirection: 'N',
    });
    expect(
      renderBoard(canvas, layout, collisionView, { devicePixelRatio: 1 }),
    ).toBe(true);
    const collisionTexts = recording.ops
      .filter((op) => op.op === 'fillText')
      .map((op) => op.text);
    expect(collisionTexts).toContain('Collision −1');
    expect(collisionTexts).toContain('−1');

    recording.ops.length = 0;
    const riftState = makeState({
      wizards: [{ name: 'Gust', tile: 'A2' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'C2' }],
      rifts: ['C4'],
      core: 'E1',
    });
    const riftView = buildViewModel(riftState, L1, {
      selectedWizard: 'Gust',
      targeting: {
        kind: 'gale-direction',
        wizard: 'Gust',
        targetId: 'M1',
      },
      galePreviewDirection: 'N',
    });
    renderBoard(canvas, layout, riftView, { devicePixelRatio: 1 });
    const riftTexts = recording.ops
      .filter((op) => op.op === 'fillText')
      .map((op) => op.text);
    expect(riftTexts).toContain('Rift');
    expect(riftView.galeTrajectory?.rift).toBe(true);
  });

  it('applies the Gilded Ward Core palette only via the render option without mutating view state (T5)', () => {
    const state = levelToGameState(L1);
    const view = buildViewModel(state, L1, {
      selectedWizard: 'Gust',
      targeting: null,
    });
    const snapshotBefore = JSON.stringify(view);

    renderBoard(canvas, layout, view, {
      devicePixelRatio: 1,
      gilded: false,
    });
    expect(
      recording.ops.some(
        (op) => op.op === 'fill' && op.fillStyle === GILDED_CORE_COLORS.coreGold,
      ),
    ).toBe(false);
    expect(
      recording.ops.some(
        (op) => op.op === 'fill' && op.fillStyle === BOARD_COLORS.coreGold,
      ),
    ).toBe(true);

    recording.ops.length = 0;
    renderBoard(canvas, layout, view, {
      devicePixelRatio: 1,
      gilded: true,
    });
    expect(
      recording.ops.some(
        (op) => op.op === 'fill' && op.fillStyle === GILDED_CORE_COLORS.coreHot,
      ),
    ).toBe(true);
    expect(
      recording.ops.some(
        (op) => op.op === 'fill' && op.fillStyle === GILDED_CORE_COLORS.coreGold,
      ),
    ).toBe(true);
    expect(
      recording.ops.some(
        (op) => op.op === 'fill' && op.fillStyle === GILDED_CORE_COLORS.coreDark,
      ),
    ).toBe(true);
    expect(JSON.stringify(view)).toBe(snapshotBefore);
  });

  it('draws enemy ID tags only when Labels is enabled', () => {
    const state = levelToGameState(L1);
    const labelsOff = buildViewModel(state, L1, {
      selectedWizard: 'Gust',
      targeting: null,
      labels: false,
    });
    renderBoard(canvas, layout, labelsOff, { devicePixelRatio: 1 });
    const offTexts = recording.ops
      .filter((op) => op.op === 'fillText')
      .map((op) => op.text);
    expect(offTexts).not.toContain('M1');
    expect(offTexts).not.toContain('M2');

    recording.ops.length = 0;
    const labelsOn = buildViewModel(state, L1, {
      selectedWizard: 'Gust',
      targeting: null,
      labels: true,
    });
    renderBoard(canvas, layout, labelsOn, { devicePixelRatio: 1 });
    const onTexts = recording.ops
      .filter((op) => op.op === 'fillText')
      .map((op) => op.text);
    expect(onTexts).toEqual(expect.arrayContaining(['M1', 'M2', 'M3']));

    // Renderer option override also enables tags on a labels-off view model.
    recording.ops.length = 0;
    renderBoard(canvas, layout, labelsOff, {
      devicePixelRatio: 1,
      labels: true,
    });
    const overrideTexts = recording.ops
      .filter((op) => op.op === 'fillText')
      .map((op) => op.text);
    expect(overrideTexts).toEqual(expect.arrayContaining(['M1', 'M2', 'M3']));
  });
});

describe('board Stage 7 color-independent visual cues (T6)', () => {
  let recording: ReturnType<typeof createRecordingContext>;
  let canvas: HTMLCanvasElement;

  beforeEach(() => {
    recording = createRecordingContext();
    HTMLCanvasElement.prototype.getContext = vi.fn(
      () => recording.ctx,
    ) as unknown as HTMLCanvasElement['getContext'];
    canvas = document.createElement('canvas');
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    vi.restoreAllMocks();
  });

  function texts(): string[] {
    return recording.ops
      .filter((op) => op.op === 'fillText')
      .map((op) => op.text ?? '');
  }

  it('draws diorama terrain treatments for floor, raised wall, open Rift spiral, and mint Ward bricks', () => {
    const state = makeState({
      wizards: [
        { name: 'Gust', tile: 'C3' },
        { name: 'Slipp', tile: 'A1' },
        { name: 'Bram', tile: 'E5' },
      ],
      squad: ['Gust', 'Slipp', 'Bram'],
      enemies: [
        { id: 'M1', kind: 'Mite', tile: 'B2' },
        { id: 'S1', kind: 'Spitter', tile: 'C5' },
        { id: 'B1', kind: 'Brute', tile: 'E4' },
      ],
      walls: ['B1', 'B5'],
      rifts: ['C4'],
      core: 'E1',
      ward: 'D4',
    });
    const view = buildViewModel(state, L3, {
      selectedWizard: 'Bram',
      targeting: null,
    });
    expect(
      renderBoard(canvas, layout, view, { devicePixelRatio: 1 }),
    ).toBe(true);
    const fills = recording.ops
      .filter((op) => op.op === 'fill')
      .map((op) => op.fillStyle);
    expect(fills).toEqual(
      expect.arrayContaining([
        BOARD_COLORS.floorLight,
        BOARD_COLORS.floorDark,
        BOARD_COLORS.wallTop,
        BOARD_COLORS.wallLeft,
        BOARD_COLORS.wallRight,
        BOARD_COLORS.riftCore,
        '#05040B',
        BOARD_COLORS.wardLight,
        BOARD_COLORS.wardMid,
        BOARD_COLORS.wardDark,
      ]),
    );
    const strokes = recording.ops
      .filter((op) => op.op === 'stroke')
      .map((op) => op.strokeStyle);
    expect(strokes).toEqual(
      expect.arrayContaining([
        BOARD_COLORS.riftRim,
        BOARD_COLORS.riftGlow,
        BOARD_COLORS.wardLight,
        BOARD_COLORS.wallStroke,
      ]),
    );
    // Rift spiral is a multi-segment path, not color-only.
    expect(
      (recording.ctx.lineTo as unknown as ReturnType<typeof vi.fn>).mock.calls
        .length,
    ).toBeGreaterThan(30);
  });

  it('draws non-color intent shapes plus kind text and numeric values for every intent kind', () => {
    const states = [
      {
        kind: 'MOVE',
        state: levelToGameState(L1),
      },
      {
        kind: 'SMASH',
        state: makeState({
          wizards: [{ name: 'Gust', tile: 'A3' }],
          enemies: [{ id: 'B1', kind: 'Brute', tile: 'D1' }],
          core: 'E1',
        }),
      },
      {
        kind: 'SPIT',
        state: makeState({
          wizards: [{ name: 'Gust', tile: 'A3' }],
          enemies: [{ id: 'S1', kind: 'Spitter', tile: 'E5' }],
          core: 'E1',
        }),
      },
      {
        kind: 'BLOCKED',
        state: makeState({
          wizards: [{ name: 'Gust', tile: 'A3' }],
          enemies: [{ id: 'S1', kind: 'Spitter', tile: 'E5' }],
          walls: ['E3'],
          core: 'E1',
        }),
      },
      {
        kind: 'STUCK',
        state: makeState({
          wizards: [{ name: 'Gust', tile: 'A1' }],
          enemies: [{ id: 'M1', kind: 'Mite', tile: 'C2' }],
          walls: ['D2', 'C1'],
          core: 'E1',
        }),
      },
    ];
    for (const { kind, state } of states) {
      recording.ops.length = 0;
      const view = buildViewModel(state, L1, {
        selectedWizard: 'Gust',
        targeting: null,
      });
      expect(
        renderBoard(canvas, layout, view, { devicePixelRatio: 1 }),
      ).toBe(true);
      const drawnTexts = texts();
      expect(drawnTexts, `${kind} kind label`).toContain(kind);
      const intent = view.intentList.find((item) => item.kind === kind);
      expect(intent, `${kind} intent present`).toBeDefined();
      if (intent?.badge) {
        expect(drawnTexts).toContain(intent.badge);
      }
      if (intent?.damage !== null && intent?.damage !== undefined) {
        expect(drawnTexts).toContain(`−${intent.damage}`);
      }
    }
  });

  it('labels numeric HP and Core values, and keeps enemy IDs optional via Labels or non-persistent reveal', () => {
    const state = levelToGameState(L1);
    const labelsOff = buildViewModel(state, L1, {
      selectedWizard: 'Gust',
      targeting: null,
      labels: false,
    });
    renderBoard(canvas, layout, labelsOff, { devicePixelRatio: 1 });
    expect(texts()).toEqual(
      expect.arrayContaining(['Core 3/3', 'HP 1/1', 'HP 1/1', 'HP 1/1']),
    );
    expect(texts()).not.toContain('M1');

    // Non-persistent reveal via view-model selection (Labels setting stays off).
    recording.ops.length = 0;
    const revealedView = buildViewModel(state, L1, {
      selectedWizard: 'Gust',
      targeting: null,
      labels: false,
      revealLabels: true,
    });
    expect(revealedView.labels).toBe(false);
    expect(
      revealedView.entities
        .filter((entity) => entity.kind === 'enemy')
        .every((entity) => entity.showLabel),
    ).toBe(true);
    renderBoard(canvas, layout, revealedView, { devicePixelRatio: 1 });
    expect(texts()).toEqual(expect.arrayContaining(['M1', 'M2', 'M3']));

    // Renderer-level non-persistent reveal can target a single enemy.
    recording.ops.length = 0;
    renderBoard(canvas, layout, labelsOff, {
      devicePixelRatio: 1,
      revealedEnemyIds: ['M2'],
    });
    expect(texts()).toContain('M2');
    expect(texts()).not.toContain('M1');
    expect(texts()).not.toContain('M3');

    // Brute HP uses its full numeric value and segmented pips.
    recording.ops.length = 0;
    const bruteState = makeState({
      wizards: [{ name: 'Gust', tile: 'A1' }],
      enemies: [{ id: 'B1', kind: 'Brute', tile: 'D1', hp: 3, maxHp: 4 }],
      core: 'E1',
    });
    renderBoard(
      canvas,
      layout,
      buildViewModel(bruteState, L3, {
        selectedWizard: 'Gust',
        targeting: null,
      }),
      { devicePixelRatio: 1, labels: true },
    );
    expect(texts()).toEqual(expect.arrayContaining(['HP 3/4', 'B1']));
  });

  it('draws distinct shape plus color targeting cues for legal moves, Bolt, Swap, Ward, and Gale', () => {
    const state = levelToGameState(L3);

    const cases: Array<{
      readonly targeting: Parameters<typeof buildViewModel>[2]['targeting'];
      readonly wizard: string;
      readonly fill: string;
    }> = [
      {
        wizard: 'Gust',
        targeting: { kind: 'bolt', wizard: 'Gust' },
        fill: BOARD_COLORS.dangerSoft,
      },
      {
        wizard: 'Slipp',
        targeting: { kind: 'swap', wizard: 'Slipp' },
        fill: 'rgba(255, 185, 95, 0.25)',
      },
      {
        wizard: 'Bram',
        targeting: { kind: 'ward', wizard: 'Bram' },
        fill: 'rgba(52, 211, 153, 0.22)',
      },
    ];
    for (const item of cases) {
      recording.ops.length = 0;
      const view = buildViewModel(state, L3, {
        selectedWizard: item.wizard,
        targeting: item.targeting,
      });
      expect(view.targeting.legalTargetCoords.length).toBeGreaterThan(0);
      expect(
        renderBoard(canvas, layout, view, { devicePixelRatio: 1 }),
      ).toBe(true);
      const fills = recording.ops
        .filter((op) => op.op === 'fill')
        .map((op) => op.fillStyle);
      expect(fills).toContain(item.fill);
      // Target geometry includes shape cues beyond color (arc/strokeRect/lines).
      const shapeCalls =
        (recording.ctx.strokeRect as unknown as ReturnType<typeof vi.fn>).mock
          .calls.length +
        (recording.ctx.arc as unknown as ReturnType<typeof vi.fn>).mock.calls
          .length +
        (recording.ctx.lineTo as unknown as ReturnType<typeof vi.fn>).mock.calls
          .length;
      expect(shapeCalls).toBeGreaterThan(0);
    }

    // Legal move tiles carry a dashed tile ring shape cue in addition to color.
    recording.ops.length = 0;
    const moveView = buildViewModel(state, L3, {
      selectedWizard: 'Gust',
      targeting: null,
    });
    expect(moveView.legalMoves.length).toBeGreaterThan(0);
    renderBoard(canvas, layout, moveView, { devicePixelRatio: 1 });
    const fills = recording.ops
      .filter((op) => op.op === 'fill')
      .map((op) => op.fillStyle);
    expect(fills).toContain(BOARD_COLORS.tealSoft);
    expect(
      (recording.ctx.setLineDash as unknown as ReturnType<typeof vi.fn>).mock
        .calls.length,
    ).toBeGreaterThan(0);
  });
});
