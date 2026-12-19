import type { Direction } from '../rules/types';
import {
  baselineIsoLayout,
  tileCenter,
  type IsoLayout,
} from '../render/iso';
import type { GameViewModel } from '../render/viewModel';

/**
 * DOM HUD for the minimal Stage 4 L1 slice.
 *
 * The HUD is a pure function of the view model: it renders labels, dimmed
 * semantics, the ordered intent preview, direction controls, and the terminal
 * card; all interaction is forwarded to the controller handlers.
 */

export interface HudHandlers {
  readonly onSelectWizard: (wizard: string) => void;
  readonly onSelectSpell: (spell: 'Bolt' | 'Gale') => void;
  readonly onEndTurn: () => void;
  readonly onChooseDirection: (direction: Direction) => void;
}

export interface HudView {
  readonly root: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly render: (view: GameViewModel, layout?: IsoLayout) => void;
  readonly destroy: () => void;
}

const DIRECTION_ORDER: readonly Direction[] = ['N', 'E', 'S', 'W'];
const DIRECTION_LABEL: Readonly<Record<Direction, string>> = {
  N: '↑ N',
  E: '→ E',
  S: '↓ S',
  W: '← W',
};
const DIRECTION_ACCESSIBLE: Readonly<Record<Direction, string>> = {
  N: 'Push North (N)',
  E: 'Push East (E)',
  S: 'Push South (S)',
  W: 'Push West (W)',
};
const DIRECTION_OFFSET: Readonly<
  Record<Direction, { readonly dx: number; readonly dy: number }>
> = {
  N: { dx: 0, dy: -28 },
  E: { dx: 34, dy: 0 },
  S: { dx: 0, dy: 28 },
  W: { dx: -34, dy: 0 },
};

function applyMinTarget(element: HTMLElement, size = 44): void {
  element.style.minWidth = `${size}px`;
  element.style.minHeight = `${size}px`;
}

function makeElement<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const element = doc.createElement(tag);
  if (className) {
    element.className = className;
  }
  return element;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function mountHud(
  container: HTMLElement,
  handlers: HudHandlers,
): HudView {
  const doc = container.ownerDocument;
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
  top.append(titleRow, statusRow, status);

  // Board panel
  const boardPanel = makeElement(doc, 'section', 'board-panel');
  boardPanel.setAttribute('aria-label', 'Board');
  const boardStage = makeElement(doc, 'div', 'board-stage');
  const canvas = makeElement(doc, 'canvas', 'board-canvas');
  canvas.setAttribute('role', 'img');
  canvas.style.width = '100%';
  canvas.style.height = 'auto';
  canvas.style.display = 'block';
  const directionOverlay = makeElement(doc, 'div', 'direction-overlay');
  directionOverlay.style.position = 'absolute';
  directionOverlay.style.inset = '0';
  directionOverlay.style.pointerEvents = 'none';
  const victoryCard = makeElement(doc, 'section', 'victory-card');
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
  boardStage.append(canvas, directionOverlay, victoryCard);

  const previewPanel = makeElement(doc, 'section', 'preview-panel');
  previewPanel.setAttribute('aria-label', 'Enemy phase preview');
  const previewHeader = makeElement(doc, 'div', 'preview-header');
  const previewTitle = makeElement(doc, 'span', 'preview-title');
  previewTitle.textContent = 'Enemy phase order';
  const previewTotal = makeElement(doc, 'span', 'preview-total');
  previewHeader.append(previewTitle, previewTotal);
  const intentList = makeElement(doc, 'ol', 'intent-list');
  previewPanel.append(previewHeader, intentList);
  boardPanel.append(boardStage, previewPanel);

  // Controls
  const controls = makeElement(doc, 'section', 'hud-controls');
  controls.setAttribute('aria-label', 'Squad, spells, and turn controls');
  const squadStrip = makeElement(doc, 'div', 'squad-strip');
  squadStrip.setAttribute('role', 'group');
  squadStrip.setAttribute('aria-label', 'Wizard squad');
  const spellTray = makeElement(doc, 'div', 'spell-tray');
  spellTray.setAttribute('role', 'group');
  spellTray.setAttribute('aria-label', 'Selected wizard spells');
  const endTurnRow = makeElement(doc, 'div', 'end-turn-row');
  const endTurnButton = makeElement(doc, 'button', 'end-turn-btn');
  endTurnButton.type = 'button';
  applyMinTarget(endTurnButton);
  endTurnButton.addEventListener('click', () => handlers.onEndTurn());
  endTurnRow.append(endTurnButton);
  controls.append(squadStrip, spellTray, endTurnRow);

  root.append(top, boardPanel, controls);
  container.replaceChildren(root);

  const render = (
    view: GameViewModel,
    layout: IsoLayout = baselineIsoLayout(),
  ): void => {
    root.classList.toggle('is-terminal', view.terminal.locked);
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

    const canvasLabel = `5 by 5 isometric tactical board. ${view.statusLabel}.`;
    canvas.setAttribute('aria-label', canvasLabel);
    canvas.style.aspectRatio = `${layout.canvasWidth} / ${layout.canvasHeight}`;

    // Squad chips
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

    // Spell tray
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
      button.append(header, description);
      button.addEventListener('click', () => {
        if (card.spell === 'Bolt' || card.spell === 'Gale') {
          handlers.onSelectSpell(card.spell);
        }
      });
      spellTray.append(button);
    }

    // Ordered intent preview
    previewTotal.textContent = `Total: Core −${view.endTurn.totalCoreDamage}${
      view.endTurn.lethal ? ' (Lethal)' : ''
    }`;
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
      for (const direction of DIRECTION_ORDER) {
        const offset = DIRECTION_OFFSET[direction];
        const button = makeElement(doc, 'button', 'direction-btn');
        button.type = 'button';
        button.dataset.direction = direction;
        const disabled =
          view.terminal.locked ||
          !view.targeting.directions.includes(direction);
        button.setAttribute('aria-label', DIRECTION_ACCESSIBLE[direction]);
        button.textContent = DIRECTION_LABEL[direction];
        button.disabled = disabled;
        button.setAttribute('aria-disabled', String(disabled));
        button.classList.toggle('is-disabled', disabled);
        applyMinTarget(button, 48);
        button.style.width = '48px';
        button.style.height = '48px';
        button.style.position = 'absolute';
        button.style.pointerEvents = 'auto';
        button.style.left = `${clamp(
          center.x + offset.dx,
          24,
          layout.canvasWidth - 24,
        )}px`;
        button.style.top = `${clamp(
          center.y + offset.dy,
          24,
          layout.canvasHeight - 24,
        )}px`;
        button.style.transform = 'translate(-50%, -50%)';
        button.addEventListener('click', () =>
          handlers.onChooseDirection(direction),
        );
        directionOverlay.append(button);
      }
    }

    // End Turn prediction
    endTurnButton.textContent = view.endTurn.label;
    endTurnButton.setAttribute('aria-label', view.endTurn.accessibleLabel);
    endTurnButton.classList.toggle('is-lethal', view.endTurn.lethal);
    endTurnButton.classList.toggle('is-safe', view.endTurn.safe);
    endTurnButton.disabled = view.terminal.locked;
    endTurnButton.setAttribute(
      'aria-disabled',
      String(view.terminal.locked),
    );

    // Minimal terminal card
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
  };

  return {
    root,
    canvas,
    render,
    destroy: () => {
      root.remove();
    },
  };
}
