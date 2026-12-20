import type { Coord } from '../rules/types';
import {
  tileCenter,
  type IsoLayout,
  type Point,
} from './iso';
import { BOARD_COLORS } from './theme';
import type { BoardEntityView, GameViewModel, IntentView } from './viewModel';
import type { GaleTrajectoryView } from './viewModel';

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

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  coord: Coord,
  fill: string,
  stroke: string | undefined,
  lineWidth: number,
  scale = 1,
): void {
  const center = tileCenter(layout, coord);
  const points: readonly Point[] = [
    { x: center.x, y: center.y - layout.halfHeight * scale },
    { x: center.x + layout.halfWidth * scale, y: center.y },
    { x: center.x, y: center.y + layout.halfHeight * scale },
    { x: center.x - layout.halfWidth * scale, y: center.y },
  ];
  fillPolygon(ctx, points, fill, stroke, lineWidth);
}

function drawTileRing(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  coord: Coord,
  stroke: string,
  lineWidth: number,
  scale = 0.88,
  dashed = false,
): void {
  const center = tileCenter(layout, coord);
  const points: readonly Point[] = [
    { x: center.x, y: center.y - layout.halfHeight * scale },
    { x: center.x + layout.halfWidth * scale, y: center.y },
    { x: center.x, y: center.y + layout.halfHeight * scale },
    { x: center.x - layout.halfWidth * scale, y: center.y },
  ];
  ctx.save();
  if (dashed) {
    ctx.setLineDash([4, 3]);
  }
  const first = points[0];
  if (first) {
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    for (let index = 1; index < points.length; index += 1) {
      const point = points[index];
      if (point) {
        ctx.lineTo(point.x, point.y);
      }
    }
    ctx.closePath();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function drawSelectionRing(
  ctx: CanvasRenderingContext2D,
  center: Point,
  color: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + 4, 15, 8, 0, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawTargetReticle(
  ctx: CanvasRenderingContext2D,
  center: Point,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(center.x - 16, center.y - 10);
  ctx.lineTo(center.x - 16, center.y - 18);
  ctx.lineTo(center.x - 8, center.y - 18);
  ctx.moveTo(center.x + 16, center.y - 10);
  ctx.lineTo(center.x + 16, center.y - 18);
  ctx.lineTo(center.x + 8, center.y - 18);
  ctx.moveTo(center.x - 16, center.y + 10);
  ctx.lineTo(center.x - 16, center.y + 18);
  ctx.lineTo(center.x - 8, center.y + 18);
  ctx.moveTo(center.x + 16, center.y + 10);
  ctx.lineTo(center.x + 16, center.y + 18);
  ctx.lineTo(center.x + 8, center.y + 18);
  ctx.stroke();
  ctx.restore();
}

function drawHpPips(
  ctx: CanvasRenderingContext2D,
  center: Point,
  filled: number,
  total: number,
): void {
  if (total <= 0) {
    return;
  }
  const spacing = 7;
  const startX = center.x - ((total - 1) * spacing) / 2;
  const y = center.y + 16;
  for (let index = 0; index < total; index += 1) {
    ctx.beginPath();
    ctx.arc(startX + index * spacing, y, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = index < filled ? BOARD_COLORS.dangerLight : BOARD_COLORS.surface;
    ctx.fill();
    ctx.strokeStyle = index < filled ? BOARD_COLORS.ivory : BOARD_COLORS.disabled;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

function drawWizard(
  ctx: CanvasRenderingContext2D,
  center: Point,
  entity: BoardEntityView,
): void {
  const lift = entity.selected ? -6 : 0;
  const x = center.x;
  const y = center.y + lift;

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + 5, 13, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(5, 4, 14, 0.45)';
  ctx.fill();

  if (entity.selected) {
    drawSelectionRing(ctx, center, BOARD_COLORS.teal);
  }

  if (entity.name === 'Gust') {
    // Broad shoulders + bellows staff silhouette.
    fillPolygon(
      ctx,
      [
        { x: x - 12, y: y + 2 },
        { x: x - 9, y: y - 16 },
        { x: x + 9, y: y - 16 },
        { x: x + 12, y: y + 2 },
      ],
      BOARD_COLORS.wizardMain,
      BOARD_COLORS.wizardLight,
      1.4,
    );
    ctx.beginPath();
    ctx.arc(x, y - 20, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = BOARD_COLORS.wizardMain;
    ctx.fill();
    ctx.strokeStyle = BOARD_COLORS.wizardLight;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = BOARD_COLORS.brass;
    ctx.fillRect(x + 10, y - 24, 4, 28);
    ctx.beginPath();
    ctx.arc(x + 12, y - 25, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (entity.name === 'Slipp') {
    // Lanky body, offset scarf, twin rings silhouette.
    fillPolygon(
      ctx,
      [
        { x: x - 7, y: y + 2 },
        { x: x - 5, y: y - 16 },
        { x: x + 5, y: y - 16 },
        { x: x + 7, y: y + 2 },
      ],
      BOARD_COLORS.wizardDark,
      BOARD_COLORS.wizardLight,
      1.3,
    );
    ctx.beginPath();
    ctx.arc(x, y - 20, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = BOARD_COLORS.wizardMain;
    ctx.fill();
    ctx.strokeStyle = BOARD_COLORS.wizardLight;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = BOARD_COLORS.gold;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 13);
    ctx.lineTo(x + 6, y - 9);
    ctx.stroke();
    ctx.strokeStyle = BOARD_COLORS.teal;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x + 11, y - 20, 3.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - 11, y - 16, 3.5, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Bram: squat brick-shaped pack + trowel shield silhouette.
    ctx.fillStyle = BOARD_COLORS.wizardDark;
    ctx.fillRect(x - 11, y - 16, 22, 18);
    ctx.strokeStyle = BOARD_COLORS.wizardLight;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(x - 11, y - 16, 22, 18);
    ctx.beginPath();
    ctx.arc(x, y - 20, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = BOARD_COLORS.wizardMain;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = BOARD_COLORS.brass;
    ctx.fillRect(x - 16, y - 12, 6, 13);
    ctx.strokeStyle = BOARD_COLORS.ink;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x - 16, y - 12, 6, 13);
  }
  ctx.restore();
}

function drawMite(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.strokeStyle = BOARD_COLORS.dangerLight;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y - 7);
  ctx.lineTo(x - 4, y - 13);
  ctx.moveTo(x, y - 7);
  ctx.lineTo(x + 4, y - 13);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y - 4, 8, 0, Math.PI * 2);
  ctx.fillStyle = BOARD_COLORS.enemyMain;
  ctx.fill();
  ctx.strokeStyle = BOARD_COLORS.ivory;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.fillStyle = BOARD_COLORS.ivory;
  ctx.beginPath();
  ctx.arc(x - 3, y - 5, 1.8, 0, Math.PI * 2);
  ctx.arc(x + 3, y - 5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = BOARD_COLORS.enemyDark;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 5, y + 2);
  ctx.lineTo(x - 7, y + 6);
  ctx.moveTo(x, y + 3);
  ctx.lineTo(x, y + 7);
  ctx.moveTo(x + 5, y + 2);
  ctx.lineTo(x + 7, y + 6);
  ctx.stroke();
  ctx.restore();
}

function drawSpitter(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y - 3, 10, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = BOARD_COLORS.enemyMain;
  ctx.fill();
  ctx.strokeStyle = BOARD_COLORS.ivory;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.fillStyle = BOARD_COLORS.enemyLight;
  ctx.fillRect(x + 8, y - 6, 9, 5);
  ctx.strokeStyle = BOARD_COLORS.ivory;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 8, y - 6, 9, 5);

  ctx.fillStyle = BOARD_COLORS.ivory;
  ctx.beginPath();
  ctx.arc(x - 4, y - 5, 1.7, 0, Math.PI * 2);
  ctx.arc(x + 2, y - 5, 1.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = BOARD_COLORS.enemyDark;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 6, y + 4);
  ctx.lineTo(x - 8, y + 8);
  ctx.moveTo(x + 4, y + 4);
  ctx.lineTo(x + 6, y + 8);
  ctx.stroke();
  ctx.restore();
}

function drawBrute(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.fillStyle = BOARD_COLORS.enemyDark;
  ctx.fillRect(x - 10, y - 14, 20, 17);
  ctx.strokeStyle = BOARD_COLORS.ivory;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x - 10, y - 14, 20, 17);

  ctx.fillStyle = BOARD_COLORS.enemyMain;
  ctx.fillRect(x - 6, y - 20, 12, 7);
  ctx.strokeRect(x - 6, y - 20, 12, 7);

  ctx.fillStyle = BOARD_COLORS.ivory;
  ctx.beginPath();
  ctx.arc(x - 2.5, y - 16.5, 1.4, 0, Math.PI * 2);
  ctx.arc(x + 2.5, y - 16.5, 1.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = BOARD_COLORS.enemyMain;
  ctx.fillRect(x - 16, y - 11, 6, 12);
  ctx.fillRect(x + 10, y - 11, 6, 12);
  ctx.strokeRect(x - 16, y - 11, 6, 12);
  ctx.strokeRect(x + 10, y - 11, 6, 12);
  ctx.restore();
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  center: Point,
  entity: BoardEntityView,
  targeted: boolean,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + 5, 11, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(5, 4, 14, 0.4)';
  ctx.fill();

  if (entity.enemyKind === 'Spitter') {
    drawSpitter(ctx, center.x, center.y);
  } else if (entity.enemyKind === 'Brute') {
    drawBrute(ctx, center.x, center.y);
  } else {
    drawMite(ctx, center.x, center.y);
  }
  drawHpPips(ctx, center, entity.hpPips, entity.maxHpPips);
  if (targeted) {
    drawTargetReticle(ctx, center, BOARD_COLORS.teal);
  }
  ctx.restore();
}

function drawEnemyIdLabel(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  center: Point,
  idLabel: string,
): void {
  const width = Math.max(20, idLabel.length * 6 + 8);
  const height = 14;
  const x = Math.min(
    Math.max(center.x - width / 2, 2),
    layout.canvasWidth - width - 2,
  );
  const y = Math.max(2, center.y - 52);
  ctx.save();
  ctx.fillStyle = BOARD_COLORS.labelBg;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = BOARD_COLORS.enemyLight;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, width, height);
  ctx.fillStyle = BOARD_COLORS.ivory;
  ctx.font = 'bold 9px "Source Code Pro", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(idLabel, x + width / 2, y + height / 2 + 0.5);
  ctx.restore();
}

export function drawGaleTrajectory(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  view: GameViewModel,
  trajectory: GaleTrajectoryView,
): void {
  if (!trajectory.legal) {
    return;
  }
  const targetEntity = view.entities.find(
    (entity) => entity.kind === 'enemy' && entity.id === trajectory.targetId,
  );
  const origin = targetEntity ? tileCenter(layout, targetEntity.coord) : null;
  let previous = origin;
  for (const coord of trajectory.path) {
    const center = tileCenter(layout, coord);
    if (previous && previous.x >= 0 && previous.y >= 0) {
      drawDottedLine(ctx, previous, center, BOARD_COLORS.trajectory);
    }
    drawDiamond(
      ctx,
      layout,
      coord,
      BOARD_COLORS.trajectorySoft,
      BOARD_COLORS.trajectory,
      1.8,
      0.72,
    );
    previous = center;
  }
  for (const marker of trajectory.markers) {
    const center = tileCenter(layout, marker.coord);
    if (marker.kind === 'collision') {
      drawTileRing(ctx, layout, marker.coord, BOARD_COLORS.danger, 2.4, 0.78);
    } else if (marker.kind === 'rift') {
      drawTileRing(
        ctx,
        layout,
        marker.coord,
        BOARD_COLORS.riftGlow,
        2.6,
        0.82,
      );
      drawDiamond(
        ctx,
        layout,
        marker.coord,
        'rgba(139, 92, 246, 0.28)',
        BOARD_COLORS.riftGlow,
        1.8,
        0.6,
      );
    } else if (marker.kind === 'stop') {
      drawTileRing(ctx, layout, marker.coord, BOARD_COLORS.gold, 2.4, 0.7);
      ctx.save();
      ctx.beginPath();
      ctx.arc(center.x, center.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = BOARD_COLORS.gold;
      ctx.fill();
      ctx.restore();
    }
    if (marker.label) {
      ctx.save();
      ctx.fillStyle = BOARD_COLORS.ivory;
      ctx.font = 'bold 9px "Source Code Pro", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(marker.label, center.x, center.y - 22);
      ctx.restore();
    }
  }
}

export function drawHighlights(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  view: GameViewModel,
): void {
  const selected = view.entities.find(
    (entity) => entity.kind === 'wizard' && entity.selected,
  );
  if (selected) {
    drawDiamond(
      ctx,
      layout,
      selected.coord,
      BOARD_COLORS.goldSoft,
      BOARD_COLORS.gold,
      2.2,
      0.92,
    );
  }

  for (const coord of view.legalMoves) {
    drawDiamond(
      ctx,
      layout,
      coord,
      BOARD_COLORS.tealSoft,
      BOARD_COLORS.teal,
      2,
      0.86,
    );
    drawTileRing(ctx, layout, coord, BOARD_COLORS.teal, 1.2, 0.58, true);
  }

  const targetStyle =
    view.targeting.kind === 'ward'
      ? {
          fill: 'rgba(52, 211, 153, 0.22)',
          stroke: BOARD_COLORS.wardLight,
          ring: BOARD_COLORS.wardMid,
        }
      : view.targeting.kind === 'swap'
        ? {
            fill: BOARD_COLORS.goldSoft,
            stroke: BOARD_COLORS.gold,
            ring: BOARD_COLORS.gold,
          }
        : {
            fill: BOARD_COLORS.dangerSoft,
            stroke: BOARD_COLORS.dangerLight,
            ring: BOARD_COLORS.danger,
          };
  for (const coord of view.targeting.legalTargetCoords) {
    drawDiamond(
      ctx,
      layout,
      coord,
      targetStyle.fill,
      targetStyle.stroke,
      2,
      0.82,
    );
    if (view.targeting.kind === 'ward') {
      drawTileRing(ctx, layout, coord, targetStyle.ring, 1.2, 0.56, true);
    }
  }
  if (view.targeting.targetCoord) {
    drawTileRing(
      ctx,
      layout,
      view.targeting.targetCoord,
      BOARD_COLORS.danger,
      2.2,
      0.8,
      false,
    );
  }
  if (view.targeting.trajectory) {
    drawGaleTrajectory(ctx, layout, view, view.targeting.trajectory);
  }
}

export function drawUnits(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  view: GameViewModel,
  showLabels: boolean = view.labels,
): void {
  const entities = [...view.entities].sort((a, b) => {
    const depth =
      a.coord.x + a.coord.y - (b.coord.x + b.coord.y);
    if (depth !== 0) {
      return depth;
    }
    if (a.coord.y !== b.coord.y) {
      return a.coord.y - b.coord.y;
    }
    return a.coord.x - b.coord.x;
  });

  for (const entity of entities) {
    const center = tileCenter(layout, entity.coord);
    if (entity.kind === 'wizard') {
      drawWizard(ctx, center, entity);
    } else {
      const targeted =
        view.targeting.legalTargets.includes(entity.id) ||
        view.targeting.targetId === entity.id;
      drawEnemy(ctx, center, entity, targeted);
      if (showLabels && entity.idLabel) {
        drawEnemyIdLabel(ctx, layout, center, entity.idLabel);
      }
    }
  }
}

function intentColor(intent: IntentView): string {
  if (intent.kind === 'BLOCKED') {
    return BOARD_COLORS.teal;
  }
  if (intent.kind === 'STUCK') {
    return BOARD_COLORS.muted;
  }
  return BOARD_COLORS.danger;
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  color: string,
): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) {
    return;
  }
  const ux = dx / length;
  const uy = dy / length;
  const startX = from.x + ux * 22;
  const startY = from.y + uy * 40;
  const endX = to.x - ux * 12;
  const endY = to.y - uy * 6;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 3]);
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.setLineDash([]);

  const angle = Math.atan2(endY - startY, endX - startX);
  ctx.beginPath();
  ctx.moveTo(endX, endY);
  ctx.lineTo(
    endX - 7 * Math.cos(angle - Math.PI / 6),
    endY - 7 * Math.sin(angle - Math.PI / 6),
  );
  ctx.lineTo(
    endX - 7 * Math.cos(angle + Math.PI / 6),
    endY - 7 * Math.sin(angle + Math.PI / 6),
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDottedLine(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  center: Point,
  intent: IntentView,
): void {
  const text = intent.badge;
  const width = Math.max(28, text.length * 6 + 10);
  const height = 15;
  const x = Math.min(
    Math.max(center.x - width / 2, 2),
    layout.canvasWidth - width - 2,
  );
  const y = Math.max(2, center.y - 40);
  const color = intentColor(intent);

  ctx.save();
  ctx.fillStyle = BOARD_COLORS.ink;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, width, height);
  ctx.fillStyle = BOARD_COLORS.ivory;
  ctx.font = 'bold 9px "Source Code Pro", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + width / 2, y + height / 2 + 0.5);
  ctx.restore();
}

export function drawIntentOverlays(
  ctx: CanvasRenderingContext2D,
  layout: IsoLayout,
  view: GameViewModel,
): void {
  for (const intent of view.intentList) {
    const entity = view.entities.find(
      (item) => item.kind === 'enemy' && item.id === intent.enemyId,
    );
    if (!entity) {
      continue;
    }
    const center = tileCenter(layout, entity.coord);
    if (intent.kind === 'MOVE' && intent.to) {
      const target = tileCenter(layout, intent.to);
      drawArrow(ctx, center, target, BOARD_COLORS.danger);
    } else if (intent.kind === 'SPIT') {
      const core = tileCenter(layout, view.coreCoord);
      drawDottedLine(ctx, center, core, BOARD_COLORS.danger);
    }
    drawBadge(ctx, layout, center, intent);
  }
}
