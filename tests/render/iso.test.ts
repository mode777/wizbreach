import { describe, expect, it } from 'vitest';
import {
  BASELINE_VIEWPORT_WIDTH,
  backingToCssPoint,
  baselineIsoLayout,
  capDevicePixelRatio,
  clientPointToBoardPoint,
  computeCanvasMetrics,
  createIsoLayout,
  directionScreenVector,
  hitVertices,
  pickTile,
  pickTileFromClient,
  projectTile,
  tileCenter,
  tileVertices,
} from '../../src/render/iso';
import { DIRECTIONS, DIRECTION_DELTAS, allCoords } from '../../src/rules/geometry';
import type { Coord } from '../../src/rules/types';

describe('isometric baseline geometry (T1)', () => {
  it('gives at least 92% board width and 60 px tiles at the 360 px baseline', () => {
    const layout = baselineIsoLayout(BASELINE_VIEWPORT_WIDTH);
    expect(layout.boardWidth).toBeGreaterThanOrEqual(
      BASELINE_VIEWPORT_WIDTH * 0.92,
    );
    expect(layout.tileWidth).toBeGreaterThanOrEqual(60);
    expect(layout.boardWidth).toBeCloseTo(layout.tileWidth * 5, 6);
    expect(layout.canvasWidth).toBe(layout.boardWidth);
    expect(layout.canvasHeight).toBeGreaterThan(layout.boardHeight);
  });

  it('pads diamond hit regions to at least 44 px on both axes', () => {
    const layout = baselineIsoLayout();
    expect(layout.hitHalfWidth * 2).toBeGreaterThanOrEqual(44);
    expect(layout.hitHalfHeight * 2).toBeGreaterThanOrEqual(44);
    const vertices = hitVertices(layout, { x: 3, y: 3 });
    const xs = vertices.map((point) => point.x);
    const ys = vertices.map((point) => point.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(44);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThanOrEqual(44);
  });

  it('never shrinks tiles below 60 px', () => {
    const layout = createIsoLayout(200);
    expect(layout.tileWidth).toBe(60);
    expect(layout.boardWidth).toBe(300);
  });
});

describe('isometric projection and picking (T1)', () => {
  const layout = baselineIsoLayout();

  it('projects tile centers and round-trips every tile', () => {
    const coords = allCoords();
    expect(coords).toHaveLength(25);
    for (const coord of coords) {
      const center = tileCenter(layout, coord);
      expect(projectTile(layout, coord)).toEqual(center);
      expect(pickTile(layout, center)).toEqual(coord);
    }
  });

  it('places tile centers and diamond edges at expected positions', () => {
    const top = tileCenter(layout, { x: 1, y: 1 });
    expect(top).toEqual({ x: layout.originX, y: layout.originY });
    expect(tileCenter(layout, { x: 2, y: 1 })).toEqual({
      x: layout.originX + layout.halfWidth,
      y: layout.originY + layout.halfHeight,
    });
    expect(tileCenter(layout, { x: 1, y: 2 })).toEqual({
      x: layout.originX - layout.halfWidth,
      y: layout.originY + layout.halfHeight,
    });

    const coord: Coord = { x: 3, y: 3 };
    const center = tileCenter(layout, coord);
    const [topVertex, rightVertex, bottomVertex, leftVertex] =
      tileVertices(layout, coord);
    expect(topVertex).toEqual({
      x: center.x,
      y: center.y - layout.halfHeight,
    });
    expect(rightVertex).toEqual({
      x: center.x + layout.halfWidth,
      y: center.y,
    });
    expect(bottomVertex).toEqual({
      x: center.x,
      y: center.y + layout.halfHeight,
    });
    expect(leftVertex).toEqual({
      x: center.x - layout.halfWidth,
      y: center.y,
    });

    // Points on the inner side of each edge midpoint still resolve to the tile.
    const edgeMidpoints = [
      {
        x: (topVertex.x + rightVertex.x) / 2,
        y: (topVertex.y + rightVertex.y) / 2,
      },
      {
        x: (rightVertex.x + bottomVertex.x) / 2,
        y: (rightVertex.y + bottomVertex.y) / 2,
      },
      {
        x: (bottomVertex.x + leftVertex.x) / 2,
        y: (bottomVertex.y + leftVertex.y) / 2,
      },
      {
        x: (leftVertex.x + topVertex.x) / 2,
        y: (leftVertex.y + topVertex.y) / 2,
      },
    ];
    for (const edgeMidpoint of edgeMidpoints) {
      const point = {
        x: center.x + (edgeMidpoint.x - center.x) * 0.6,
        y: center.y + (edgeMidpoint.y - center.y) * 0.6,
      };
      expect(pickTile(layout, point)).toEqual(coord);
    }
  });

  it('returns null for points outside every padded diamond', () => {
    expect(pickTile(layout, { x: -50, y: -50 })).toBeNull();
    expect(pickTile(layout, { x: layout.canvasWidth + 40, y: 40 })).toBeNull();
    expect(
      pickTile(layout, { x: 10, y: layout.canvasHeight + 40 }),
    ).toBeNull();
    const center = tileCenter(layout, { x: 5, y: 5 });
    expect(
      pickTile(layout, {
        x: center.x + layout.halfWidth * 3,
        y: center.y + layout.halfHeight * 3,
      }),
    ).toBeNull();
  });

  it('accepts hits in the vertical padding beyond the visual diamond', () => {
    const coord: Coord = { x: 1, y: 1 };
    const center = tileCenter(layout, coord);
    const paddedPoint = {
      x: center.x,
      y: center.y - layout.halfHeight - 2,
    };
    expect(layout.halfHeight).toBeLessThan(layout.hitHalfHeight);
    expect(pickTile(layout, paddedPoint)).toEqual(coord);
  });

  it('breaks nearest-center ties deterministically', () => {
    const a = tileCenter(layout, { x: 1, y: 1 });
    const b = tileCenter(layout, { x: 2, y: 1 });
    const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const first = pickTile(layout, midpoint);
    expect(first).toEqual({ x: 1, y: 1 });
    for (let index = 0; index < 5; index += 1) {
      expect(pickTile(layout, midpoint)).toEqual(first);
    }

    const c = tileCenter(layout, { x: 1, y: 2 });
    const verticalMidpoint = { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 };
    expect(pickTile(layout, verticalMidpoint)).toEqual({ x: 1, y: 1 });
  });

  it('aligns direction screen vectors with projected neighbor tiles', () => {
    const origin = tileCenter(layout, { x: 3, y: 3 });
    for (const direction of DIRECTIONS) {
      const delta = DIRECTION_DELTAS[direction];
      const neighbor = tileCenter(layout, {
        x: 3 + delta.x,
        y: 3 + delta.y,
      });
      const expectedDx = neighbor.x - origin.x;
      const expectedDy = neighbor.y - origin.y;
      const expectedLength = Math.hypot(expectedDx, expectedDy);
      const vector = directionScreenVector(layout, direction);
      expect(vector.x).toBeCloseTo(expectedDx / expectedLength, 6);
      expect(vector.y).toBeCloseTo(expectedDy / expectedLength, 6);
      expect(Math.hypot(vector.x, vector.y)).toBeCloseTo(1, 6);
    }
  });
});

describe('CSS rect and DPR coordinate mapping (T1)', () => {
  const layout = baselineIsoLayout();

  it('converts client coordinates through a scaled CSS rect to the right tile', () => {
    const coord: Coord = { x: 4, y: 2 };
    const center = tileCenter(layout, coord);
    const rect = {
      left: 10,
      top: 20,
      width: layout.canvasWidth,
      height: layout.canvasHeight,
    };
    const boardPoint = clientPointToBoardPoint(
      rect.left + center.x,
      rect.top + center.y,
      rect,
      layout.canvasWidth,
      layout.canvasHeight,
    );
    expect(boardPoint.x).toBeCloseTo(center.x, 6);
    expect(boardPoint.y).toBeCloseTo(center.y, 6);
    expect(
      pickTileFromClient(
        layout,
        rect.left + center.x,
        rect.top + center.y,
        rect,
      ),
    ).toEqual(coord);

    const doubleRect = {
      left: 30,
      top: 40,
      width: layout.canvasWidth * 2,
      height: layout.canvasHeight * 2,
    };
    expect(
      pickTileFromClient(
        layout,
        doubleRect.left + center.x * 2,
        doubleRect.top + center.y * 2,
        doubleRect,
      ),
    ).toEqual(coord);
  });

  it('caps DPR at 2 and sizes the backing store from CSS size', () => {
    expect(capDevicePixelRatio(undefined)).toBe(1);
    expect(capDevicePixelRatio(0.5)).toBe(1);
    expect(capDevicePixelRatio(1.5)).toBe(1.5);
    expect(capDevicePixelRatio(3)).toBe(2);

    const metrics = computeCanvasMetrics(336, 212, 3);
    expect(metrics.dpr).toBe(2);
    expect(metrics.pixelWidth).toBe(672);
    expect(metrics.pixelHeight).toBe(424);
    expect(backingToCssPoint({ x: 400, y: 200 }, 2)).toEqual({
      x: 200,
      y: 100,
    });
  });
});
