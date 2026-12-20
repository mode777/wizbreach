import type { Direction, Spell } from '../rules/types';
import {
  baselineIsoLayout,
  directionScreenVector,
  tileCenter,
  type IsoLayout,
  type Point,
} from '../render/iso';
import type { GameViewModel } from '../render/viewModel';
import { applyMinTarget, makeElement } from './dom';

/**
 * DOM HUD for the gameplay view (SCR-HUD / SCR-TARGET).
 *
 * The HUD is a pure function of the view model: it renders labels, dimmed
 * semantics, the collapsible ordered intent preview, direction controls, and
 * the legacy terminal card; all interaction is forwarded to the controller
 * handlers. Undo and Rewind render enabled/disabled with store-derived labels.
 */

export interface HudHandlers {
  readonly onSelectWizard: (wizard: string) => void;
  readonly onSelectSpell: (spell: Spell) => void;
  readonly onEndTurn: () => void;
  readonly onChooseDirection: (direction: Direction) => void;
  readonly onHelp?: () => void;
  readonly onPause?: () => void;
  readonly onUndo?: () => void;
  readonly onRewind?: () => void;
}

export interface MountHudOptions {
  readonly showTerminalCard?: boolean;
}

export interface HudView {
  readonly root: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly boardStage: HTMLElement;
  readonly tutorialHost: HTMLElement;
  readonly liveRegion: HTMLElement;
  readonly alertRegion: HTMLElement;
  readonly render: (view: GameViewModel, layout?: IsoLayout) => void;
  readonly announce: (message: string, politeness?: 'polite' | 'assertive') => void;
  readonly destroy: () => void;
}

const DIRECTION_ORDER: readonly Direction[] = ['N', 'E', 'S', 'W'];
const DIRECTION_ACCESSIBLE: Readonly<Record<Direction, string>> = {
  N: 'Push North (N)',
  E: 'Push East (E)',
  S: 'Push South (S)',
  W: 'Push West (W)',
};
const DIRECTION_BUTTON_SIZE = 48;
const DIRECTION_BUTTON_HALF = DIRECTION_BUTTON_SIZE / 2;
/**
 * Distance from the target tile center to each direction button center along
 * its isometric axis. The 2:1 projection puts adjacent centers ~57 px apart
 * (2 * 64 / sqrt(5)), so the 48×48 buttons stay disjoint with a clear gap.
 */
const DIRECTION_RADIUS = 64;
const ARROW_GLYPHS = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'] as const;

function directionArrowGlyph(layout: IsoLayout, direction: Direction): string {
  const vector = directionScreenVector(layout, direction);
  const angle = Math.atan2(vector.y, vector.x);
  const index = Math.round(angle / (Math.PI / 4));
  return ARROW_GLYPHS[((index % 8) + 8) % 8] ?? '→';
}

/**
 * Compute non-overlapping direction button centers around the target tile.
 * The whole cluster is clamped as a unit so relative spacing never collapses
 * near board edges.
 */
function directionButtonCenters(
  layout: IsoLayout,
  targetCenter: Point,
): Readonly<Record<Direction, Point>> {
  const raw = {} as Record<Direction, Point>;
  for (const direction of DIRECTION_ORDER) {
    const vector = directionScreenVector(layout, direction);
    raw[direction] = {
      x: targetCenter.x + vector.x * DIRECTION_RADIUS,
      y: targetCenter.y + vector.y * DIRECTION_RADIUS,
    };
  }
  const xs = DIRECTION_ORDER.map((direction) => raw[direction].x);
  const ys = DIRECTION_ORDER.map((direction) => raw[direction].y);
  const minX = Math.min(...xs) - DIRECTION_BUTTON_HALF;
  const maxX = Math.max(...xs) + DIRECTION_BUTTON_HALF;
  const minY = Math.min(...ys) - DIRECTION_BUTTON_HALF;
  const maxY = Math.max(...ys) + DIRECTION_BUTTON_HALF;

  let shiftX = 0;
  if (maxX - minX >= layout.canvasWidth) {
    shiftX = layout.canvasWidth / 2 - (minX + maxX) / 2;
  } else {
    if (minX + shiftX < 0) {
      shiftX = -minX;
    }
    if (maxX + shiftX > layout.canvasWidth) {
      shiftX = layout.canvasWidth - maxX;
    }
  }

  let shiftY = 0;
  if (maxY - minY >= layout.canvasHeight) {
    shiftY = layout.canvasHeight / 2 - (minY + maxY) / 2;
  } else {
    if (minY + shiftY < 0) {
      shiftY = -minY;
    }
    if (maxY + shiftY > layout.canvasHeight) {
      shiftY = layout.canvasHeight - maxY;
    }
  }

  const centers = {} as Record<Direction, Point>;
  for (const direction of DIRECTION_ORDER) {
    centers[direction] = {
      x: raw[direction].x + shiftX,
      y: raw[direction].y + shiftY,
    };
  }
  return centers;
}

