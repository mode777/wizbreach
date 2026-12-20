import type { LevelData } from '../content/types';
import { enemyCardCopy } from '../content/reference';
import type { EnemyKind } from '../rules/types';
import type { Session } from '../state/session';
import { createFocusTrap, type FocusTrapHandle } from '../a11y/focus';
import { applyMinTarget, makeElement } from './dom';

/**
 * Onboarding layer (SCR-ENEMYCARD / SCR-COACH): one-time enemy cards per
 * session, L1–L3 coach marks (no forced L4–L5 marks), and level-start quips
 * with ordered 2.5 s auto-dismiss timers or first-tap dismissal.
 */

export interface TutorialTimers {
  readonly setTimeout: (handler: () => void, ms: number) => ReturnType<typeof setTimeout>;
  readonly clearTimeout: (handle: ReturnType<typeof setTimeout>) => void;
}

export interface TutorialOptions {
  readonly session: Session;
  readonly level: LevelData;
  readonly timers?: TutorialTimers;
  readonly onQuip?: (text: string) => void;
}

export interface TutorialView {
  readonly root: HTMLElement;
  readonly currentQuip: string | null;
  readonly currentCoachMark: string | null;
  readonly activeEnemyCard: EnemyKind | null;
  readonly showEnemyCard: (kind?: EnemyKind) => boolean;
  readonly dismissEnemyCard: () => boolean;
  readonly dismissCoachMark: () => boolean;
  readonly dismissQuips: () => void;
  readonly destroy: () => void;
}

const QUIP_DURATION_MS = 2500;

