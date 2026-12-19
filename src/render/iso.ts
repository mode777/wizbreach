import { BOARD_SIZE, DIRECTION_DELTAS } from '../rules/geometry';
import type { Coord, Direction } from '../rules/types';

/**
 * Pure isometric projection and picking geometry for the 5×5 board.
 *
 * All measurements are CSS pixels. The renderer keeps its backing store in
 * device pixels (DPR capped at 2) and draws in CSS-pixel coordinates via a
 * scale transform, so layout and picking stay in one coordinate space.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface RectLike {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export const BASELINE_VIEWPORT_WIDTH = 360;
export const BASELINE_VIEWPORT_HEIGHT = 640;
export const BASELINE_PAGE_PADDING = 12;
export const ISO_TOP_MARGIN = 26;
export const ISO_BOTTOM_MARGIN = 18;
export const MIN_TILE_WIDTH = 60;
export const MIN_HIT_SIZE = 44;
export const MAX_DPR = 2;
export const TILE_HEIGHT_RATIO = 0.5;

export interface IsoLayout {
  readonly tileWidth: number;
  readonly tileHeight: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly hitHalfWidth: number;
  readonly hitHalfHeight: number;
  readonly originX: number;
  readonly originY: number;
  readonly boardWidth: number;
  readonly boardHeight: number;
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  readonly topMargin: number;
}

export interface IsoLayoutOptions {
  readonly topMargin?: number;
  readonly bottomMargin?: number;
  readonly minTileWidth?: number;
}

export interface CanvasMetrics {
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly dpr: number;
  readonly pixelWidth: number;
  readonly pixelHeight: number;
}

/**
 * Build a layout that fills the supplied CSS width. Tiles never shrink below
 * `minTileWidth` (60 px by default); the padded hit diamond is at least 44 px
 * on both axes.
 */
export function createIsoLayout(
  cssWidth: number,
  options: IsoLayoutOptions = {},
): IsoLayout {
  const fallbackWidth =
    BASELINE_VIEWPORT_WIDTH - BASELINE_PAGE_PADDING * 2;
  const safeWidth =
    Number.isFinite(cssWidth) && cssWidth > 0 ? cssWidth : fallbackWidth;
  const minTileWidth = options.minTileWidth ?? MIN_TILE_WIDTH;
  const tileWidth = Math.max(minTileWidth, safeWidth / BOARD_SIZE);
  const tileHeight = tileWidth * TILE_HEIGHT_RATIO;
  const halfWidth = tileWidth / 2;
  const halfHeight = tileHeight / 2;
  const boardWidth = tileWidth * BOARD_SIZE;
  const boardHeight = tileHeight * BOARD_SIZE;
  const topMargin = options.topMargin ?? ISO_TOP_MARGIN;
  const bottomMargin = options.bottomMargin ?? ISO_BOTTOM_MARGIN;

  return {
    tileWidth,
    tileHeight,
    halfWidth,
    halfHeight,
    hitHalfWidth: Math.max(halfWidth, MIN_HIT_SIZE / 2),
    hitHalfHeight: Math.max(halfHeight, MIN_HIT_SIZE / 2),
    originX: boardWidth / 2,
    originY: topMargin + halfHeight,
    boardWidth,
    boardHeight,
    canvasWidth: boardWidth,
    canvasHeight: topMargin + boardHeight + bottomMargin,
    topMargin,
  };
}

/** Baseline layout for the 360 CSS px portrait viewport with 12 px gutters. */
export function baselineIsoLayout(
  viewportWidth: number = BASELINE_VIEWPORT_WIDTH,
): IsoLayout {
  return createIsoLayout(viewportWidth - BASELINE_PAGE_PADDING * 2);
}

/** Project a board coordinate (1..5, 1..5) to its tile center in CSS px. */
export function tileCenter(layout: IsoLayout, coord: Coord): Point {
  const u = coord.x - 1;
  const v = coord.y - 1;
  return {
    x: layout.originX + (u - v) * layout.halfWidth,
    y: layout.originY + (u + v) * layout.halfHeight,
  };
}

export const projectTile = tileCenter;

/**
 * Unit vector in CSS-pixel screen space pointing from a tile toward its
 * neighbor in the supplied board direction (e.g. N is y+1 in board space,
 * which projects down-left on the isometric board).
 */
export function directionScreenVector(
  layout: IsoLayout,
  direction: Direction,
): Point {
  const delta = DIRECTION_DELTAS[direction];
  const origin = tileCenter(layout, { x: 3, y: 3 });
  const neighbor = tileCenter(layout, {
    x: 3 + delta.x,
    y: 3 + delta.y,
  });
  const dx = neighbor.x - origin.x;
  const dy = neighbor.y - origin.y;
  const length = Math.hypot(dx, dy);
  if (length <= 0) {
    return { x: 0, y: 0 };
  }
  return { x: dx / length, y: dy / length };
}

