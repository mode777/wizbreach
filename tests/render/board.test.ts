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
