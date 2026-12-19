// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requireLevel } from '../../src/content/levels';
import { COACH_MARKS, ENEMY_REFERENCE } from '../../src/content/reference';
import { createSession } from '../../src/state/session';
import { mountTutorial, type TutorialView } from '../../src/ui/tutorial';

let activeViews: TutorialView[] = [];

function mountFor(levelId: string, session = createSession()) {
  const level = requireLevel(levelId);
  const container = document.createElement('div');
  document.body.append(container);
  const view = mountTutorial(container, { session, level });
  activeViews.push(view);
  return { container, view, session, level };
}

afterEach(() => {
  for (const view of activeViews) {
    view.destroy();
  }
  activeViews = [];
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('tutorial onboarding (T8)', () => {
  it('shows a one-time enemy card per type per session with name, HP, attack, and special', () => {
    const session = createSession();
    const miteMount = mountFor('L1', session);
    const miteCard = miteMount.container.querySelector('.enemy-card');
    expect(miteCard).not.toBeNull();
    expect(miteCard?.textContent).toContain('Mite');
    expect(miteCard?.textContent).toContain('HP: 1');
    expect(miteCard?.textContent).toContain(ENEMY_REFERENCE.Mite.attack);
    expect(miteCard?.textContent).toContain(ENEMY_REFERENCE.Mite.special);
    expect(session.hasSeenEnemy('Mite')).toBe(true);
    expect(miteMount.view.activeEnemyCard).toBe('Mite');
    miteMount.container
      .querySelector<HTMLButtonElement>('.enemy-card-dismiss')
      ?.click();
    expect(miteMount.container.querySelector('.enemy-card')).toBeNull();
    expect(miteMount.view.activeEnemyCard).toBeNull();
    miteMount.view.destroy();

    // Re-entering L1 never re-shows the Mite card in the same session.
    const again = mountFor('L1', session);
    expect(again.container.querySelector('.enemy-card')).toBeNull();
    expect(again.view.showEnemyCard('Mite')).toBe(false);
    again.view.destroy();

    // L2 reveals Spitter once; L3 reveals Brute once.
    const l2 = mountFor('L2', session);
    const spitterCard = l2.container.querySelector('.enemy-card');
    expect(spitterCard?.textContent).toContain('Spitter');
    expect(spitterCard?.textContent).toContain('HP: 2');
    expect(spitterCard?.textContent).toContain(ENEMY_REFERENCE.Spitter.attack);
    expect(spitterCard?.textContent).toContain(ENEMY_REFERENCE.Spitter.special);
    l2.container
      .querySelector<HTMLButtonElement>('.enemy-card-dismiss')
      ?.click();
    expect(l2.container.querySelector('.enemy-card')).toBeNull();
    l2.view.destroy();

    const l3 = mountFor('L3', session);
    const bruteCard = l3.container.querySelector('.enemy-card');
    expect(bruteCard?.textContent).toContain('Brute');
    expect(bruteCard?.textContent).toContain('HP: 4');
    expect(bruteCard?.textContent).toContain(ENEMY_REFERENCE.Brute.attack);
    expect(bruteCard?.textContent).toContain(ENEMY_REFERENCE.Brute.special);
    expect(bruteCard?.textContent).toContain('Heavy');
    l3.container
      .querySelector<HTMLButtonElement>('.enemy-card-dismiss')
      ?.click();
    expect(l3.container.querySelector('.enemy-card')).toBeNull();
    l3.view.destroy();

    const replayL3 = mountFor('L3', session);
    expect(replayL3.container.querySelector('.enemy-card')).toBeNull();
  });

  it('shows exact GDD §6.4 coach marks one line at a time for L1–L3', () => {
    for (const levelId of ['L1', 'L2', 'L3'] as const) {
      const session = createSession();
      const { container, view } = mountFor(levelId, session);
      const expected = COACH_MARKS[levelId] ?? [];
      expect(expected.length).toBeGreaterThan(0);
      expected.forEach((line) => {
        const text = container.querySelector('.coach-mark-text');
        expect(text?.textContent).toBe(line);
        expect(container.querySelectorAll('.coach-mark')).toHaveLength(1);
        const dismiss = container.querySelector<HTMLButtonElement>(
          '.coach-mark-dismiss',
        );
        expect(
          Number.parseFloat(dismiss?.style.minWidth || '0'),
        ).toBeGreaterThanOrEqual(44);
        expect(
          Number.parseFloat(dismiss?.style.minHeight || '0'),
        ).toBeGreaterThanOrEqual(44);
        dismiss?.click();
      });
      expect(container.querySelector('.coach-mark')).toBeNull();
      view.destroy();

      // Once per session: remounting the same level shows no marks.
      const remount = mountFor(levelId, session);
      expect(remount.container.querySelector('.coach-mark')).toBeNull();
      remount.view.destroy();
      document.body.replaceChildren();
    }
  });

  it('shows no forced coach marks on L4 or L5', () => {
    for (const levelId of ['L4', 'L5'] as const) {
      const { container } = mountFor(levelId, createSession());
      expect(container.querySelector('.coach-mark')).toBeNull();
      expect(container.querySelector('.coach-mark-text')).toBeNull();
      document.body.replaceChildren();
    }
  });

  it('auto-dismisses ordered quip lines after 2.5 s each', () => {
    vi.useFakeTimers();
    const session = createSession();
    const base = requireLevel('L4');
    const level = {
      ...base,
      enemies: [],
      quips: { start: ['First line.', 'Second line.'] },
    };
    const container = document.createElement('div');
    document.body.append(container);
    const view = mountTutorial(container, { session, level });
    activeViews.push(view);

    expect(container.querySelector('.quip-text')?.textContent).toBe(
      'First line.',
    );
    expect(view.currentQuip).toBe('First line.');
    vi.advanceTimersByTime(2499);
    expect(view.currentQuip).toBe('First line.');
    vi.advanceTimersByTime(1);
    expect(container.querySelector('.quip-text')?.textContent).toBe(
      'Second line.',
    );
    expect(view.currentQuip).toBe('Second line.');
    vi.advanceTimersByTime(2499);
    expect(view.currentQuip).toBe('Second line.');
    vi.advanceTimersByTime(1);
    expect(view.currentQuip).toBeNull();
    expect(container.querySelector('.quip-bubble')).toBeNull();
  });

  it('dismisses quips on the first tap and cleans timers on destroy', () => {
    vi.useFakeTimers();
    const session = createSession();
    const base = requireLevel('L4');
    const level = {
      ...base,
      enemies: [],
      quips: { start: ['One.', 'Two.'] },
    };
    const container = document.createElement('div');
    document.body.append(container);
    const view = mountTutorial(container, { session, level });
    activeViews.push(view);
    expect(view.currentQuip).toBe('One.');
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(view.currentQuip).toBeNull();
    expect(container.querySelector('.quip-bubble')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(container.querySelector('.quip-bubble')).toBeNull();
    view.destroy();

    // Pending timers are cleared when the view is destroyed.
    const otherContainer = document.createElement('div');
    document.body.append(otherContainer);
    const second = mountTutorial(otherContainer, { session, level });
    activeViews.push(second);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    second.destroy();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(otherContainer.querySelector('.quip-bubble')).toBeNull();
  });
});