/** Project a board coordinate to its diamond vertices [top, right, bottom, left]. */
export function tileVertices(
  layout: IsoLayout,
  coord: Coord,
): readonly [Point, Point, Point, Point] {
  const center = tileCenter(layout, coord);
  return [
    { x: center.x, y: center.y - layout.halfHeight },
    { x: center.x + layout.halfWidth, y: center.y },
    { x: center.x, y: center.y + layout.halfHeight },
    { x: center.x - layout.halfWidth, y: center.y },
  ];
}

/** Padded hit diamond vertices used for picking (≥44 px on both axes). */
export function hitVertices(
  layout: IsoLayout,
  coord: Coord,
): readonly [Point, Point, Point, Point] {
  const center = tileCenter(layout, coord);
  return [
    { x: center.x, y: center.y - layout.hitHalfHeight },
    { x: center.x + layout.hitHalfWidth, y: center.y },
    { x: center.x, y: center.y + layout.hitHalfHeight },
    { x: center.x - layout.hitHalfWidth, y: center.y },
  ];
}

function insideDiamond(
  point: Point,
  center: Point,
  halfWidth: number,
  halfHeight: number,
): boolean {
  if (halfWidth <= 0 || halfHeight <= 0) {
    return false;
  }
  const dx = Math.abs(point.x - center.x) / halfWidth;
  const dy = Math.abs(point.y - center.y) / halfHeight;
  return dx + dy <= 1 + 1e-9;
}

/**
 * Map a CSS-pixel point to a tile coordinate using padded diamonds. When
 * padded hit regions overlap, the nearest tile center wins; exact/near ties
 * break deterministically to the lower y, then lower x coordinate.
 */
export function pickTile(layout: IsoLayout, point: Point): Coord | null {
  let best: { readonly coord: Coord; readonly distanceSq: number } | null = null;
  const tieEpsilon = 1e-6;

  for (let y = 1; y <= BOARD_SIZE; y += 1) {
    for (let x = 1; x <= BOARD_SIZE; x += 1) {
      const coord: Coord = { x, y };
      const center = tileCenter(layout, coord);
      if (
        !insideDiamond(
          point,
          center,
          layout.hitHalfWidth,
          layout.hitHalfHeight,
        )
      ) {
        continue;
      }
      const dx = point.x - center.x;
      const dy = point.y - center.y;
      const distanceSq = dx * dx + dy * dy;
      if (best === null || distanceSq < best.distanceSq - tieEpsilon) {
        best = { coord, distanceSq };
      } else if (
        Math.abs(distanceSq - best.distanceSq) <= tieEpsilon &&
        (coord.y < best.coord.y ||
          (coord.y === best.coord.y && coord.x < best.coord.x))
      ) {
        best = { coord, distanceSq };
      }
    }
  }

  return best ? best.coord : null;
}

/** Convert client (viewport) coordinates into the board's CSS-pixel space. */
export function clientPointToBoardPoint(
  clientX: number,
  clientY: number,
  rect: RectLike,
  canvasWidth: number,
  canvasHeight: number,
): Point {
  const scaleX = rect.width > 0 ? canvasWidth / rect.width : 1;
  const scaleY = rect.height > 0 ? canvasHeight / rect.height : 1;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}

/** Convert a client tap/click directly to a board tile (or null outside). */
export function pickTileFromClient(
  layout: IsoLayout,
  clientX: number,
  clientY: number,
  rect: RectLike,
): Coord | null {
  const point = clientPointToBoardPoint(
    clientX,
    clientY,
    rect,
    layout.canvasWidth,
    layout.canvasHeight,
  );
  return pickTile(layout, point);
}

/** Clamp the device pixel ratio to [1, 2] per GDD §10.6. */
export function capDevicePixelRatio(dpr: number | undefined): number {
  if (dpr === undefined || !Number.isFinite(dpr) || dpr <= 0) {
    return 1;
  }
  return Math.min(MAX_DPR, Math.max(1, dpr));
}

/** Compute backing-store dimensions from CSS size and the capped DPR. */
export function computeCanvasMetrics(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number | undefined,
): CanvasMetrics {
  const dpr = capDevicePixelRatio(devicePixelRatio);
  return {
    cssWidth,
    cssHeight,
    dpr,
    pixelWidth: Math.max(1, Math.round(cssWidth * dpr)),
    pixelHeight: Math.max(1, Math.round(cssHeight * dpr)),
  };
}

/** Convert a device-pixel coordinate back to CSS pixels for DPR-aware tests. */
export function backingToCssPoint(point: Point, dpr: number): Point {
  const scale = capDevicePixelRatio(dpr);
  return { x: point.x / scale, y: point.y / scale };
}