export function mountHud(
  container: HTMLElement,
  handlers: HudHandlers,
  options: MountHudOptions = {},
): HudView {
  const doc = container.ownerDocument;
  const showLegacyCard = options.showTerminalCard !== false;
  const root = makeElement(doc, 'main', 'game');
  root.dataset.testid = 'game';

  // Top bar
  const top = makeElement(doc, 'header', 'hud-top');
  const titleRow = makeElement(doc, 'div', 'hud-title-row');
  const title = makeElement(doc, 'span', 'hud-title');
  const turn = makeElement(doc, 'span', 'hud-turn');
  titleRow.append(title, turn);
  const statusRow = makeElement(doc, 'div', 'hud-status-row');
  const coreHealth = makeElement(doc, 'div', 'core-health');
  const coreLabel = makeElement(doc, 'span', 'core-label');
  coreLabel.textContent = 'Core';
  const corePips = makeElement(doc, 'span', 'core-pips');
  corePips.setAttribute('aria-hidden', 'true');
  const coreNumber = makeElement(doc, 'span', 'core-number');
  coreHealth.append(coreLabel, corePips, coreNumber);
  const liveStars = makeElement(doc, 'div', 'live-stars');
  const liveStarsVisual = makeElement(doc, 'span', 'stars-visual');
  liveStarsVisual.setAttribute('aria-hidden', 'true');
  const liveStarsNumber = makeElement(doc, 'span', 'stars-number');
  liveStars.append(liveStarsVisual, liveStarsNumber);
  statusRow.append(coreHealth, liveStars);
  const status = makeElement(doc, 'p', 'hud-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const liveRegion = makeElement(doc, 'p', 'hud-live-region sr-live');
  liveRegion.setAttribute('role', 'status');
  liveRegion.setAttribute('aria-live', 'polite');
  liveRegion.setAttribute('aria-atomic', 'true');
  liveRegion.dataset.live = 'polite';
  const alertRegion = makeElement(doc, 'p', 'hud-alert-region sr-live');
  alertRegion.setAttribute('role', 'alert');
  alertRegion.setAttribute('aria-live', 'assertive');
  alertRegion.setAttribute('aria-atomic', 'true');
  alertRegion.dataset.live = 'assertive';
  const topActions = makeElement(doc, 'div', 'hud-top-actions');
  const helpButton = makeElement(doc, 'button', 'hud-help-btn');
  helpButton.type = 'button';
  helpButton.textContent = '?';
  helpButton.setAttribute('aria-label', 'Rules Ledger');
  helpButton.setAttribute('title', 'Open Rules Ledger');
  applyMinTarget(helpButton);
  helpButton.addEventListener('click', () => {
    if (!helpButton.disabled) {
      handlers.onHelp?.();
    }
  });
  const pauseButton = makeElement(doc, 'button', 'hud-pause-btn');
  pauseButton.type = 'button';
  pauseButton.textContent = 'Pause';
  pauseButton.setAttribute('aria-label', 'Pause game');
  pauseButton.setAttribute('title', 'Pause');
  applyMinTarget(pauseButton);
  pauseButton.addEventListener('click', () => {
    if (!pauseButton.disabled) {
      handlers.onPause?.();
    }
  });
  topActions.append(helpButton, pauseButton);
  top.append(titleRow, statusRow, topActions, status, liveRegion, alertRegion);

  // Board panel
  const boardPanel = makeElement(doc, 'section', 'board-panel');
  boardPanel.setAttribute('aria-label', 'Board');
  const boardStage = makeElement(doc, 'div', 'board-stage');
  const canvas = makeElement(doc, 'canvas', 'board-canvas');
  canvas.setAttribute('role', 'img');
  canvas.style.width = '100%';
  canvas.style.height = 'auto';
  canvas.style.display = 'block';
  const boardSummary = makeElement(doc, 'p', 'board-summary sr-live');
  boardSummary.setAttribute('aria-live', 'off');
  const directionOverlay = makeElement(doc, 'div', 'direction-overlay');
  directionOverlay.style.position = 'absolute';
  directionOverlay.style.inset = '0';
  directionOverlay.style.pointerEvents = 'none';
  const quipAnchor = makeElement(doc, 'div', 'quip-anchor');
  quipAnchor.setAttribute('aria-live', 'polite');
  const coachAnchor = makeElement(doc, 'div', 'coach-anchor');
  const tutorialHost = makeElement(doc, 'div', 'tutorial-layer');

  const victoryCard = makeElement(
    doc,
    'section',
    showLegacyCard ? 'victory-card' : 'hud-terminal-card',
  );
  victoryCard.hidden = true;
  victoryCard.setAttribute('role', 'status');
  victoryCard.setAttribute('aria-live', 'assertive');
  const victoryTitle = makeElement(doc, 'h2', 'victory-title');
  const victoryStars = makeElement(doc, 'p', 'victory-stars');
  const victoryStarsText = makeElement(doc, 'p', 'victory-stars-text');
  const victoryTurn = makeElement(doc, 'p', 'victory-turn');
  const victoryCore = makeElement(doc, 'p', 'victory-core');
  victoryCard.append(
    victoryTitle,
    victoryStars,
    victoryStarsText,
    victoryTurn,
    victoryCore,
  );
  boardStage.append(
    canvas,
    directionOverlay,
    quipAnchor,
    coachAnchor,
    tutorialHost,
    victoryCard,
  );

  // Collapsible ordered intent preview drawer.
  const previewPanel = makeElement(doc, 'section', 'preview-panel preview-drawer');
  previewPanel.setAttribute('aria-label', 'Enemy phase preview');
  const previewHeader = makeElement(doc, 'div', 'preview-header');
  const previewTitle = makeElement(doc, 'span', 'preview-title');
  previewTitle.textContent = 'Enemy phase order';
  const previewTotal = makeElement(doc, 'span', 'preview-total');
  const previewHandle = makeElement(doc, 'button', 'preview-drawer-handle');
  previewHandle.type = 'button';
  previewHandle.setAttribute('aria-controls', 'preview-drawer-body');
  previewHandle.setAttribute('aria-label', 'Toggle enemy phase preview');
  applyMinTarget(previewHandle);
  previewHeader.append(previewTitle, previewTotal, previewHandle);
  const previewBody = makeElement(doc, 'div', 'preview-drawer-body');
  previewBody.id = 'preview-drawer-body';
  const intentList = makeElement(doc, 'ol', 'intent-list');
  previewBody.append(intentList);
  previewPanel.append(previewHeader, previewBody);
  boardPanel.append(boardStage, boardSummary, previewPanel);

  let previewOpen = false;
  const syncPreviewDrawer = (): void => {
    previewBody.hidden = !previewOpen;
    previewHandle.setAttribute('aria-expanded', String(previewOpen));
    previewHandle.textContent = previewOpen ? 'Preview ▴' : 'Preview ▾';
  };
  previewHandle.addEventListener('click', () => {
    if (previewHandle.disabled) {
      return;
    }
    previewOpen = !previewOpen;
    syncPreviewDrawer();
  });
  syncPreviewDrawer();

  // Controls
  const controls = makeElement(doc, 'section', 'hud-controls');
  controls.setAttribute('aria-label', 'Squad, spells, and turn controls');
  const squadStrip = makeElement(doc, 'div', 'squad-strip');
  squadStrip.setAttribute('role', 'group');
  squadStrip.setAttribute('aria-label', 'Wizard squad');
  const spellTray = makeElement(doc, 'div', 'spell-tray');
  spellTray.setAttribute('role', 'group');
  spellTray.setAttribute('aria-label', 'Selected wizard spells');
  const bottomBar = makeElement(doc, 'div', 'bottom-bar end-turn-row');
  const undoButton = makeElement(doc, 'button', 'control-btn undo-btn');
  undoButton.type = 'button';
  undoButton.textContent = 'Undo';
  undoButton.setAttribute('aria-label', 'Undo, unavailable');
  undoButton.disabled = true;
  undoButton.setAttribute('aria-disabled', 'true');
  undoButton.classList.add('is-disabled');
  applyMinTarget(undoButton);
  undoButton.addEventListener('click', () => {
    if (!undoButton.disabled) {
      handlers.onUndo?.();
    }
  });
  const rewindButton = makeElement(doc, 'button', 'control-btn rewind-btn');
  rewindButton.type = 'button';
  rewindButton.textContent = 'Rewind 2';
  rewindButton.setAttribute('aria-label', 'Rewind 2, unavailable');
  rewindButton.disabled = true;
  rewindButton.setAttribute('aria-disabled', 'true');
  rewindButton.classList.add('is-disabled');
  applyMinTarget(rewindButton);
  rewindButton.addEventListener('click', () => {
    if (!rewindButton.disabled) {
      handlers.onRewind?.();
    }
  });
  const endTurnButton = makeElement(doc, 'button', 'end-turn-btn');
  endTurnButton.type = 'button';
  applyMinTarget(endTurnButton);
  endTurnButton.addEventListener('click', () => handlers.onEndTurn());
  bottomBar.append(undoButton, rewindButton, endTurnButton);
  controls.append(squadStrip, spellTray, bottomBar);

  root.append(top, boardPanel, controls);
  container.replaceChildren(root);

  let customLiveAnnouncement = false;
  let customAlertAnnouncement = false;

  const render = (
    view: GameViewModel,
    layout: IsoLayout = baselineIsoLayout(),
  ): void => {
    const locked = view.terminal.locked;
    root.classList.toggle('is-terminal', locked);
    title.textContent = view.titleLabel;
    turn.textContent = view.turnLabel;

    coreHealth.setAttribute('aria-label', view.core.accessibleLabel);
    corePips.replaceChildren();
    view.core.pips.forEach((filled) => {
      const pip = makeElement(doc, 'span', filled ? 'core-pip filled' : 'core-pip');
      corePips.append(pip);
    });
    coreNumber.textContent = view.core.label;

    liveStars.setAttribute('aria-label', view.liveStars.accessibleLabel);
    liveStarsVisual.textContent = view.liveStars.label;
    liveStarsNumber.textContent = `${view.liveStars.count}★`;
    status.textContent = view.statusLabel;

    helpButton.disabled = locked;
    helpButton.setAttribute('aria-disabled', String(locked));
    pauseButton.disabled = locked;
    pauseButton.setAttribute('aria-disabled', String(locked));
    previewHandle.disabled = locked;
    previewHandle.setAttribute('aria-disabled', String(locked));

    const enemySummary =
      view.entities
        .filter((entity) => entity.kind === 'enemy')
        .map(
          (entity) =>
            `${entity.idLabel ?? entity.name} ${entity.enemyKind ?? ''} HP ${entity.hp ?? 0}/${entity.maxHp ?? 0}`,
        )
        .join(', ') || 'none';
    const intentSummary =
      view.intentList
        .map((intent) => `${intent.enemyId} ${intent.label}`)
        .join(', ') || 'none';
    const canvasLabel = `5 by 5 isometric tactical board. ${view.statusLabel}. ${view.turnLabel}. Core ${view.core.hp} of ${view.core.max}. Enemies: ${enemySummary}. Preview: ${intentSummary}.`;
    canvas.setAttribute('aria-label', canvasLabel);
    boardSummary.textContent = canvasLabel;
    canvas.style.aspectRatio = `${layout.canvasWidth} / ${layout.canvasHeight}`;
    if (!customLiveAnnouncement) {
      liveRegion.textContent = `${view.turnLabel}. Core ${view.core.hp} of ${view.core.max}. Preview Core minus ${view.endTurn.totalCoreDamage}${view.endTurn.lethal ? ', lethal' : ''}. ${view.statusLabel}.`;
    }
    if (!customAlertAnnouncement) {
      alertRegion.textContent = view.victory.won
        ? 'Victory'
        : view.victory.lost
          ? 'Defeat'
          : '';
    }

    // Squad chips (current squad only)
    squadStrip.replaceChildren();
    for (const chip of view.squad) {
      const button = makeElement(doc, 'button', 'squad-chip');
      button.type = 'button';
      button.dataset.wizard = chip.name;
      button.setAttribute('aria-label', chip.label);
      button.setAttribute('aria-pressed', String(chip.selected));
      button.classList.toggle('is-selected', chip.selected);
      button.classList.toggle('is-disabled', chip.disabled);
      button.disabled = chip.disabled;
      button.setAttribute('aria-disabled', String(chip.disabled));
      applyMinTarget(button);

      const name = makeElement(doc, 'span', 'squad-name');
      name.textContent = chip.name;
      const pips = makeElement(doc, 'span', 'squad-pips');
      const movePip = makeElement(
        doc,
        'span',
        chip.movePip ? 'pip pip-move filled' : 'pip pip-move empty',
      );
      movePip.dataset.pip = 'move';
      movePip.textContent = chip.movePip ? '●' : '○';
      movePip.setAttribute('aria-hidden', 'true');
      const castPip = makeElement(
        doc,
        'span',
        chip.castPip ? 'pip pip-cast filled' : 'pip pip-cast empty',
      );
      castPip.dataset.pip = 'cast';
      castPip.textContent = chip.castPip ? '●' : '○';
      castPip.setAttribute('aria-hidden', 'true');
      pips.append(movePip, castPip);
      button.append(name, pips);
      button.addEventListener('click', () => handlers.onSelectWizard(chip.name));
      squadStrip.append(button);
    }

    // Spell tray (selected wizard's Bolt + signature)
    spellTray.replaceChildren();
    for (const card of view.spells) {
      const button = makeElement(doc, 'button', 'spell-card');
      button.type = 'button';
      button.dataset.spell = card.spell;
      const stateText = card.disabled
        ? `unavailable: ${card.reason}`
        : 'available';
      button.setAttribute(
        'aria-label',
        `${card.name}, ${card.description}, range ${card.range}, ${stateText}${
          card.active ? ', selected' : ''
        }`,
      );
      button.setAttribute('title', card.tooltip);
      button.setAttribute('aria-pressed', String(card.active));
      button.classList.toggle('is-disabled', card.disabled);
      button.classList.toggle('is-active', card.active);
      button.disabled = card.disabled;
      button.setAttribute('aria-disabled', String(card.disabled));
      applyMinTarget(button);

      const header = makeElement(doc, 'span', 'spell-card-header');
      const spellName = makeElement(doc, 'span', 'spell-name');
      spellName.textContent = card.name;
      const spellRange = makeElement(doc, 'span', 'spell-range');
      spellRange.textContent = card.range;
      header.append(spellName, spellRange);
      const description = makeElement(doc, 'span', 'spell-description');
      description.textContent = card.description;
      const tooltip = makeElement(doc, 'span', 'spell-tooltip');
      tooltip.textContent = card.tooltip;
      const reason = makeElement(doc, 'span', 'spell-reason');
      reason.textContent = card.reason;
      reason.hidden = card.reason === '';
      button.append(header, description, tooltip, reason);
      button.addEventListener('click', () => {
        if (!button.disabled) {
          handlers.onSelectSpell(card.spell);
        }
      });
      spellTray.append(button);
    }

    // Ordered intent preview (drawer body)
    previewTotal.textContent = `Total: Core −${view.endTurn.totalCoreDamage}`;
    intentList.replaceChildren();
    if (view.intentList.length === 0) {
      const empty = makeElement(doc, 'li', 'intent-empty');
      empty.textContent = 'No enemy actions';
      intentList.append(empty);
    } else {
      for (const intent of view.intentList) {
        const item = makeElement(doc, 'li', 'intent-item');
        item.dataset.intentKind = intent.kind;
        item.dataset.enemyId = intent.enemyId;
        item.dataset.label = intent.label;
        item.dataset.order = String(intent.order);
        item.textContent = `${intent.order}. ${intent.enemyId} ${intent.label}`;
        intentList.append(item);
      }
    }

    // Gale direction controls, anchored to the target tile.
    directionOverlay.replaceChildren();
    if (
      view.targeting.kind === 'gale-direction' &&
      view.targeting.targetCoord !== null
    ) {
      const center = tileCenter(layout, view.targeting.targetCoord);
      const centers = directionButtonCenters(layout, center);
      for (const direction of DIRECTION_ORDER) {
        const position = centers[direction];
        const button = makeElement(doc, 'button', 'direction-btn');
        button.type = 'button';
        button.dataset.direction = direction;
        const disabled =
          locked || !view.targeting.directions.includes(direction);
        button.setAttribute('aria-label', DIRECTION_ACCESSIBLE[direction]);
        const glyph = directionArrowGlyph(layout, direction);
        button.textContent = `${glyph} ${direction}`;
        button.disabled = disabled;
        button.setAttribute('aria-disabled', String(disabled));
        button.classList.toggle('is-disabled', disabled);
        applyMinTarget(button, DIRECTION_BUTTON_SIZE);
        button.style.width = `${DIRECTION_BUTTON_SIZE}px`;
        button.style.height = `${DIRECTION_BUTTON_SIZE}px`;
        button.style.position = 'absolute';
        button.style.pointerEvents = 'auto';
        button.style.left = `${position.x}px`;
        button.style.top = `${position.y}px`;
        button.style.transform = 'translate(-50%, -50%)';
        button.addEventListener('click', () => {
          if (!button.disabled) {
            handlers.onChooseDirection(direction);
          }
        });
        directionOverlay.append(button);
      }
    }

    // Bottom bar: Undo/Rewind derive availability and labels from the store.
    undoButton.textContent = view.undo.label;
    undoButton.disabled = view.undo.disabled;
    undoButton.setAttribute('aria-disabled', String(view.undo.disabled));
    undoButton.setAttribute('aria-label', view.undo.accessibleLabel);
    undoButton.classList.toggle('is-disabled', view.undo.disabled);
    if (view.undo.disabled) {
      undoButton.setAttribute('title', view.undo.reason);
    } else {
      undoButton.removeAttribute('title');
    }
    rewindButton.textContent = view.rewind.label;
    rewindButton.disabled = view.rewind.disabled;
    rewindButton.setAttribute('aria-disabled', String(view.rewind.disabled));
    rewindButton.setAttribute('aria-label', view.rewind.accessibleLabel);
    rewindButton.classList.toggle('is-disabled', view.rewind.disabled);
    if (view.rewind.disabled) {
      rewindButton.setAttribute('title', view.rewind.reason);
    } else {
      rewindButton.removeAttribute('title');
    }

    // End Turn prediction
    endTurnButton.textContent = view.endTurn.label;
    endTurnButton.setAttribute('aria-label', view.endTurn.accessibleLabel);
    endTurnButton.classList.toggle('is-lethal', view.endTurn.lethal);
    endTurnButton.classList.toggle('is-safe', view.endTurn.safe);
    endTurnButton.disabled = locked;
    endTurnButton.setAttribute('aria-disabled', String(locked));

    // Legacy terminal card (direct HUD mounts) / hidden when the app shows
    // full result cards instead.
    if (showLegacyCard) {
      victoryCard.hidden = !view.victory.active;
      victoryCard.classList.toggle('is-victory', view.victory.won);
      victoryCard.classList.toggle('is-defeat', view.victory.lost);
      if (view.victory.active) {
        victoryTitle.textContent = view.victory.title;
        victoryStars.textContent = view.victory.starsLabel;
        victoryStars.setAttribute(
          'aria-label',
          view.victory.starsAccessibleLabel,
        );
        victoryStarsText.textContent = `${view.victory.stars} / ${view.victory.maxStars} stars`;
        victoryTurn.textContent = view.victory.turnSummary;
        victoryCore.textContent = view.victory.coreSummary;
      }
    } else {
      victoryCard.hidden = true;
    }
  };

  const announce = (
    message: string,
    politeness: 'polite' | 'assertive' = 'polite',
  ): void => {
    if (politeness === 'assertive') {
      customAlertAnnouncement = true;
      alertRegion.textContent = '';
      alertRegion.textContent = message;
      return;
    }
    customLiveAnnouncement = true;
    liveRegion.textContent = message;
  };

  return {
    root,
    canvas,
    boardStage,
    tutorialHost,
    liveRegion,
    alertRegion,
    render,
    announce,
    destroy: () => {
      root.remove();
    },
  };
}
