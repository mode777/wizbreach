// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../../src/content/levels';
import { levelHint } from '../../src/content/reference';
import { createSession } from '../../src/state/session';
import { mountLevelSelect, type ActiveAttemptSummary } from '../../src/ui/levelSelect';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function setup(
  session = createSession(),
  activeAttempt: ActiveAttemptSummary | null = null,
) {
  const container = document.createElement('div');
  document.body.append(container);
  const onStartLevel = vi.fn();
  const onContinue = vi.fn();
  const onOpenLedger = vi.fn();
  const onOpenSettings = vi.fn();
  const view = mountLevelSelect(container, {
    session,
    activeAttempt,
    onStartLevel,
    onContinue,
    onOpenLedger,
    onOpenSettings,
  });
  return {
    container,
    session,
    view,
    onStartLevel,
    onContinue,
    onOpenLedger,
    onOpenSettings,
  };
}

describe('Level Select view (T2)', () => {
  it('renders five nodes with names, Par, star slots, hints, and lock state', () => {
    const { container } = setup();
    const nodes = [
      ...container.querySelectorAll<HTMLButtonElement>('.ls-node'),
    ];
    expect(nodes).toHaveLength(5);
    expect(nodes.map((node) => node.dataset.level)).toEqual(
      LEVELS.map((level) => level.id),
    );
    expect(container.querySelector('.ls-title')?.textContent).toBe(
      'Level Select',
    );
    expect(container.querySelector('.ls-stars-total')?.textContent).toBe(
      '0 / 15',
    );

    for (const level of LEVELS) {
      const node = container.querySelector<HTMLButtonElement>(
        `.ls-node[data-level="${level.id}"]`,
      );
      expect(node).not.toBeNull();
      expect(node?.querySelector('.ls-node-name')?.textContent).toBe(
        level.name,
      );
      expect(node?.querySelector('.ls-node-par')?.textContent).toBe(
        `Par ${level.par}`,
      );
      expect(node?.querySelector('.ls-node-hint')?.textContent).toBe(
        levelHint(level.id),
      );
      expect(node?.querySelectorAll('.ls-star-slot')).toHaveLength(3);
      expect(node?.querySelector('.ls-star-count')?.textContent).toBe(
        '0 of 3 stars',
      );
      expect(
        Number.parseFloat(node?.style.minWidth ?? '0'),
      ).toBeGreaterThanOrEqual(44);
      expect(
        Number.parseFloat(node?.style.minHeight ?? '0'),
      ).toBeGreaterThanOrEqual(44);
    }

    const l1 = container.querySelector<HTMLButtonElement>(
      '.ls-node[data-level="L1"]',
    );
    expect(l1?.disabled).toBe(false);
    expect(l1?.querySelector('.ls-node-state')?.textContent).toBe('Unlocked');
    expect(l1?.textContent).not.toContain('to unlock');

    for (let index = 2; index <= 5; index += 1) {
      const node = container.querySelector<HTMLButtonElement>(
        `.ls-node[data-level="L${index}"]`,
      );
      const reason = `Clear L${index - 1} to unlock`;
      expect(node?.disabled).toBe(true);
      expect(node?.getAttribute('aria-disabled')).toBe('true');
      expect(node?.querySelector('.ls-lock-reason')?.textContent).toBe(reason);
      expect(node?.getAttribute('aria-label')).toContain('locked');
      expect(node?.getAttribute('aria-label')).toContain(reason);
      expect(node?.querySelector('.ls-node-state')?.textContent).toBe('Locked');
    }
  });

  it('shows locked and unlocked Gilded Ward status with total stars', () => {
    const { container, session, view } = setup();
    const reward = container.querySelector<HTMLElement>('.ls-reward');
    expect(reward?.dataset.locked).toBe('true');
    expect(reward?.textContent).toContain('requires 15 / 15 stars');
    expect(reward?.getAttribute('aria-label')).toContain(
      'requires 15 / 15 stars',
    );

    for (const level of LEVELS) {
      session.recordWin(level.id, {
        stars: 3,
        turns: level.par,
        coreHp: 3,
        coreMax: 3,
        rewinds: 0,
      });
    }
    view.render();
    const unlockedReward = container.querySelector<HTMLElement>('.ls-reward');
    expect(unlockedReward?.dataset.locked).toBe('false');
    expect(unlockedReward?.textContent).toContain('Gilded Ward — unlocked');
    expect(unlockedReward?.textContent).toContain('cosmetic');
    expect(container.querySelector('.ls-stars-total')?.textContent).toBe(
      '15 / 15',
    );
    expect(
      container
        .querySelector<HTMLButtonElement>('.ls-node[data-level="L5"]')
        ?.disabled,
    ).toBe(false);
  });

  it('opens Help and Settings and starts only unlocked nodes', () => {
    const { container, onStartLevel, onOpenLedger, onOpenSettings } = setup();
    const help = container.querySelector<HTMLButtonElement>('.ls-help-btn');
    const settings = container.querySelector<HTMLButtonElement>(
      '.ls-settings-btn',
    );
    expect(help?.textContent).toContain('?');
    expect(help?.getAttribute('aria-label')).toBe('Rules Ledger');
    expect(Number.parseFloat(help?.style.minWidth ?? '0')).toBeGreaterThanOrEqual(44);
    help?.click();
    expect(onOpenLedger).toHaveBeenCalledTimes(1);
    settings?.click();
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    container
      .querySelector<HTMLButtonElement>('.ls-node[data-level="L1"]')
      ?.click();
    expect(onStartLevel).toHaveBeenCalledWith('L1');
    const locked = container.querySelector<HTMLButtonElement>(
      '.ls-node[data-level="L2"]',
    );
    locked?.click();
    expect(onStartLevel).toHaveBeenCalledTimes(1);
  });

  it('renders a Continue affordance only for a valid active attempt', () => {
    const hidden = setup();
    const hiddenButton = hidden.container.querySelector<HTMLButtonElement>(
      '.ls-continue-btn',
    );
    expect(hiddenButton?.hidden).toBe(true);
    expect(hiddenButton?.disabled).toBe(true);
    hiddenButton?.click();
    expect(hidden.onContinue).not.toHaveBeenCalled();

    document.body.replaceChildren();
    const visible = setup(createSession(), {
      levelId: 'L3',
      levelName: 'Hold the Gate',
      turn: 2,
    });
    const button = visible.container.querySelector<HTMLButtonElement>(
      '.ls-continue-btn',
    );
    expect(button?.hidden).toBe(false);
    expect(button?.disabled).toBe(false);
    expect(button?.dataset.level).toBe('L3');
    expect(button?.dataset.turn).toBe('2');
    expect(button?.textContent).toContain('L3');
    expect(button?.textContent).toContain('Turn 2');
    expect(button?.getAttribute('aria-label')).toContain('Hold the Gate');
    expect(button?.getAttribute('aria-label')).toContain('Turn 2');
    expect(
      Number.parseFloat(button?.style.minWidth ?? '0'),
    ).toBeGreaterThanOrEqual(44);
    button?.click();
    expect(visible.onContinue).toHaveBeenCalledWith('L3');

    document.body.replaceChildren();
    const invalid = setup(createSession(), {
      levelId: 'L9',
      turn: 1,
    });
    const invalidButton = invalid.container.querySelector<HTMLButtonElement>(
      '.ls-continue-btn',
    );
    expect(invalidButton?.hidden).toBe(true);
    expect(invalidButton?.disabled).toBe(true);
  });

  it('unlocks the next node and displays best star slots after a win', () => {
    const { container, session, view } = setup();
    session.recordWin('L1', {
      stars: 2,
      turns: 2,
      coreHp: 3,
      coreMax: 3,
      rewinds: 0,
    });
    view.render();
    const l1 = container.querySelector('.ls-node[data-level="L1"]');
    expect(l1?.querySelectorAll('.ls-star-slot.filled')).toHaveLength(2);
    expect(l1?.querySelector('.ls-star-count')?.textContent).toBe(
      '2 of 3 stars',
    );
    expect(l1?.textContent).toContain('★★☆');
    const l2 = container.querySelector<HTMLButtonElement>(
      '.ls-node[data-level="L2"]',
    );
    expect(l2?.disabled).toBe(false);
    expect(l2?.querySelector('.ls-lock-reason')).toBeNull();
    expect(container.querySelector('.ls-stars-total')?.textContent).toBe(
      '2 / 15',
    );
  });
});
