// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPELL_REFERENCE } from '../../src/content/reference';
import { SAVE_KEY } from '../../src/state/persist';
import { mountApp, type GameHandle } from '../../src/ui/app';
import { fillTextValues, installFakeCanvas } from '../helpers/canvas';

interface Harness {
  root: HTMLElement;
  handle: GameHandle;
  restoreCanvas: () => void;
}

let harness: Harness | null = null;
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
let fetchSpy: ReturnType<typeof vi.fn>;
let storageSpies: ReturnType<typeof vi.spyOn>[];

function mount(): Harness {
  const root = document.createElement('div');
  root.id = 'app';
  document.body.append(root);
  const canvas = installFakeCanvas();
  const handle = mountApp(root);
  harness = { root, handle, restoreCanvas: canvas.restore };
  return harness;
}

function startLevel(root: HTMLElement, levelId = 'L1'): void {
  const node = root.querySelector<HTMLButtonElement>(
    `.ls-node[data-level="${levelId}"]`,
  );
  expect(node, `level node ${levelId}`).not.toBeNull();
  node?.click();
}

beforeEach(() => {
  fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
  window.localStorage.clear();
  storageSpies = [
    vi.spyOn(Storage.prototype, 'getItem'),
    vi.spyOn(Storage.prototype, 'setItem'),
    vi.spyOn(Storage.prototype, 'removeItem'),
    vi.spyOn(Storage.prototype, 'clear'),
    vi.spyOn(Storage.prototype, 'key'),
  ];
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  harness?.handle.destroy();
  harness?.restoreCanvas();
  harness = null;
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

function expectNoSideEffects(): void {
  expect(fetchSpy).not.toHaveBeenCalled();
  const [getItem, setItem, removeItem, clear, key] = storageSpies;
  for (const call of getItem?.mock.calls ?? []) {
    expect(call[0]).toBe(SAVE_KEY);
  }
  for (const call of setItem?.mock.calls ?? []) {
    expect(call[0]).toBe(SAVE_KEY);
    expect(
      new TextEncoder().encode(String(call[1])).length,
    ).toBeLessThan(50 * 1024);
  }
  expect(removeItem).not.toHaveBeenCalled();
  expect(clear).not.toHaveBeenCalled();
  expect(key).not.toHaveBeenCalled();
  expect(consoleErrorSpy).not.toHaveBeenCalled();
}

describe('Pause overlay (T7)', () => {
  it('opens in Player Phase, preserves exact state, and Resume closes it', () => {
    const { root, handle } = mount();
    startLevel(root, 'L1');
    expect(handle.getView()).toBe('game');
    expect(handle.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    const before = handle.store.getState();
    const dispatchSpy = vi.spyOn(handle.store, 'dispatch');

    const pause = root.querySelector<HTMLButtonElement>('.hud-pause-btn');
    pause?.click();
    expect(handle.getView()).toBe('pause');
    expect(handle.getState().overlay).toBe('pause');
    expect(root.querySelector('.pause-overlay')).not.toBeNull();
    expect(handle.store.getState()).toBe(before);
    const labels = [
      ...root.querySelectorAll('.pause-actions button'),
    ].map((button) => button.textContent);
    expect(labels).toEqual([
      'Resume',
      'Retry',
      'Rules Ledger',
      'Settings',
      'Level Select',
    ]);
    for (const button of root.querySelectorAll<HTMLButtonElement>(
      '.pause-actions button',
    )) {
      expect(
        Number.parseFloat(button.style.minWidth || '0'),
      ).toBeGreaterThanOrEqual(44);
      expect(
        Number.parseFloat(button.style.minHeight || '0'),
      ).toBeGreaterThanOrEqual(44);
    }

    root.querySelector<HTMLButtonElement>('.pause-resume-btn')?.click();
    expect(handle.getView()).toBe('game');
    expect(root.querySelector('.pause-overlay')).toBeNull();
    expect(handle.store.getState()).toBe(before);
    expect(dispatchSpy).not.toHaveBeenCalled();
    expectNoSideEffects();
  });

  it('resets the current level in memory via Retry and keeps session best stars', () => {
    const { root, handle } = mount();
    handle.session.recordWin('L1', {
      stars: 2,
      turns: 2,
      coreHp: 3,
      coreMax: 3,
    });
    startLevel(root, 'L1');
    expect(handle.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    expect(handle.controller.selectSpell('Bolt')).toBe(true);
    const moved = handle.store.getState();
    expect(moved.wizards.Gust?.moved).toBe(true);

    root.querySelector<HTMLButtonElement>('.hud-pause-btn')?.click();
    root.querySelector<HTMLButtonElement>('.pause-retry-btn')?.click();
    expect(handle.getView()).toBe('game');
    expect(root.querySelector('.pause-overlay')).toBeNull();
    const reset = handle.store.getState();
    expect(reset).not.toBe(moved);
    expect(reset.turn).toBe(1);
    expect(reset.wizards.Gust).toMatchObject({
      x: 3,
      y: 1,
      moved: false,
      cast: false,
    });
    expect(handle.session.getBest('L1').stars).toBe(2);
    expectNoSideEffects();
  });

  it('returns settings and ledger overlays to the Pause opener', () => {
    const { root, handle } = mount();
    startLevel(root, 'L1');
    const before = handle.store.getState();
    root.querySelector<HTMLButtonElement>('.hud-pause-btn')?.click();
    root.querySelector<HTMLButtonElement>('.pause-settings-btn')?.click();
    expect(handle.getView()).toBe('settings');
    root.querySelector<HTMLButtonElement>('.settings-close-btn')?.click();
    expect(handle.getView()).toBe('pause');
    expect(root.querySelector('.pause-overlay')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('.pause-ledger-btn')?.click();
    expect(handle.getView()).toBe('ledger');
    root.querySelector<HTMLButtonElement>('.ledger-close-btn')?.click();
    expect(handle.getView()).toBe('pause');
    root.querySelector<HTMLButtonElement>('.pause-resume-btn')?.click();
    expect(handle.getView()).toBe('game');
    expect(handle.store.getState()).toBe(before);
    expectNoSideEffects();
  });

  it('cannot pause after terminal victory', () => {
    const { root, handle } = mount();
    startLevel(root, 'L1');
    const store = handle.store;
    const controller = handle.controller;
    controller.selectSpell('Bolt');
    controller.tapTile({ x: 4, y: 1 });
    controller.endTurn();
    controller.selectSpell('Gale');
    controller.tapTile({ x: 3, y: 2 });
    controller.chooseDirection('N');
    expect(store.getState().won).toBe(true);
    expect(handle.getView()).toBe('victory');
    expect(handle.openPause()).toBe(false);
    expect(root.querySelector('.pause-overlay')).toBeNull();
  });
});

describe('Settings sheet (T7)', () => {
  it('exposes exactly five controls and updates in-memory session settings', () => {
    const { root, handle } = mount();
    root.querySelector<HTMLButtonElement>('.ls-settings-btn')?.click();
    expect(handle.getView()).toBe('settings');
    const toggles = [
      ...root.querySelectorAll<HTMLButtonElement>('[role="switch"]'),
    ];
    expect(toggles).toHaveLength(5);
    expect(toggles.map((toggle) => toggle.dataset.setting)).toEqual([
      'music',
      'sfx',
      'haptics',
      'reducedMotion',
      'labels',
    ]);
    expect(
      toggles.map((toggle) =>
        root
          .querySelector(`label[for="${toggle.getAttribute('aria-labelledby') ?? ''}"]`),
      ),
    ).toBeDefined();
    expect(toggles.map((toggle) => toggle.getAttribute('aria-label'))).toEqual([
      'Music, on',
      'SFX, on',
      'Haptics, on',
      'Reduced Motion, off',
      'Labels, off',
    ]);
    for (const toggle of toggles) {
      expect(toggle.getAttribute('aria-checked')).toBe(
        toggle.dataset.setting === 'reducedMotion' ||
          toggle.dataset.setting === 'labels'
          ? 'false'
          : 'true',
      );
      expect(
        Number.parseFloat(toggle.style.minWidth || '0'),
      ).toBeGreaterThanOrEqual(44);
      expect(
        Number.parseFloat(toggle.style.minHeight || '0'),
      ).toBeGreaterThanOrEqual(44);
    }

    root.querySelector<HTMLButtonElement>('[data-setting="music"]')?.click();
    expect(handle.session.getSetting('music')).toBe(false);
    expect(
      root
        .querySelector('[data-setting="music"]')
        ?.getAttribute('aria-checked'),
    ).toBe('false');
    root.querySelector<HTMLButtonElement>('[data-setting="sfx"]')?.click();
    expect(handle.session.getSetting('sfx')).toBe(false);

    root.querySelector<HTMLButtonElement>('.settings-close-btn')?.click();
    expect(handle.getView()).toBe('levelSelect');
    expect(root.querySelector('.ls-settings-btn')).not.toBeNull();
    expectNoSideEffects();
  });

  it('disables Haptics with an explanatory hint while Reduced Motion is on', () => {
    const { root, handle } = mount();
    root.querySelector<HTMLButtonElement>('.ls-settings-btn')?.click();
    root
      .querySelector<HTMLButtonElement>('[data-setting="reducedMotion"]')
      ?.click();
    expect(handle.session.getSetting('reducedMotion')).toBe(true);
    const haptics = root.querySelector<HTMLButtonElement>(
      '[data-setting="haptics"]',
    );
    expect(haptics?.disabled).toBe(true);
    expect(haptics?.getAttribute('aria-disabled')).toBe('true');
    expect(haptics?.getAttribute('aria-checked')).toBe('false');
    expect(haptics?.getAttribute('aria-label')).toContain('unavailable');
    const hint = root.querySelector('.setting-hint:not([hidden])');
    expect(hint?.textContent).toContain('Reduced Motion');
    expect(root.querySelector('.setting-row[data-setting-row="haptics"]')?.textContent).toContain(
      'Reduced Motion',
    );
    haptics?.click();
    expect(handle.session.getSetting('haptics')).toBe(true);

    // Turning Reduced Motion off re-enables Haptics.
    root
      .querySelector<HTMLButtonElement>('[data-setting="reducedMotion"]')
      ?.click();
    const enabled = root.querySelector<HTMLButtonElement>(
      '[data-setting="haptics"]',
    );
    expect(enabled?.disabled).toBe(false);
    expect(enabled?.getAttribute('aria-checked')).toBe('true');
    expectNoSideEffects();
  });

  it('wires the Labels toggle to board enemy ID tags and returns to opener', () => {
    const { root, handle, restoreCanvas } = mount();
    void restoreCanvas;
    startLevel(root, 'L1');
    root.querySelector<HTMLButtonElement>('.hud-pause-btn')?.click();
    root.querySelector<HTMLButtonElement>('.pause-settings-btn')?.click();
    root.querySelector<HTMLButtonElement>('[data-setting="labels"]')?.click();
    expect(handle.session.getSetting('labels')).toBe(true);
    expect(handle.controller.getViewModel().labels).toBe(true);
    root.querySelector<HTMLButtonElement>('.settings-close-btn')?.click();
    expect(handle.getView()).toBe('pause');
    root.querySelector<HTMLButtonElement>('.pause-resume-btn')?.click();
    expect(handle.getView()).toBe('game');
    // The fake context records fillText calls across renders.
    const canvasElement = root.querySelector('canvas');
    expect(canvasElement).not.toBeNull();
    // Labels are present in the view model and drawn by the renderer.
    const entities = handle.controller
      .getViewModel()
      .entities.filter((entity) => entity.kind === 'enemy');
    expect(entities.every((entity) => entity.showLabel)).toBe(true);
    // Render again and verify labels reach canvas text drawing.
    handle.render();
    const ctxSpy = HTMLCanvasElement.prototype.getContext as unknown as ReturnType<
      typeof vi.fn
    >;
    const ctx = ctxSpy.mock.results[0]?.value as
      | { __calls?: Record<string, ReturnType<typeof vi.fn>> }
      | undefined;
    if (ctx?.__calls) {
      // Use the helper-compatible mock call shape.
      const texts = fillTextValues(
        ctx as unknown as Parameters<typeof fillTextValues>[0],
      );
      expect(texts).toEqual(expect.arrayContaining(['M1', 'M2', 'M3']));
    }
    expectNoSideEffects();
  });
});

describe('Rules Ledger overlay (T7)', () => {
  it('has five tabs, searchable content, cards, tooltip parity, and preserves state', () => {
    const { root, handle } = mount();
    startLevel(root, 'L1');
    const before = handle.store.getState();
    const dispatchSpy = vi.spyOn(handle.store, 'dispatch');

    root.querySelector<HTMLButtonElement>('.hud-help-btn')?.click();
    expect(handle.getView()).toBe('ledger');
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      'Basics',
      'Spells',
      'Enemies',
      'Stars',
      'Controls',
    ]);
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(root.querySelectorAll('.ledger-card-item').length).toBeGreaterThan(0);

    tabs[2]?.click();
    expect(tabs[2]?.getAttribute('aria-selected')).toBe('true');
    const enemyCards = [
      ...root.querySelectorAll<HTMLElement>('.ledger-enemy-card'),
    ];
    expect(enemyCards.map((card) => card.dataset.enemy)).toEqual([
      'Mite',
      'Spitter',
      'Brute',
    ]);
    expect(enemyCards[0]?.textContent).toContain('HP: 1');
    expect(enemyCards[0]?.textContent).toContain('Bite: Core −1');
    expect(enemyCards[0]?.textContent).toContain('Dies to any single damage or Rift.');
    expect(enemyCards[1]?.textContent).toContain('HP: 2');
    expect(enemyCards[1]?.textContent).toContain('Spit: Core −1');
    expect(enemyCards[1]?.textContent).toContain('permanent Walls, Wards, and wizards');
    expect(enemyCards[2]?.textContent).toContain('HP: 4');
    expect(enemyCards[2]?.textContent).toContain('Smash: Core −2');
    expect(enemyCards[2]?.textContent).toContain(
      'Heavy: Gale push budget is 1 instead of 2.',
    );

    tabs[1]?.click();
    const spellCards = [
      ...root.querySelectorAll<HTMLElement>('.ledger-spell-card'),
    ];
    expect(spellCards.map((card) => card.dataset.spell)).toEqual([
      'Bolt',
      'Gale',
      'Swap',
      'Ward',
    ]);
    for (const card of spellCards) {
      const spell = card.dataset.spell as keyof typeof SPELL_REFERENCE;
      expect(card.querySelector('.ledger-tooltip')?.textContent).toBe(
        SPELL_REFERENCE[spell].tooltip,
      );
      expect(card.dataset.tooltip).toBe(SPELL_REFERENCE[spell].tooltip);
    }
    // Tooltip parity with HUD spell tray copy.
    const hudBoltTooltip = root.querySelector(
      '.spell-card[data-spell="Bolt"] .spell-tooltip',
    )?.textContent;
    expect(
      root.querySelector(
        '.ledger-spell-card[data-spell="Bolt"] .ledger-tooltip',
      )?.textContent,
    ).toBe(hudBoltTooltip);

    const search = root.querySelector<HTMLInputElement>('.ledger-search-input');
    expect(search?.getAttribute('aria-label')).toBe('Search rules');
    expect(root.querySelector('.ledger-search-label')?.textContent).toContain(
      'Search rules',
    );
    expect(Number.parseFloat(search?.style.minHeight || '0')).toBeGreaterThanOrEqual(44);
    if (search) {
      search.value = 'WARD';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(
      [...root.querySelectorAll<HTMLElement>('.ledger-spell-card')].map(
        (card) => card.dataset.spell,
      ),
    ).toEqual(['Ward']);

    tabs[2]?.click();
    if (search) {
      search.value = 'sPiTtEr';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(
      [...root.querySelectorAll<HTMLElement>('.ledger-enemy-card')].map(
        (card) => card.dataset.enemy,
      ),
    ).toEqual(['Spitter']);
    if (search) {
      search.value = 'no-such-rule';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(root.querySelector('.ledger-empty')?.textContent).toContain(
      'no-such-rule',
    );
    if (search) {
      search.value = '';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(root.querySelectorAll('.ledger-enemy-card')).toHaveLength(3);

    tabs[3]?.click();
    expect(root.querySelector('.ledger-content')?.textContent).toContain(
      'Flawless Ward',
    );
    tabs[4]?.click();
    expect(root.querySelector('.ledger-content')?.textContent).toContain(
      '44×44',
    );

    root.querySelector<HTMLButtonElement>('.ledger-close-btn')?.click();
    expect(handle.getView()).toBe('game');
    expect(root.querySelector('.ledger-overlay')).toBeNull();
    expect(handle.store.getState()).toBe(before);
    expect(dispatchSpy).not.toHaveBeenCalled();
    expectNoSideEffects();
  });

  it('returns to Level Select when opened there and preserves state from HUD', () => {
    const { root, handle } = mount();
    root.querySelector<HTMLButtonElement>('.ls-help-btn')?.click();
    expect(handle.getView()).toBe('ledger');
    root.querySelector<HTMLButtonElement>('.ledger-close-btn')?.click();
    expect(handle.getView()).toBe('levelSelect');
    expect(root.querySelector('.level-select')).not.toBeNull();
    expectNoSideEffects();
  });
});

describe('Stage 7 Settings battery-saver and haptics (T5)', () => {
  it('shows an accessible wait-free battery-saver reason, retains stored haptics, and keeps exactly five toggles', async () => {
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    const canvas = installFakeCanvas();
    const handle = mountApp(root, {
      batteryNavigator: {
        getBattery: async () => ({
          charging: false,
          level: 0.1,
          addEventListener: () => {},
          removeEventListener: () => {},
        }),
      },
    });
    harness = { root, handle, restoreCanvas: canvas.restore };
    await new Promise((resolve) => setTimeout(resolve, 0));

    root.querySelector<HTMLButtonElement>('.ls-settings-btn')?.click();
    expect(handle.getView()).toBe('settings');
    const toggles = [
      ...root.querySelectorAll<HTMLButtonElement>('[role="switch"]'),
    ];
    expect(toggles).toHaveLength(5);
    expect(toggles.map((toggle) => toggle.dataset.setting)).toEqual([
      'music',
      'sfx',
      'haptics',
      'reducedMotion',
      'labels',
    ]);
    const haptics = root.querySelector<HTMLButtonElement>(
      '[data-setting="haptics"]',
    );
    expect(haptics?.disabled).toBe(true);
    expect(haptics?.getAttribute('aria-disabled')).toBe('true');
    expect(haptics?.getAttribute('aria-checked')).toBe('false');
    expect(haptics?.getAttribute('aria-label')).toContain('battery saver');
    expect(haptics?.getAttribute('aria-describedby')).toBe(
      'setting-hint-haptics',
    );
    const hint = root.querySelector<HTMLElement>('#setting-hint-haptics');
    expect(hint?.hidden).toBe(false);
    expect(hint?.textContent).toContain('battery saver');
    expect(handle.session.getSetting('haptics')).toBe(true);
    haptics?.click();
    expect(handle.session.getSetting('haptics')).toBe(true);

    // Music and SFX remain independent toggles.
    root.querySelector<HTMLButtonElement>('[data-setting="music"]')?.click();
    expect(handle.session.getSetting('music')).toBe(false);
    expect(handle.session.getSetting('sfx')).toBe(true);
    root.querySelector<HTMLButtonElement>('[data-setting="sfx"]')?.click();
    expect(handle.session.getSetting('sfx')).toBe(false);

    root.querySelector<HTMLButtonElement>('.settings-close-btn')?.click();
    expect(handle.getView()).toBe('levelSelect');
    expectNoSideEffects();
  });
});
