import { vi } from 'vitest';

export interface FakeCanvasContext extends CanvasRenderingContext2D {
  __calls: Record<string, ReturnType<typeof vi.fn>>;
}

export function createFakeContext(): FakeCanvasContext {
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
    __calls: calls,
  };
  return ctx as unknown as FakeCanvasContext;
}

export function installFakeCanvas(): {
  ctx: FakeCanvasContext;
  restore: () => void;
} {
  const ctx = createFakeContext();
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = vi.fn(
    () => ctx,
  ) as unknown as HTMLCanvasElement['getContext'];
  return {
    ctx,
    restore: () => {
      HTMLCanvasElement.prototype.getContext = original;
    },
  };
}

export function fillTextValues(ctx: FakeCanvasContext): string[] {
  return (ctx.__calls.fillText?.mock.calls ?? []).map((args) =>
    String(args[0]),
  );
}
