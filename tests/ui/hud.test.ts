// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { levelToGameState, requireLevel } from '../../src/content/levels';
import { applyAction } from '../../src/rules/engine';
import { baselineIsoLayout } from '../../src/render/iso';
import { buildViewModel } from '../../src/render/viewModel';
import type { GameState } from '../../src/rules/types';
import { mountHud, type HudHandlers } from '../../src/ui/hud';
import { makeState } from '../rules/fixtures';

const L1 = requireLevel('L1');
const layout = baselineIsoLayout();

function makeHandlers(): HudHandlers {
  return {
    onSelectWizard: vi.fn(),
    onSelectSpell: vi.fn(),
    onEndTurn: vi.fn(),
    onChooseDirection: vi.fn(),
  };
}

function setup() {
  const container = document.createElement('div');
  document.body.append(container);
  const hud = mountHud(container, makeHandlers());
  return { container, hud };
}

function viewFor(
  state: GameState,
  targeting: Parameters<typeof buildViewModel>[2]['targeting'] = null,
) {
  return buildViewModel(state, L1, {
    selectedWizard: 'Gust',
    targeting,
  });
}

function assertMinimumTargets(container: HTMLElement): void {
  const buttons = [...container.querySelectorAll('button')];
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) {
    const accessibleName =
      button.getAttribute('aria-label')?.trim() ||
      button.textContent?.trim() ||
      '';
    expect(accessibleName.length).toBeGreaterThan(0);
    const minWidth = Number.parseFloat(button.style.minWidth);
    const minHeight = Number.parseFloat(button.style.minHeight);
    expect(minWidth).toBeGreaterThanOrEqual(44);
    expect(minHeight).toBeGreaterThanOrEqual(44);
    if (button.classList.contains('direction-btn')) {
      expect(Number.parseFloat(button.style.width)).toBe(48);
      expect(Number.parseFloat(button.style.height)).toBe(48);
    }
  }
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('HUD rendering (T4)', () => {
  it('renders the L1 top bar, Core pips, live stars, and squad pips', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container, hud } = setup();
    hud.render(viewFor(levelToGameState(L1)), layout);

    expect(container.querySelector('.hud-title')?.textContent).toBe(
      'L1 · First Spark',
    );
    expect(container.querySelector('.hud-turn')?.textContent).toBe(
      'Turn 1 / Par 2',
    );
    expect(container.querySelector('.core-number')?.textContent).toBe(
      'Core 3/3',
    );
    expect(
      container.querySelector('.core-health')?.getAttribute('aria-label'),
    ).toBe('Core health: 3 of 3');
    expect(container.querySelectorAll('.core-pip.filled')).toHaveLength(3);
    expect(
      container.querySelector('.live-stars')?.getAttribute('aria-label'),
    ).toBe('Live stars: 3 of 3 active');

    const chip = container.querySelector<HTMLButtonElement>(
      'button.squad-chip[data-wizard="Gust"]',
    );
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toContain('Gust');
    expect(chip?.querySelector('[data-pip="move"]')?.textContent).toBe('●');
    expect(chip?.querySelector('[data-pip="cast"]')?.textContent).toBe('●');
    expect(chip?.getAttribute('aria-label')).toContain('Move available');
    expect(chip?.getAttribute('aria-label')).toContain('Cast available');
    assertMinimumTargets(container);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('renders dimmed/disabled spell semantics and accessible tooltips', () => {
    const state = levelToGameState(L1);
    const { container, hud } = setup();
    hud.render(viewFor(state), layout);

    for (const spell of ['Bolt', 'Gale']) {
      const button = container.querySelector<HTMLButtonElement>(
        `[data-spell="${spell}"]`,
      );
      expect(button).not.toBeNull();
      expect(button?.disabled).toBe(false);
      expect(button?.getAttribute('aria-disabled')).toBe('false');
      expect(button?.getAttribute('title')?.length).toBeGreaterThan(0);
      expect(button?.getAttribute('aria-label')).toContain('available');
    }

    const cast = applyAction(state, {
      type: 'bolt',
      wizard: 'Gust',
      target: 'M1',
    });
    expect(cast.ok).toBe(true);
    if (!cast.ok) {
      return;
    }
    hud.render(viewFor(cast.state), layout);
    for (const spell of ['Bolt', 'Gale']) {
      const button = container.querySelector<HTMLButtonElement>(
        `[data-spell="${spell}"]`,
      );
      expect(button?.disabled).toBe(true);
      expect(button?.getAttribute('aria-disabled')).toBe('true');
      expect(button?.classList.contains('is-disabled')).toBe(true);
      expect(button?.getAttribute('aria-label')).toContain('unavailable');
    }
    expect(container.querySelector('.end-turn-btn')?.textContent).toBe(
      'End Turn · Core −0 (Safe)',
    );
    assertMinimumTargets(container);
  });

  it('renders the ordered intent list and predicted End Turn damage', () => {
    const { container, hud } = setup();
    hud.render(viewFor(levelToGameState(L1)), layout);

    const items = [...container.querySelectorAll('.intent-list li')].map(
      (item) => item.textContent,
    );
    expect(items).toEqual([
      '1. M3 MOVE → C3',
      '2. M2 MOVE → C2',
      '3. M1 SMASH Core −1',
    ]);
    expect(container.querySelector('.preview-total')?.textContent).toBe(
      'Total: Core −1',
    );
    const endTurn = container.querySelector<HTMLButtonElement>('.end-turn-btn');
    expect(endTurn?.textContent).toBe('End Turn · Core −1');
    expect(endTurn?.getAttribute('aria-label')).toBe(
      'End Turn, Core minus 1',
    );
    expect(endTurn?.classList.contains('is-lethal')).toBe(false);
  });

  it('renders lethal End Turn styling from preview', () => {
    const lethal = makeState({
      wizards: [{ name: 'Gust', tile: 'C1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D1' }],
      core: 'E1',
      coreHp: 1,
    });
    const { container, hud } = setup();
    hud.render(viewFor(lethal), layout);
    const endTurn = container.querySelector<HTMLButtonElement>('.end-turn-btn');
    expect(endTurn?.textContent).toBe('End Turn · Core −1 (Lethal)');
    expect(endTurn?.classList.contains('is-lethal')).toBe(true);
    expect(endTurn?.getAttribute('aria-label')).toBe(
      'End Turn, Core minus 1, lethal',
    );
  });

  it('renders 48 px Gale direction controls anchored to the target', () => {
    const { container, hud } = setup();
    hud.render(
      viewFor(levelToGameState(L1), {
        kind: 'gale-direction',
        wizard: 'Gust',
        targetId: 'M2',
      }),
      layout,
    );
    const buttons = [
      ...container.querySelectorAll<HTMLButtonElement>('.direction-btn'),
    ];
    expect(buttons).toHaveLength(4);
    const labels = buttons.map((button) =>
      button.getAttribute('aria-label'),
    );
    expect(labels).toEqual([
      'Push North (N)',
      'Push East (E)',
      'Push South (S)',
      'Push West (W)',
    ]);
    for (const button of buttons) {
      expect(button.style.width).toBe('48px');
      expect(button.style.height).toBe('48px');
      expect(button.disabled).toBe(false);
    }
    assertMinimumTargets(container);
  });

  it('renders victory stars and stats with terminal lock', () => {
    const state = levelToGameState(L1);
    const bolt = applyAction(state, {
      type: 'bolt',
      wizard: 'Gust',
      target: 'M1',
    });
    if (!bolt.ok) {
      throw new Error('Bolt should be legal');
    }
    const end = applyAction(bolt.state, { type: 'endTurn' });
    if (!end.ok) {
      throw new Error('End Turn should be legal');
    }
    const gale = applyAction(end.state, {
      type: 'gale',
      wizard: 'Gust',
      target: 'M2',
      direction: 'N',
    });
    if (!gale.ok) {
      throw new Error('Gale should be legal');
    }
    const { container, hud } = setup();
    hud.render(viewFor(gale.state), layout);

    const card = container.querySelector('.victory-card');
    expect(card?.hasAttribute('hidden')).toBe(false);
    expect(card?.textContent).toContain('Victory');
    expect(card?.textContent).toContain('★★★');
    expect(card?.textContent).toContain('3 / 3 stars');
    expect(card?.textContent).toContain('Turn 2 / Par 2');
    expect(card?.textContent).toContain('Core 3/3');
    expect(
      card?.querySelector('.victory-stars')?.getAttribute('aria-label'),
    ).toBe('3 of 3 stars');
    expect(container.querySelector('.game')?.classList.contains('is-terminal')).toBe(
      true,
    );
    const buttons = [...container.querySelectorAll('button')];
    for (const button of buttons) {
      expect(button.disabled).toBe(true);
    }
    assertMinimumTargets(container);
  });

  it('emits no console.error while rendering states', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { hud } = setup();
    const state = levelToGameState(L1);
    hud.render(viewFor(state), layout);
    hud.render(
      viewFor(state, { kind: 'bolt', wizard: 'Gust' }),
      layout,
    );
    hud.render(
      viewFor(state, {
        kind: 'gale-direction',
        wizard: 'Gust',
        targetId: 'M2',
      }),
      layout,
    );
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
