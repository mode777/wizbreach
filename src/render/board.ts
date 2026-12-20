import { allCoords } from '../rules/geometry';
import type { Coord } from '../rules/types';
import {
  computeCanvasMetrics,
  tileCenter,
  tileVertices,
  type IsoLayout,
  type Point,
} from './iso';
import { BOARD_COLORS, GILDED_CORE_COLORS } from './theme';
import {
  drawHighlights,
  drawIntentOverlays,
  drawUnits,
} from './units';
import type { GameViewModel } from './viewModel';

function fillPolygon(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  fill: string,
  stroke?: string,
  lineWidth = 1,
): void {
  const first = points[0];
  if (!first) {
    return;
  }
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let index = 1; index < points.length; index += 1) {
    const point = points[index];
    if (point) {
      ctx.lineTo(point.x, point.y);
    }
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawFloor(ctx: CanvasRenderingContext2D, layout: IsoLayout): void {
  const coords = allCoords().sort(
    (a, b) => a.x + a.y - (b.x + b.y) || a.y - b.y || a.x - b.x,
  );
  for (const coord of coords) {
    const fill =
      (coord.x + coord.y) % 2 === 0
        ? BOARD_COLORS.floorLight
        : BOARD_COLORS.floorDark;
    fillPolygon(
      ctx,
      tileVertices(layout, coord),
      fill,
      BOARD_COLORS.floorStroke,
      1.2,
    );
  }
}

function drawPrism(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  coord: Coord,
  height: number,
  top: string,
  left: string,
  right: string,
  stroke: string,
): void {
  const center = tileCenter(layout, coord);
  const hw = layout.halfWidth * 0.72;
  const hh = layout.halfHeight * 0.72;

  const topCenter = { x: center.x, y: center.y - height };
  const topDiamond: readonly Point[] = [
    { x: topCenter.x, y: topCenter.y - hh },
    { x: topCenter.x + hw, y: topCenter.y },
    { x: topCenter.x, y: topCenter.y + hh },
    { x: topCenter.x - hw, y: topCenter.y },
  ];
  const leftFace: readonly Point[] = [
    { x: center.x - hw, y: topCenter.y },
    { x: center.x, y: topCenter.y + hh },
    { x: center.x, y: center.y + hh },
    { x: center.x - hw, y: center.y },
  ];
  const rightFace: readonly Point[] = [
    { x: center.x, y: topCenter.y + hh },
    { x: center.x + hw, y: topCenter.y },
    { x: center.x + hw, y: center.y },
    { x: center.x, y: center.y + hh },
  ];

  fillPolygon(ctx, leftFace, left, stroke, 1.2);
  fillPolygon(ctx, rightFace, right, stroke, 1.2);
  fillPolygon(ctx, topDiamond, top, stroke, 1.2);
}

function drawWalls(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  view: GameViewModel,
): void {
  for (const wall of view.walls) {
    drawPrism(
      ctx,
      layout,
      wall,
      18,
      BOARD_COLORS.wallTop,
      BOARD_COLORS.wallLeft,
      BOARD_COLORS.wallRight,
      BOARD_COLORS.wallStroke,
    );
  }
}

function drawRifts(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  view: GameViewModel,
): void {
  for (const rift of view.rifts) {
    fillPolygon(
      ctx,
      tileVertices(layout, rift),
      BOARD_COLORS.riftCore,
      BOARD_COLORS.riftRim,
      2,
    );
    const center = tileCenter(layout, rift);
    ctx.save();
    ctx.strokeStyle = BOARD_COLORS.riftRim;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.ellipse(
      center.x,
      center.y,
      layout.halfWidth * 0.42,
      layout.halfHeight * 0.42,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();
  }
}

function drawCore(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  view: GameViewModel,
  gilded: boolean,
): void {
  const hp = view.core.hp;
  const max = view.core.max;
  const hot = gilded ? GILDED_CORE_COLORS.coreHot : BOARD_COLORS.coreHot;
  const gold = gilded ? GILDED_CORE_COLORS.coreGold : BOARD_COLORS.coreGold;
  const dark = gilded ? GILDED_CORE_COLORS.coreDark : BOARD_COLORS.coreDark;
  const glowSoft = gilded
    ? GILDED_CORE_COLORS.glowSoft
    : BOARD_COLORS.goldSoft;
  ctx.save();
  if (hp <= 0) {
    ctx.globalAlpha = 0.45;
  }
  drawPrism(
    ctx,
    layout,
    view.coreCoord,
    26,
    hot,
    gold,
    dark,
    dark,
  );
  const center = tileCenter(layout, view.coreCoord);
  const glowY = center.y - 28;
  ctx.beginPath();
  ctx.arc(center.x, glowY, 9, 0, Math.PI * 2);
  ctx.fillStyle = glowSoft;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(center.x, glowY, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = hot;
  ctx.fill();

  if (hp > 0 && hp * 2 <= max) {
    ctx.strokeStyle = BOARD_COLORS.floorStroke;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(center.x - 6, glowY + 6);
    ctx.lineTo(center.x - 1, glowY + 12);
    ctx.lineTo(center.x + 4, glowY + 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWard(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  view: GameViewModel,
): void {
  if (!view.ward) {
    return;
  }
  ctx.save();
  ctx.globalAlpha = 0.8;
  drawPrism(
    ctx,
    layout,
    view.ward,
    16,
    BOARD_COLORS.wardLight,
    BOARD_COLORS.wardMid,
    BOARD_COLORS.wardDark,
    BOARD_COLORS.wardLight,
  );
  ctx.restore();
}

export interface DrawBoardOptions {
  readonly labels?: boolean;
  readonly gilded?: boolean;
}

/** Draw the full Canvas2D scene in CSS-pixel coordinates. */
export function drawBoard(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  view: GameViewModel,
  options: DrawBoardOptions = {},
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawFloor(ctx, layout);
  drawHighlights(ctx, layout, view);
  drawWalls(ctx, layout, view);
  drawRifts(ctx, layout, view);
  drawCore(ctx, layout, view, options.gilded === true);
  drawWard(ctx, layout, view);
  drawUnits(ctx, layout, view, options.labels ?? view.labels);
  drawIntentOverlays(ctx, layout, view);
  ctx.restore();
}


export interface RenderBoardOptions {
  readonly devicePixelRatio?: number;
  readonly labels?: boolean;
  readonly gilded?: boolean;
}

/**
 * Size the canvas backing store (DPR capped at 2), draw the board, and return
 * the layout used. Returns false when no 2D context is available.
 */
export function renderBoard(
  canvas: HTMLCanvasElement,
  layout: IsoLayout,
  view: GameViewModel,
  options: RenderBoardOptions = {},
): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return false;
  }
  const dpr =
    options.devicePixelRatio ??
    (typeof window !== 'undefined' ? window.devicePixelRatio : 1);
  const metrics = computeCanvasMetrics(
    layout.canvasWidth,
    layout.canvasHeight,
    dpr,
  );
  if (canvas.width !== metrics.pixelWidth) {
    canvas.width = metrics.pixelWidth;
  }
  if (canvas.height !== metrics.pixelHeight) {
    canvas.height = metrics.pixelHeight;
  }
  ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
  ctx.clearRect(0, 0, layout.canvasWidth, layout.canvasHeight);
  drawBoard(ctx, layout, view, {
    labels: options.labels,
    gilded: options.gilded,
  });
  return true;
}
