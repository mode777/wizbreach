import { LEVELS } from '../content/levels';
import {
  levelHint,
  unlockRequirement,
} from '../content/reference';
import {
  createSession,
  type Session,
  type SessionSnapshot,
} from '../state/session';
import { applyMinTarget, makeElement } from './dom';

/**
 * Level Select entry view (SCR-LS): five diorama nodes with stars, Par,
 * mechanic hints, and lock state; total-stars header; Gilded Ward status; Help
 * and Settings entries; plus a Continue affordance for a valid saved attempt.
 */

export interface ActiveAttemptSummary {
  readonly levelId: string;
  readonly levelName?: string;
  readonly turn: number;
}

export interface LevelSelectHandlers {
  readonly onStartLevel: (levelId: string) => void;
  readonly onContinue?: (levelId: string) => void;
  readonly onOpenLedger?: () => void;
  readonly onOpenSettings?: () => void;
}

export interface LevelSelectOptions extends LevelSelectHandlers {
  readonly session?: Session;
  readonly activeAttempt?: ActiveAttemptSummary | null;
}

export interface LevelSelectView {
  readonly root: HTMLElement;
  readonly render: (snapshot?: SessionSnapshot) => void;
  readonly destroy: () => void;
}

export function mountLevelSelect(
  container: HTMLElement,
  optionsOrHandlers: LevelSelectHandlers | LevelSelectOptions,
  sessionArg?: Session,
): LevelSelectView {
  const doc = container.ownerDocument;
  const options = optionsOrHandlers as LevelSelectOptions;
  const session = sessionArg ?? options.session ?? createSession();
  const root = makeElement(doc, 'main', 'level-select');
  root.dataset.view = 'level-select';
  root.dataset.testid = 'level-select';

  const header = makeElement(doc, 'header', 'ls-header');
  const topActions = makeElement(doc, 'div', 'ls-top-actions');
  const helpButton = makeElement(doc, 'button', 'ls-help-btn');
  helpButton.type = 'button';
  helpButton.textContent = '? Help';
  helpButton.setAttribute('aria-label', 'Rules Ledger');
  helpButton.setAttribute('title', 'Open Rules Ledger');
  applyMinTarget(helpButton);
  helpButton.addEventListener('click', () => options.onOpenLedger?.());
  const settingsButton = makeElement(doc, 'button', 'ls-settings-btn');
  settingsButton.type = 'button';
  settingsButton.textContent = 'Settings';
  settingsButton.setAttribute('aria-label', 'Settings');
  applyMinTarget(settingsButton);
  settingsButton.addEventListener('click', () => options.onOpenSettings?.());
  topActions.append(helpButton, settingsButton);

  const titleRow = makeElement(doc, 'div', 'ls-title-row');
  const title = makeElement(doc, 'h1', 'ls-title');
  title.textContent = 'Level Select';
  const starsSummary = makeElement(doc, 'div', 'ls-stars-summary');
  const starsGlyph = makeElement(doc, 'span', 'stars-visual');
  starsGlyph.setAttribute('aria-hidden', 'true');
  starsGlyph.textContent = '★';
  const starsTotal = makeElement(doc, 'span', 'ls-stars-total');
  starsSummary.append(starsGlyph, starsTotal);
  titleRow.append(title, starsSummary);
  header.append(topActions, titleRow);

  const chooseContinueAttempt = (): ActiveAttemptSummary | null => {
    const attempt = options.activeAttempt;
    if (
      !attempt ||
      !Number.isInteger(attempt.turn) ||
      attempt.turn < 1 ||
      !LEVELS.some((level) => level.id === attempt.levelId)
    ) {
      return null;
    }
    return attempt;
  };
  const continueAttempt = chooseContinueAttempt();

  const continueButton = makeElement(doc, 'button', 'ls-continue-btn primary-btn');
  continueButton.type = 'button';
  continueButton.dataset.testid = 'continue';
  applyMinTarget(continueButton);
  continueButton.addEventListener('click', () => {
    if (!continueButton.disabled && continueAttempt) {
      options.onContinue?.(continueAttempt.levelId);
    }
  });

  const nodes = makeElement(doc, 'div', 'ls-nodes');
  const reward = makeElement(doc, 'section', 'ls-reward');
  reward.setAttribute('aria-label', 'Gilded Ward reward');
  const rewardTitle = makeElement(doc, 'h2', 'ls-reward-title');
  rewardTitle.textContent = 'Gilded Ward';
  const rewardStatus = makeElement(doc, 'p', 'ls-reward-status');
  const rewardDetail = makeElement(doc, 'p', 'ls-reward-detail');
  reward.append(rewardTitle, rewardStatus, rewardDetail);

  root.append(header, continueButton, nodes, reward);
  container.replaceChildren(root);

  const render = (snapshot: SessionSnapshot = session.getSnapshot()): void => {
    if (continueAttempt) {
      const level = LEVELS.find((item) => item.id === continueAttempt?.levelId);
      const levelName = continueAttempt.levelName ?? level?.name ?? '';
      const namePart = levelName ? ` · ${levelName}` : '';
      continueButton.hidden = false;
      continueButton.disabled = false;
      continueButton.setAttribute('aria-disabled', 'false');
      continueButton.dataset.level = continueAttempt.levelId;
      continueButton.dataset.turn = String(continueAttempt.turn);
      continueButton.textContent = `Continue ${continueAttempt.levelId} · Turn ${continueAttempt.turn}`;
      continueButton.setAttribute(
        'aria-label',
        `Continue ${continueAttempt.levelId}${namePart}, Turn ${continueAttempt.turn}`,
      );
    } else {
      continueButton.hidden = true;
      continueButton.disabled = true;
      continueButton.setAttribute('aria-disabled', 'true');
      delete continueButton.dataset.level;
      delete continueButton.dataset.turn;
      continueButton.textContent = 'Continue';
      continueButton.setAttribute('aria-label', 'Continue, no saved attempt');
    }
    const total = snapshot.totalStars;
    const maxStars = LEVELS.length * 3;
    starsTotal.textContent = `${total} / ${maxStars}`;
    starsSummary.setAttribute(
      'aria-label',
      `Total stars: ${total} of ${maxStars}`,
    );

    nodes.replaceChildren();
    for (const level of LEVELS) {
      const unlocked = snapshot.unlocked.includes(level.id);
      const best = snapshot.best[level.id];
      const earned = best?.stars ?? 0;
      const hint = levelHint(level.id);
      const lockReason = unlockRequirement(level.id);
      const button = makeElement(doc, 'button', 'ls-node');
      button.type = 'button';
      button.dataset.level = level.id;
      button.classList.toggle('is-unlocked', unlocked);
      button.classList.toggle('is-locked', !unlocked);
      applyMinTarget(button);

      const accessibleParts = [
        level.id,
        level.name,
        `Par ${level.par}`,
        `${earned} of 3 stars`,
        hint,
        unlocked ? 'unlocked' : `locked, ${lockReason}`,
      ];
      button.setAttribute('aria-label', accessibleParts.filter(Boolean).join(', '));
      if (!unlocked) {
        button.disabled = true;
        button.setAttribute('aria-disabled', 'true');
      } else {
        button.disabled = false;
        button.setAttribute('aria-disabled', 'false');
      }

      const nodeHeader = makeElement(doc, 'span', 'ls-node-header');
      const nodeId = makeElement(doc, 'span', 'ls-node-id');
      nodeId.textContent = level.id;
      const nodeName = makeElement(doc, 'span', 'ls-node-name');
      nodeName.textContent = level.name;
      const nodePar = makeElement(doc, 'span', 'ls-node-par');
      nodePar.textContent = `Par ${level.par}`;
      nodeHeader.append(nodeId, nodeName, nodePar);

      const starRow = makeElement(doc, 'span', 'ls-star-row');
      const starSlots = makeElement(doc, 'span', 'ls-star-slots');
      starSlots.setAttribute('aria-hidden', 'true');
      for (let index = 0; index < 3; index += 1) {
        const slot = makeElement(
          doc,
          'span',
          index < earned ? 'ls-star-slot filled' : 'ls-star-slot empty',
        );
        slot.dataset.star = String(index + 1);
        slot.textContent = index < earned ? '★' : '☆';
        starSlots.append(slot);
      }
      const starCount = makeElement(doc, 'span', 'ls-star-count');
      starCount.textContent = `${earned} of 3 stars`;
      starRow.append(starSlots, starCount);

      const hintLine = makeElement(doc, 'span', 'ls-node-hint');
      hintLine.textContent = hint;

      const stateLine = makeElement(doc, 'span', 'ls-node-state');
      stateLine.textContent = unlocked ? 'Unlocked' : 'Locked';

      button.append(nodeHeader, starRow, hintLine, stateLine);
      if (!unlocked) {
        const lock = makeElement(doc, 'span', 'ls-lock-reason');
        lock.textContent = lockReason;
        button.append(lock);
      }
      button.addEventListener('click', () => {
        if (!button.disabled && unlocked) {
          options.onStartLevel(level.id);
        }
      });
      nodes.append(button);
    }

    const unlocked = snapshot.gildedWardUnlocked;
    reward.classList.toggle('is-unlocked', unlocked);
    reward.classList.toggle('is-locked', !unlocked);
    reward.dataset.locked = String(!unlocked);
    if (unlocked) {
      rewardStatus.textContent = 'Gilded Ward — unlocked';
      rewardDetail.textContent =
        'Gold-tinted Core + UI trim (cosmetic only, no gameplay power).';
      reward.setAttribute('aria-label', 'Gilded Ward unlocked');
    } else {
      rewardStatus.textContent =
        'Gilded Ward — locked (requires 15 / 15 stars)';
      rewardDetail.textContent = 'Earn all 15★ for the Gilded Ward palette.';
      reward.setAttribute(
        'aria-label',
        'Gilded Ward locked, requires 15 / 15 stars',
      );
    }
  };

  const unsubscribe = session.subscribe(() => render());
  render();

  return {
    root,
    render,
    destroy: () => {
      unsubscribe();
      root.remove();
    },
  };
}
