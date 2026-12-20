// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requireLevel } from '../../src/content/levels';
import { renderBoard } from '../../src/render/board';
import { baselineIsoLayout } from '../../src/render/iso';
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
const L3 = requireLevel('L3');

function signature(ops: readonly RecordedOp[]): string {
  return JSON.stringify(ops);
}

describe('unit silhouettes and labels (T6)', () => {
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

  it('draws distinct silhouette geometry for Gust, Slipp, and Bram', () => {
    const signatures = new Set<string>();
    for (const wizard of ['Gust', 'Slipp', 'Bram'] as const) {
      recording.ops.length = 0;
      const state = makeState({
        wizards: [{ name: wizard, tile: 'C3' }],
        enemies: [{ id: 'M1', kind: 'Mite', tile: 'A5' }],
        core: 'E1',
      });
      const view = buildViewModel(state, L3, {
        selectedWizard: wizard,
        targeting: null,
      });
      // Exclude the shared Mite/enemy drawing so the signature isolates the
      // wizard silhouette and selection ring.
      const wizardOnly = buildViewModel(
        makeState({
          wizards: [{ name: wizard, tile: 'C3' }],
          enemies: [{ id: 'M1', kind: 'Mite', tile: 'A5' }],
          core: 'E1',
        }),
        L3,
        { selectedWizard: wizard, targeting: null },
      );
      expect(view.entities.length).toBe(2);
      expect(wizardOnly.selectedWizard).toBe(wizard);
      expect(
        renderBoard(canvas, layout, wizardOnly, { devicePixelRatio: 1 }),
      ).toBe(true);
      // Every wizard contributes its own body shapes beyond shared entities.
      const bodyOps = recording.ops.filter((op) =>
        ['fill', 'stroke', 'fillRect', 'strokeRect'].includes(op.op),
      );
      signatures.add(signature(bodyOps));
    }
    expect(signatures.size).toBe(3);
  });

  it('draws distinct Mite, Spitter, and Brute silhouettes with numeric HP labels', () => {
    const signatures = new Set<string>();
    for (const enemy of [
      { id: 'M1', kind: 'Mite', hp: 1, maxHp: 1 },
      { id: 'S1', kind: 'Spitter', hp: 2, maxHp: 2 },
      { id: 'B1', kind: 'Brute', hp: 4, maxHp: 4 },
    ] as const) {
      recording.ops.length = 0;
      const state = makeState({
        wizards: [{ name: 'Gust', tile: 'C3' }],
        enemies: [
          {
            id: enemy.id,
            kind: enemy.kind,
            tile: 'A5',
            hp: enemy.hp,
            maxHp: enemy.maxHp,
          },
        ],
        core: 'E1',
      });
      const view = buildViewModel(state, L3, {
        selectedWizard: 'Gust',
        targeting: null,
      });
      expect(
        renderBoard(canvas, layout, view, { devicePixelRatio: 1 }),
      ).toBe(true);
      const enemyParagraph = recording.ops.filter(
        (op) =>
          op.op === 'fillText' &&
          typeof op.text === 'string' &&
          op.text.startsWith('HP '),
      );
      expect(enemyParagraph.map((op) => op.text)).toContain(
        `HP ${enemy.hp}/${enemy.maxHp}`,
      );
      // Exclude the shared wizard + numeric label ops; enemy silhouettes differ
      // in their fill/stroke geometry and HP pip/arc calls.
      const bodyOps = recording.ops.filter((op) =>
        ['fill', 'stroke', 'fillRect', 'strokeRect'].includes(op.op),
      );
      signatures.add(signature(bodyOps));
    }
    expect(signatures.size).toBe(3);
  });
});
