import {
  formatShareString,
  starGlyphs,
  starSlots,
} from '../content/reference';
import { createFocusTrap } from '../a11y/focus';
import { applyMinTarget, makeButton, makeElement } from './dom';
import type { OverlayView } from './overlays';

/**
 * Result cards: Victory (SCR-VICTORY), Defeat (SCR-DEFEAT), and Ward Secured
 * (SCR-WARD-SECURED), plus share-string handling via Web Share API with
 * clipboard fallback. Share is disabled when neither API is available and never
 * logs console errors.
 */

export interface ResultStats {
  readonly levelId: string;
  readonly levelName?: string;
  readonly stars: number;
  readonly turns?: number;
  readonly turn?: number;
  readonly par: number;
  readonly coreHp: number;
  readonly coreMax: number;
  readonly rewinds?: number;
  readonly rewindCharges?: number;
}

export interface ShareCapabilities {
  readonly webShare: boolean;
  readonly clipboard: boolean;
  readonly available: boolean;
}

export type ShareOutcome = 'shared' | 'copied' | 'unavailable' | 'cancelled';

export function getShareCapabilities(): ShareCapabilities {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const webShare =
    nav !== undefined && typeof nav.share === 'function';
  const clipboard =
    nav !== undefined &&
    nav.clipboard !== undefined &&
    typeof nav.clipboard.writeText === 'function';
  return { webShare, clipboard, available: webShare || clipboard };
}