export function mountTutorial(
  container: HTMLElement,
  options: TutorialOptions,
): TutorialView {
  const doc = container.ownerDocument;
  const { session, level } = options;
  const timers: TutorialTimers = options.timers ?? {
    setTimeout: (handler, ms) => globalThis.setTimeout(handler, ms),
    clearTimeout: (handle) => globalThis.clearTimeout(handle),
  };

  const root = makeElement(doc, 'div', 'tutorial-root');
  root.dataset.testid = 'tutorial';
  container.append(root);

  // ---- First-time enemy cards -------------------------------------------
  const levelKinds: EnemyKind[] = [];
  for (const enemy of level.enemies) {
    const kind = enemy.kind as EnemyKind;
    if (!levelKinds.includes(kind)) {
      levelKinds.push(kind);
    }
  }
  const pendingKinds: EnemyKind[] = levelKinds.filter(
    (kind) => !session.hasSeenEnemy(kind),
  );
  let activeKind: EnemyKind | null = null;
  let enemyCardElement: HTMLElement | null = null;
  let enemyCardTrap: FocusTrapHandle | null = null;

  const dismissEnemyCard = (): boolean => {
    if (activeKind === null) {
      return false;
    }
    activeKind = null;
    enemyCardTrap?.destroy();
    enemyCardTrap = null;
    enemyCardElement?.remove();
    enemyCardElement = null;
    return true;
  };

  const renderEnemyCard = (kind: EnemyKind): void => {
    dismissEnemyCard();
    const copy = enemyCardCopy(kind);
    activeKind = kind;
    session.markEnemySeen(kind);

    const card = makeElement(doc, 'section', 'enemy-card');
    card.dataset.enemy = kind;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', `New Breaching: ${kind}`);
    const heading = makeElement(doc, 'h2', 'enemy-card-title');
    heading.textContent = `NEW BREACHING: ${kind.toUpperCase()}`;
    const name = makeElement(doc, 'p', 'enemy-card-name');
    name.textContent = copy.name;
    const hp = makeElement(doc, 'p', 'enemy-card-hp');
    hp.textContent = `HP: ${copy.hp}`;
    const pips = makeElement(doc, 'div', 'enemy-card-pips');
    pips.setAttribute('aria-hidden', 'true');
    for (let index = 0; index < copy.hp; index += 1) {
      const pip = makeElement(doc, 'span', 'enemy-hp-pip');
      pip.textContent = '●';
      pips.append(pip);
    }
    const movement = makeElement(doc, 'p', 'enemy-card-movement');
    movement.textContent = copy.movement;
    const attack = makeElement(doc, 'p', 'enemy-card-attack');
    attack.textContent = `Attack: ${copy.attack}`;
    const special = makeElement(doc, 'p', 'enemy-card-special');
    special.textContent = `Special: ${copy.special}`;
    const dismiss = makeElement(doc, 'button', 'enemy-card-dismiss');
    dismiss.type = 'button';
    dismiss.textContent = 'Dismiss';
    dismiss.setAttribute('aria-label', `Dismiss ${kind} card`);
    applyMinTarget(dismiss);
    dismiss.addEventListener('click', () => {
      dismissEnemyCard();
      showEnemyCard();
    });
    card.append(heading, name, hp, pips, movement, attack, special, dismiss);
    enemyCardElement = card;
    root.append(card);
    enemyCardTrap = createFocusTrap(card, {
      doc,
      onEscape: () => {
        dismissEnemyCard();
        showEnemyCard();
      },
    });
    enemyCardTrap.activate();
  };

  const showEnemyCard = (kind?: EnemyKind): boolean => {
    if (kind) {
      if (session.hasSeenEnemy(kind)) {
        return false;
      }
      renderEnemyCard(kind);
      return true;
    }
    while (pendingKinds.length > 0) {
      const next = pendingKinds.shift();
      if (next && !session.hasSeenEnemy(next)) {
        renderEnemyCard(next);
        return true;
      }
    }
    return false;
  };

  // ---- Coach marks (L1–L3 only, once per session) -----------------------
  const marks = session.claimCoachMarks(level.id);
  let markIndex = 0;
  let coachElement: HTMLElement | null = null;
  let coachText: HTMLElement | null = null;

  const renderCoachMark = (): void => {
    coachElement?.remove();
    coachElement = null;
    coachText = null;
    const text = marks[markIndex];
    if (text === undefined) {
      return;
    }
    const bubble = makeElement(doc, 'aside', 'coach-mark');
    bubble.setAttribute('role', 'note');
    const line = makeElement(doc, 'p', 'coach-mark-text');
    line.textContent = text;
    const dismiss = makeElement(doc, 'button', 'coach-mark-dismiss');
    dismiss.type = 'button';
    dismiss.textContent = 'Dismiss';
    dismiss.setAttribute('aria-label', 'Dismiss coach mark');
    applyMinTarget(dismiss);
    dismiss.addEventListener('click', () => {
      dismissCoachMark();
    });
    bubble.append(line, dismiss);
    coachElement = bubble;
    coachText = line;
    root.append(bubble);
  };

  const dismissCoachMark = (): boolean => {
    if (coachElement === null) {
      return false;
    }
    markIndex += 1;
    renderCoachMark();
    return true;
  };

  if (marks.length > 0) {
    renderCoachMark();
  }

  // ---- Level-start quips -------------------------------------------------
  const quips = level.quips?.start ?? [];
  let quipIndex = -1;
  let quipTimer: ReturnType<typeof setTimeout> | null = null;
  let quipElement: HTMLElement | null = null;
  let currentQuip: string | null = null;

  const clearQuipTimer = (): void => {
    if (quipTimer !== null) {
      timers.clearTimeout(quipTimer);
      quipTimer = null;
    }
  };

  const clearQuipElement = (): void => {
    quipElement?.remove();
    quipElement = null;
    currentQuip = null;
  };

  const showQuipAt = (index: number): void => {
    clearQuipTimer();
    clearQuipElement();
    if (index < 0 || index >= quips.length) {
      return;
    }
    const text = quips[index];
    if (text === undefined) {
      return;
    }
    quipIndex = index;
    currentQuip = text;
    options.onQuip?.(text);
    const bubble = makeElement(doc, 'aside', 'quip-bubble');
    bubble.setAttribute('role', 'status');
    bubble.setAttribute('aria-live', 'polite');
    const line = makeElement(doc, 'p', 'quip-text');
    line.textContent = text;
    bubble.append(line);
    quipElement = bubble;
    root.append(bubble);
    quipTimer = timers.setTimeout(() => {
      quipTimer = null;
      showQuipAt(quipIndex + 1);
    }, QUIP_DURATION_MS);
  };

  const dismissQuips = (): void => {
    clearQuipTimer();
    clearQuipElement();
    quipIndex = quips.length;
  };

  if (quips.length > 0) {
    showQuipAt(0);
  }

  const onFirstTap = (): void => {
    if (currentQuip !== null) {
      dismissQuips();
    }
  };
  doc.addEventListener('click', onFirstTap, true);
  doc.addEventListener('pointerdown', onFirstTap, true);

  // Initial first-time enemy card(s) for kinds appearing in this level.
  if (pendingKinds.length > 0) {
    showEnemyCard();
  }

  const view: TutorialView = {
    root,
    get currentQuip(): string | null {
      return currentQuip;
    },
    get currentCoachMark(): string | null {
      return coachText?.textContent ?? null;
    },
    get activeEnemyCard(): EnemyKind | null {
      return activeKind;
    },
    showEnemyCard,
    dismissEnemyCard,
    dismissCoachMark,
    dismissQuips,
    destroy: () => {
      clearQuipTimer();
      clearQuipElement();
      enemyCardTrap?.destroy();
      enemyCardTrap = null;
      doc.removeEventListener('click', onFirstTap, true);
      doc.removeEventListener('pointerdown', onFirstTap, true);
      root.remove();
    },
  };
  return view;
}
