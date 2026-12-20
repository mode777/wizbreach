// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountApp, type GameHandle } from '../../src/ui/app';
import { mountPauseOverlay, mountSettingsOverlay } from '../../src/ui/overlays';
import { mountLedgerOverlay } from '../../src/ui/ledger';
import { createSession } from '../../src/state/session';
import { installFakeCanvas } from '../helpers/canvas';

const STYLES_PATH = resolve(process.cwd(), 'src/styles.css');

let handle: GameHandle | null = null;
let fake: ReturnType<typeof installFakeCanvas>;
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

function mount() {
  const root = document.createElement('div');
  root.id = 'app';
  document.body.append(root);
  fake = installFakeCanvas();
  handle = mountApp(root);
  return { root, handle };
}

function pressKey(target: EventTarget, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

function accessibleName(element: HTMLElement): string {
  return (
    element.getAttribute('aria-label')?.trim() ||
    element.textContent?.trim() ||
    element.getAttribute('title')?.trim() ||
    ''
  );
}

beforeEach(() => {
  window.localStorage.clear();
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  // jsdom has no rAF; explicit default animation behavior stays inactive.
});

afterEach(() => {
  handle?.destroy();
  handle = null;
  fake?.restore();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('dialog semantics, focus trap, escape, and restore (T7)', () => {
  it('traps Tab/Shift+Tab, closes on Escape, and restores focus for Pause/Settings/Ledger including nested pause views', () => {
    const { root, handle: active } = mount();
    active.startLevel('L1');
    const pauseButton = root.querySelector<HTMLButtonElement>('.hud-pause-btn');
    expect(pauseButton).not.toBeNull();
    pauseButton?.focus();
    pauseButton?.click();
    expect(active.getView()).toBe('pause');
    const pauseOverlay = root.querySelector<HTMLElement>('.pause-overlay');
    expect(pauseOverlay?.getAttribute('role')).toBe('dialog');
    expect(pauseOverlay?.getAttribute('aria-modal')).toBe('true');
    expect(pauseOverlay?.contains(document.activeElement)).toBe(true);

    const pauseButtons = [
      ...(pauseOverlay?.querySelectorAll<HTMLButtonElement>('button') ?? []),
    ];
    const first = pauseButtons[0];
    const last = pauseButtons[pauseButtons.length - 1];
    expect(first).toBeDefined();
    expect(last).toBeDefined();
    last?.focus();
    const forward = pressKey(last ?? document, 'Tab');
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);
    first?.focus();
    const backward = pressKey(first ?? document, 'Tab', { shiftKey: true });
    expect(backward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    // Pause → Settings: nested dialog traps focus and restores to pause control.
    const settingsButton = root.querySelector<HTMLButtonElement>(
      '.pause-settings-btn',
    );
    settingsButton?.focus();
    settingsButton?.click();
    expect(active.getView()).toBe('settings');
    const settingsOverlay = root.querySelector<HTMLElement>('.settings-overlay');
    expect(settingsOverlay?.getAttribute('role')).toBe('dialog');
    expect(settingsOverlay?.getAttribute('aria-modal')).toBe('true');
    expect(settingsOverlay?.contains(document.activeElement)).toBe(true);
    pressKey(document.activeElement ?? document, 'Escape');
    expect(active.getView()).toBe('pause');
    expect(document.activeElement).toBe(
      root.querySelector('.pause-settings-btn'),
    );

    // Pause → Ledger: restore to the new pause Ledger control.
    const ledgerButton = root.querySelector<HTMLButtonElement>(
      '.pause-ledger-btn',
    );
    ledgerButton?.focus();
    ledgerButton?.click();
    expect(active.getView()).toBe('ledger');
    const ledgerOverlay = root.querySelector<HTMLElement>('.ledger-overlay');
    expect(ledgerOverlay?.getAttribute('role')).toBe('dialog');
    expect(ledgerOverlay?.getAttribute('aria-modal')).toBe('true');
    expect(ledgerOverlay?.contains(document.activeElement)).toBe(true);
    pressKey(document.activeElement ?? document, 'Escape');
    expect(active.getView()).toBe('pause');
    expect(document.activeElement).toBe(
      root.querySelector('.pause-ledger-btn'),
    );

    // Escape closes Pause and restores focus to the HUD Pause control.
    pressKey(document.activeElement ?? document, 'Escape');
    expect(active.getView()).toBe('game');
    expect(document.activeElement).toBe(pauseButton);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('restores focus to Level Select Help/Settings openers and direct overlay mounts', () => {
    const { root, handle: active } = mount();
    const help = root.querySelector<HTMLButtonElement>('.ls-help-btn');
    help?.focus();
    help?.click();
    expect(active.getView()).toBe('ledger');
    expect(
      root.querySelector('.ledger-overlay')?.contains(document.activeElement),
    ).toBe(true);
    pressKey(document.activeElement ?? document, 'Escape');
    expect(active.getView()).toBe('levelSelect');
    expect(document.activeElement).toBe(help);

    const settings = root.querySelector<HTMLButtonElement>('.ls-settings-btn');
    settings?.focus();
    settings?.click();
    expect(active.getView()).toBe('settings');
    pressKey(document.activeElement ?? document, 'Escape');
    expect(active.getView()).toBe('levelSelect');
    expect(document.activeElement).toBe(settings);

    // Direct mounts also expose dialog roles and focus entry/restore.
    const container = document.createElement('div');
    document.body.append(container);
    const opener = document.createElement('button');
    opener.textContent = 'opener';
    container.append(opener);
    opener.focus();
    const onResume = vi.fn();
    const pause = mountPauseOverlay(container, {
      onResume,
      onRetry: vi.fn(),
      onOpenSettings: vi.fn(),
      onOpenLedger: vi.fn(),
      onLevelSelect: vi.fn(),
    });
    expect(pause.root.contains(document.activeElement)).toBe(true);
    pressKey(document.activeElement ?? document, 'Escape');
    expect(onResume).toHaveBeenCalledTimes(1);
    pause.destroy();
    expect(document.activeElement).toBe(opener);

    const onClose = vi.fn();
    const settingsView = mountSettingsOverlay(container, {
      session: createSession(),
      onClose,
    });
    expect(settingsView.root.contains(document.activeElement)).toBe(true);
    pressKey(document.activeElement ?? document, 'Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
    settingsView.destroy();

    const ledger = mountLedgerOverlay(container, { onClose: vi.fn() });
    expect(ledger.root.contains(document.activeElement)).toBe(true);
    ledger.destroy();
    container.remove();
  });

  it('roving-tab keyboard navigation for ledger tabs supports arrows, Home, and End', () => {
    const { root, handle: active } = mount();
    root.querySelector<HTMLButtonElement>('.ls-help-btn')?.click();
    expect(active.getView()).toBe('ledger');
    const tabs = [
      ...root.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ];
    expect(tabs).toHaveLength(5);
    expect(tabs.map((tab) => tab.getAttribute('tabindex'))).toEqual([
      '0',
      '-1',
      '-1',
      '-1',
      '-1',
    ]);
    tabs[0]?.focus();
    pressKey(tabs[0]!, 'ArrowRight');
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1]?.getAttribute('aria-selected')).toBe('true');
    expect(tabs[0]?.getAttribute('tabindex')).toBe('-1');
    pressKey(tabs[1]!, 'End');
    expect(document.activeElement).toBe(tabs[4]);
    expect(tabs[4]?.getAttribute('aria-selected')).toBe('true');
    pressKey(tabs[4]!, 'ArrowRight');
    expect(document.activeElement).toBe(tabs[0]);
    pressKey(tabs[0]!, 'ArrowLeft');
    expect(document.activeElement).toBe(tabs[4]);
    pressKey(tabs[4]!, 'Home');
    expect(document.activeElement).toBe(tabs[0]);
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
  });

  it('traps focus in tutorial cards and result cards and closes them on Escape without dispatching', () => {
    const { root, handle: active } = mount();
    active.startLevel('L1');
    const dispatchSpy = vi.spyOn(active.store, 'dispatch');
    const before = active.store.getState();
    const enemyCard = root.querySelector<HTMLElement>('.enemy-card');
    expect(enemyCard?.getAttribute('role')).toBe('dialog');
    expect(enemyCard?.getAttribute('aria-modal')).toBe('true');
    expect(enemyCard?.contains(document.activeElement)).toBe(true);
    pressKey(document.activeElement ?? document, 'Escape');
    expect(root.querySelector('.enemy-card')).toBeNull();
    expect(active.store.getState()).toBe(before);
    expect(dispatchSpy).not.toHaveBeenCalled();

    // Win L1 through controller actions; result card gets dialog semantics and
    // Escape navigates without dispatching a game action.
    active.controller.selectSpell('Bolt');
    active.controller.tapTile({ x: 4, y: 1 });
    active.controller.endTurn();
    active.controller.selectSpell('Gale');
    active.controller.tapTile({ x: 3, y: 2 });
    active.controller.chooseDirection('N');
    expect(active.getView()).toBe('victory');
    const victory = root.querySelector<HTMLElement>('.victory-overlay');
    expect(victory?.getAttribute('role')).toBe('dialog');
    expect(victory?.getAttribute('aria-modal')).toBe('true');
    expect(victory?.contains(document.activeElement)).toBe(true);
    const callsBefore = dispatchSpy.mock.calls.length;
    pressKey(document.activeElement ?? document, 'Escape');
    expect(active.getView()).toBe('levelSelect');
    expect(dispatchSpy.mock.calls.length).toBe(callsBefore);
  });
});

describe('live regions, accessible names, and 200% reflow guards (T7)', () => {
  it('announces turn, preview, action, and result changes through polite/assertive live regions', () => {
    const { root, handle: active } = mount();
    active.startLevel('L1');
    const polite = root.querySelector<HTMLElement>(
      '.hud-live-region[aria-live="polite"]',
    );
    const assertive = root.querySelector<HTMLElement>(
      '.hud-alert-region[aria-live="assertive"]',
    );
    expect(polite).not.toBeNull();
    expect(assertive).not.toBeNull();
    expect(polite?.getAttribute('role')).toBe('status');
    expect(polite?.textContent).toMatch(/Turn 1/);
    expect(polite?.textContent).toMatch(/Preview Core minus/);

    // Action + preview update.
    expect(active.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    expect(polite?.textContent).toMatch(/Gust moved/);
    expect(polite?.textContent).toMatch(/Preview Core minus/);
    expect(polite?.textContent).toMatch(/Turn 1/);

    // Turn change.
    expect(active.controller.endTurn()?.ok).toBe(true);
    expect(polite?.textContent).toMatch(/Turn 2/);
    expect(polite?.textContent).toMatch(/Preview Core minus/);

    // Result announcement is assertive with star details.
    active.retry();
    active.controller.selectSpell('Bolt');
    active.controller.tapTile({ x: 4, y: 1 });
    active.controller.endTurn();
    active.controller.selectSpell('Gale');
    active.controller.tapTile({ x: 3, y: 2 });
    active.controller.chooseDirection('N');
    expect(active.getView()).toBe('victory');
    expect(
      root.querySelector<HTMLElement>('.hud-alert-region')?.textContent,
    ).toMatch(/Victory/);
    expect(
      root.querySelector<HTMLElement>('.hud-alert-region')?.textContent,
    ).toMatch(/3 of 3 stars/);

    // Defeat is also announced assertively.
    active.root.querySelector<HTMLButtonElement>('.replay-btn')?.click();
    expect(active.getView()).toBe('game');
    let guard = 0;
    while (active.getView() === 'game' && guard < 6) {
      active.controller.endTurn();
      guard += 1;
    }
    expect(active.getView()).toBe('defeat');
    expect(
      root.querySelector<HTMLElement>('.hud-alert-region')?.textContent,
    ).toMatch(/Defeat/);
  });

  it('exposes accessible names/states, board summaries, and >=44/48 px targets', () => {
    const { root, handle: active } = mount();
    const checkControls = (scope: ParentNode): void => {
      for (const control of scope.querySelectorAll<HTMLElement>(
        'button, input, [role="switch"], [role="tab"]',
      )) {
        expect(accessibleName(control).length, control.outerHTML).toBeGreaterThan(
          0,
        );
        if (!control.classList.contains('direction-btn')) {
          expect(
            Number.parseFloat(control.style.minWidth || '0'),
          ).toBeGreaterThanOrEqual(44);
          expect(
            Number.parseFloat(control.style.minHeight || '0'),
          ).toBeGreaterThanOrEqual(44);
        }
      }
    };
    checkControls(root);

    // Board accessible summary carries numeric Core/enemy/intent text.
    active.startLevel('L1');
    const canvas = root.querySelector<HTMLCanvasElement>('canvas.board-canvas');
    expect(canvas?.getAttribute('role')).toBe('img');
    const summary = canvas?.getAttribute('aria-label') ?? '';
    expect(summary).toContain('5 by 5 isometric tactical board');
    expect(summary).toContain('Turn 1 / Par 2');
    expect(summary).toContain('Core 3 of 3');
    expect(summary).toMatch(/M[123] Mite HP 1\/1/);
    expect(summary).toContain('Preview:');
    expect(root.querySelector('.board-summary')?.textContent).toBe(summary);
    checkControls(root);

    // Gale arrows are 48x48.
    const layout = active.getLayout();
    vi.spyOn(active.canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: layout.canvasWidth,
      height: layout.canvasHeight,
      right: layout.canvasWidth,
      bottom: layout.canvasHeight,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    active.controller.selectSpell('Gale');
    active.controller.tapTile({ x: 2, y: 2 });
    const arrows = [
      ...root.querySelectorAll<HTMLButtonElement>('.direction-btn'),
    ];
    expect(arrows.length).toBe(4);
    for (const arrow of arrows) {
      expect(accessibleName(arrow).length).toBeGreaterThan(0);
      expect(arrow.style.width).toBe('48px');
      expect(arrow.style.height).toBe('48px');
      expect(arrow.disabled || arrow.getAttribute('aria-disabled') === 'false' || arrow.getAttribute('aria-disabled') === 'true').toBe(true);
    }
    active.controller.cancel();

    // Settings switches expose role=switch and aria-checked.
    active.root.querySelector<HTMLButtonElement>('.hud-pause-btn')?.click();
    active.root.querySelector<HTMLButtonElement>('.pause-settings-btn')?.click();
    const switches = [
      ...root.querySelectorAll<HTMLButtonElement>('[role="switch"]'),
    ];
    expect(switches).toHaveLength(5);
    for (const toggle of switches) {
      expect(toggle.getAttribute('aria-checked')).toMatch(/^(true|false)$/);
      expect(toggle.getAttribute('aria-disabled')).toMatch(/^(true|false)$/);
    }
    checkControls(root);
  });

  it('keeps 200% text reflow CSS free of clipping nowrap/fixed-height containers', () => {
    const css = readFileSync(STYLES_PATH, 'utf8');
    expect(css).not.toMatch(/white-space:\s*nowrap/);
    expect(css).not.toMatch(
      /(?:^|[;{])\s*height:\s*\d+px;\s*overflow:\s*hidden/s,
    );
    expect(css).toMatch(/overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.overlay\s*\{[^}]*overflow-y:\s*auto/s);
    expect(css).toMatch(/\.overlay-card\s*\{[^}]*min-width:\s*0/s);
    expect(css).toMatch(/\.bottom-bar\s*\{[^}]*flex-wrap:\s*wrap/s);
    expect(css).toMatch(/max-width:\s*100%/);
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    expect(css).toMatch(/\.is-reduced-motion[\s\S]*transition:\s*opacity/);
    expect(css).toMatch(/\.is-reduced-motion[\s\S]*transform:\s*none/);
  });
});