export async function shareText(text: string): Promise<ShareOutcome> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav !== undefined && typeof nav.share === 'function') {
    try {
      await nav.share({ title: 'WIZBREACH', text });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  if (
    nav !== undefined &&
    nav.clipboard !== undefined &&
    typeof nav.clipboard.writeText === 'function'
  ) {
    try {
      await nav.clipboard.writeText(text);
      return 'copied';
    } catch {
      return 'cancelled';
    }
  }
  return 'unavailable';
}

function turnsOf(stats: ResultStats): number {
  return stats.turns ?? stats.turn ?? 0;
}

function shareStringFor(stats: ResultStats): string {
  return formatShareString({
    levelId: stats.levelId,
    stars: stats.stars,
    turns: turnsOf(stats),
    coreHp: stats.coreHp,
    coreMax: stats.coreMax,
    rewinds: stats.rewinds ?? 0,
  });
}

function makeShareButton(doc: Document, text: string): HTMLButtonElement {
  const capabilities = getShareCapabilities();
  const button = makeButton(doc, 'Share', 'share-btn');
  button.setAttribute('aria-label', 'Share result');
  if (!capabilities.available) {
    button.disabled = true;
    button.setAttribute('aria-disabled', 'true');
    button.classList.add('is-disabled');
    button.setAttribute('title', 'Sharing is unavailable in this browser');
    return button;
  }
  button.addEventListener('click', () => {
    if (button.disabled) {
      return;
    }
    void shareText(text);
  });
  return button;
}

export interface VictoryHandlers {
  readonly onReplay: () => void;
  readonly onNext?: () => void;
  readonly onContinue?: () => void;
  readonly onLevelSelect: () => void;
  readonly isFinalLevel?: boolean;
  readonly returnFocusTo?: HTMLElement | null;
}

export function mountVictoryCard(
  container: HTMLElement,
  stats: ResultStats,
  handlers: VictoryHandlers,
): OverlayView {
  const doc = container.ownerDocument;
  const turns = turnsOf(stats);
  const shareString = shareStringFor(stats);
  const root = makeElement(doc, 'section', 'overlay result-overlay victory-overlay');
  root.dataset.view = 'victory';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Victory');

  const card = makeElement(
    doc,
    'div',
    'overlay-card result-card victory-card',
  );
  card.dataset.result = 'victory';
  const title = makeElement(doc, 'h2', 'victory-title');
  title.textContent = 'Victory';
  const levelLine = makeElement(doc, 'p', 'result-level');
  levelLine.textContent = stats.levelName
    ? `${stats.levelId} · ${stats.levelName}`
    : stats.levelId;

  const stars = makeElement(doc, 'p', 'victory-stars result-stars');
  stars.textContent = starSlots(stats.stars);
  stars.setAttribute('aria-label', `${stats.stars} of 3 stars`);
  const starsText = makeElement(doc, 'p', 'result-stars-text');
  starsText.textContent = `${stats.stars} of 3`;
  const starsLegacy = makeElement(doc, 'p', 'victory-stars-text');
  starsLegacy.textContent = `${stats.stars} / 3 stars`;

  const turnsLine = makeElement(doc, 'p', 'result-turns');
  turnsLine.textContent = `Turns: ${turns} / Par ${stats.par}`;
  const coreLine = makeElement(doc, 'p', 'result-core');
  coreLine.textContent = `Core ${stats.coreHp}/${stats.coreMax}`;
  coreLine.setAttribute(
    'aria-label',
    `Core HP ${stats.coreHp} of ${stats.coreMax}`,
  );

  const share = makeElement(doc, 'p', 'share-string');
  share.textContent = shareString;
  const shareButton = makeShareButton(doc, shareString);
  const shareRow = makeElement(doc, 'div', 'share-row');
  shareRow.append(share, shareButton);

  const actions = makeElement(doc, 'div', 'result-actions');
  const replay = makeButton(doc, 'Replay', 'replay-btn', handlers.onReplay);
  const isFinal = handlers.isFinalLevel === true || stats.levelId === 'L5';
  if (isFinal) {
    const continueButton = makeButton(
      doc,
      'Continue',
      'continue-btn',
      handlers.onContinue ?? (() => {}),
    );
    continueButton.setAttribute('aria-label', 'Continue to Ward Secured');
    actions.append(replay, continueButton);
  } else {
    const next = makeButton(
      doc,
      'Next',
      'next-btn',
      handlers.onNext ?? (() => {}),
    );
    actions.append(replay, next);
  }
  const levels = makeButton(
    doc,
    'Level Select',
    'level-select-btn',
    handlers.onLevelSelect,
  );
  actions.append(levels);

  card.append(
    title,
    levelLine,
    stars,
    starsText,
    starsLegacy,
    turnsLine,
    coreLine,
    shareRow,
    actions,
  );
  root.append(card);
  container.append(root);
  const trap = createFocusTrap(root, {
    doc,
    onEscape: handlers.onLevelSelect,
    returnFocusTo: handlers.returnFocusTo ?? null,
  });
  trap.activate();

  return {
    root,
    destroy: () => {
      trap.destroy();
      root.remove();
    },
  };
}

export const mountVictory = mountVictoryCard;

export interface DefeatHandlers {
  readonly onRetry: () => void;
  readonly onLevelSelect: () => void;
  readonly onRewind?: () => void;
  readonly returnFocusTo?: HTMLElement | null;
}

export function mountDefeatCard(
  container: HTMLElement,
  stats: ResultStats,
  handlers: DefeatHandlers,
): OverlayView {
  const doc = container.ownerDocument;
  const turns = turnsOf(stats);
  const root = makeElement(doc, 'section', 'overlay result-overlay defeat-overlay');
  root.dataset.view = 'defeat';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Defeat');

  const card = makeElement(doc, 'div', 'overlay-card result-card defeat-card');
  card.dataset.result = 'defeat';
  const title = makeElement(doc, 'h2', 'defeat-title');
  title.textContent = 'Defeat';
  const subtitle = makeElement(doc, 'p', 'defeat-subtitle');
  subtitle.textContent = 'Core breached';
  const coreLine = makeElement(doc, 'p', 'defeat-core');
  coreLine.textContent = `Core ${stats.coreHp}/${stats.coreMax}`;
  const turnLine = makeElement(doc, 'p', 'defeat-turn');
  turnLine.textContent = `Turn ${turns} / Par ${stats.par}`;

  const actions = makeElement(doc, 'div', 'result-actions');
  const remainingRewinds =
    stats.rewindCharges === undefined ? 2 : stats.rewindCharges;
  if (remainingRewinds > 0) {
    const rewindLabel = `Rewind (${remainingRewinds})`;
    const rewind = makeButton(doc, rewindLabel, 'rewind-btn', () => {
      if (!rewind.disabled) {
        handlers.onRewind?.();
      }
    });
    rewind.disabled = false;
    rewind.setAttribute('aria-disabled', 'false');
    rewind.setAttribute(
      'aria-label',
      `Rewind (${remainingRewinds}), restore the start of the defeated turn`,
    );
    actions.append(rewind);
  }
  const retry = makeButton(doc, 'Retry', 'retry-btn', handlers.onRetry);
  const levels = makeButton(
    doc,
    'Level Select',
    'level-select-btn',
    handlers.onLevelSelect,
  );
  actions.append(retry, levels);
  card.append(title, subtitle, coreLine, turnLine, actions);
  root.append(card);
  container.append(root);
  const trap = createFocusTrap(root, {
    doc,
    onEscape: handlers.onLevelSelect,
    returnFocusTo: handlers.returnFocusTo ?? null,
  });
  trap.activate();

  return {
    root,
    destroy: () => {
      trap.destroy();
      root.remove();
    },
  };
}

export const mountDefeat = mountDefeatCard;

export interface WardSecuredData {
  readonly totalStars: number;
  readonly elapsedLabel: string;
  readonly gildedWardUnlocked: boolean;
}

export interface WardSecuredHandlers {
  readonly onLevelSelect: () => void;
  readonly returnFocusTo?: HTMLElement | null;
}

export function mountWardSecuredCard(
  container: HTMLElement,
  data: WardSecuredData,
  handlers: WardSecuredHandlers,
): OverlayView {
  const doc = container.ownerDocument;
  const root = makeElement(
    doc,
    'section',
    'overlay result-overlay ward-secured-overlay',
  );
  root.dataset.view = 'wardSecured';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Ward Secured');

  const card = makeElement(
    doc,
    'div',
    'overlay-card result-card ward-secured-card',
  );
  card.dataset.result = 'wardSecured';
  const title = makeElement(doc, 'h2', 'ward-secured-title');
  title.textContent = 'Ward Secured';
  const total = makeElement(doc, 'p', 'ward-total');
  const totalLabel = makeElement(doc, 'span', 'ward-total-label');
  totalLabel.textContent = 'Total stars: ';
  const totalValue = makeElement(doc, 'span', 'ward-total-stars');
  totalValue.textContent = `${data.totalStars} / 15`;
  total.append(totalLabel, totalValue);
  const time = makeElement(doc, 'p', 'ward-time');
  time.textContent = `Time: ${data.elapsedLabel}`;

  const reward = makeElement(doc, 'section', 'ward-reward');
  reward.dataset.locked = String(!data.gildedWardUnlocked);
  reward.classList.toggle('is-unlocked', data.gildedWardUnlocked);
  reward.classList.toggle('is-locked', !data.gildedWardUnlocked);
  const rewardStatus = makeElement(doc, 'p', 'ward-reward-status');
  const rewardDetail = makeElement(doc, 'p', 'ward-reward-detail');
  if (data.gildedWardUnlocked) {
    rewardStatus.textContent = 'Gilded Ward — unlocked';
    rewardDetail.textContent =
      'Gold-tinted Core + UI trim (cosmetic only, no gameplay power).';
    reward.setAttribute(
      'aria-label',
      'Gilded Ward unlocked, cosmetic palette available',
    );
  } else {
    rewardStatus.textContent =
      'Gilded Ward — locked (requires 15 / 15 stars)';
    rewardDetail.textContent = 'Earn all 15 stars to unlock the Gilded Ward palette.';
    reward.setAttribute(
      'aria-label',
      'Gilded Ward locked, requires 15 / 15 stars',
    );
  }
  reward.append(rewardStatus, rewardDetail);

  const actions = makeElement(doc, 'div', 'result-actions');
  const levels = makeButton(
    doc,
    'Level Select',
    'level-select-btn',
    handlers.onLevelSelect,
  );
  actions.append(levels);

  card.append(title, total, time, reward, actions);
  root.append(card);
  container.append(root);
  const trap = createFocusTrap(root, {
    doc,
    onEscape: handlers.onLevelSelect,
    returnFocusTo: handlers.returnFocusTo ?? null,
  });
  trap.activate();

  return {
    root,
    destroy: () => {
      trap.destroy();
      root.remove();
    },
  };
}

export const mountWardSecured = mountWardSecuredCard;

/** Shared star glyph helper for result-card consumers. */
export function resultStarsGlyphs(stars: number): string {
  return starGlyphs(stars);
}

export { applyMinTarget };
export { formatShareString } from '../content/reference';
export const shareResult = shareText;
