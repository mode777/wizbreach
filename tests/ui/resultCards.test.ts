// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseWalkthrough } from '../../src/content/walkthrough';
import { createSession } from '../../src/state/session';
import { mountApp, type GameHandle } from '../../src/ui/app';
import {
  getShareCapabilities,
  mountDefeatCard,
  mountVictoryCard,
  mountWardSecuredCard,
  shareText,
} from '../../src/ui/resultCards';
import { installFakeCanvas } from '../helpers/canvas';

function setShare(value: unknown): void {
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value,
  });
}

function setClipboard(value: unknown): void {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value,
  });
}

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  window.localStorage.clear();
  setShare(undefined);
  setClipboard(undefined);
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'clipboard');
  document.body.replaceChildren();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function buttonsAtLeast44(container: HTMLElement): void {
  const buttons = [...container.querySelectorAll<HTMLButtonElement>('button')];
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) {
    expect(
      Number.parseFloat(button.style.minWidth || '0'),
    ).toBeGreaterThanOrEqual(44);
    expect(
      Number.parseFloat(button.style.minHeight || '0'),
    ).toBeGreaterThanOrEqual(44);
  }
}

describe('result cards and sharing (T9)', () => {
  it('renders the L1–L4 Victory card with stars, stats, exact share string, and actions', () => {
    const container = document.createElement('div');
    document.body.append(container);
    const handlers = {
      onReplay: vi.fn(),
      onNext: vi.fn(),
      onLevelSelect: vi.fn(),
    };
    const view = mountVictoryCard(
      container,
      {
        levelId: 'L3',
        levelName: 'Hold the Gate',
        stars: 3,
        turns: 3,
        par: 3,
        coreHp: 4,
        coreMax: 4,
        rewinds: 0,
      },
      handlers,
    );
    const card = container.querySelector('.victory-card');
    expect(card?.textContent).toContain('Victory');
    expect(card?.textContent).toContain('L3 · Hold the Gate');
    expect(card?.querySelector('.result-stars')?.textContent).toBe('★★★');
    expect(card?.querySelector('.result-stars-text')?.textContent).toBe(
      '3 of 3',
    );
    expect(card?.querySelector('.result-turns')?.textContent).toBe(
      'Turns: 3 / Par 3',
    );
    expect(card?.querySelector('.result-core')?.textContent).toBe('Core 4/4');
    const shareString = card?.querySelector('.share-string')?.textContent;
    expect(shareString).toBe(
      'WIZBREACH L3 ★★★ 3 turns · Core 4/4 · 0 rewinds',
    );
    const share = container.querySelector<HTMLButtonElement>('.share-btn');
    expect(share?.disabled).toBe(true);
    expect(share?.getAttribute('aria-disabled')).toBe('true');
    share?.click(); // disabled: inert, no console error
    expect(consoleErrorSpy).not.toHaveBeenCalled();

    container.querySelector<HTMLButtonElement>('.replay-btn')?.click();
    container.querySelector<HTMLButtonElement>('.next-btn')?.click();
    container.querySelector<HTMLButtonElement>('.level-select-btn')?.click();
    expect(handlers.onReplay).toHaveBeenCalledTimes(1);
    expect(handlers.onNext).toHaveBeenCalledTimes(1);
    expect(handlers.onLevelSelect).toHaveBeenCalledTimes(1);
    buttonsAtLeast44(container);
    view.destroy();
  });

  it('shares through Web Share API when available', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setShare(share);
    expect(getShareCapabilities()).toEqual({
      webShare: true,
      clipboard: false,
      available: true,
    });
    const container = document.createElement('div');
    document.body.append(container);
    const view = mountVictoryCard(
      container,
      {
        levelId: 'L5',
        levelName: 'Twin Lanes',
        stars: 3,
        turns: 3,
        par: 3,
        coreHp: 5,
        coreMax: 5,
      },
      {
        onReplay: vi.fn(),
        onContinue: vi.fn(),
        onLevelSelect: vi.fn(),
        isFinalLevel: true,
      },
    );
    const shareButton = container.querySelector<HTMLButtonElement>('.share-btn');
    expect(shareButton?.disabled).toBe(false);
    shareButton?.click();
    await Promise.resolve();
    expect(share).toHaveBeenCalledWith({
      title: 'WIZBREACH',
      text: 'WIZBREACH L5 ★★★ 3 turns · Core 5/5 · 0 rewinds',
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    view.destroy();
  });

  it('falls back to clipboard when Web Share is unavailable', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    expect(getShareCapabilities()).toEqual({
      webShare: false,
      clipboard: true,
      available: true,
    });
    const container = document.createElement('div');
    document.body.append(container);
    const view = mountVictoryCard(
      container,
      {
        levelId: 'L2',
        levelName: 'Trading Places',
        stars: 2,
        turns: 4,
        par: 2,
        coreHp: 2,
        coreMax: 3,
      },
      {
        onReplay: vi.fn(),
        onNext: vi.fn(),
        onLevelSelect: vi.fn(),
      },
    );
    const shareButton = container.querySelector<HTMLButtonElement>('.share-btn');
    expect(shareButton?.disabled).toBe(false);
    shareButton?.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith(
      'WIZBREACH L2 ★★ 4 turns · Core 2/3 · 0 rewinds',
    );
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    view.destroy();
  });

  it('disables Share when neither API exists and swallows share failures', async () => {
    setShare(undefined);
    setClipboard(undefined);
    expect(getShareCapabilities()).toEqual({
      webShare: false,
      clipboard: false,
      available: false,
    });
    const rejected = vi.fn().mockRejectedValue(new Error('denied'));
    setShare(rejected);
    const outcome = await shareText('x');
    expect(outcome).toBe('cancelled');
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    const container = document.createElement('div');
    document.body.append(container);
    const view = mountVictoryCard(
      container,
      {
        levelId: 'L1',
        levelName: 'First Spark',
        stars: 3,
        turns: 2,
        par: 2,
        coreHp: 3,
        coreMax: 3,
      },
      {
        onReplay: vi.fn(),
        onNext: vi.fn(),
        onLevelSelect: vi.fn(),
      },
    );
    const shareButton = container.querySelector<HTMLButtonElement>('.share-btn');
    expect(shareButton?.disabled).toBe(false);
    shareButton?.click();
    await Promise.resolve();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    view.destroy();
  });

  it('shows Continue instead of Next on L5 Victory', () => {
    const container = document.createElement('div');
    document.body.append(container);
    const onContinue = vi.fn();
    const onNext = vi.fn();
    const view = mountVictoryCard(
      container,
      {
        levelId: 'L5',
        levelName: 'Twin Lanes',
        stars: 3,
        turns: 3,
        par: 3,
        coreHp: 5,
        coreMax: 5,
      },
      {
        onReplay: vi.fn(),
        onContinue,
        onNext,
        onLevelSelect: vi.fn(),
        isFinalLevel: true,
      },
    );
    expect(container.querySelector('.next-btn')).toBeNull();
    const continueButton = container.querySelector<HTMLButtonElement>(
      '.continue-btn',
    );
    expect(continueButton?.textContent).toBe('Continue');
    continueButton?.click();
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onNext).not.toHaveBeenCalled();
    expect(container.querySelector('.share-string')?.textContent).toBe(
      'WIZBREACH L5 ★★★ 3 turns · Core 5/5 · 0 rewinds',
    );
    view.destroy();
  });

  it('renders the Defeat card with Core 0/max, turn/Par, enabled Rewind (N), Retry, and Level Select', () => {
    const container = document.createElement('div');
    document.body.append(container);
    const onRetry = vi.fn();
    const onLevelSelect = vi.fn();
    const onRewind = vi.fn();
    const view = mountDefeatCard(
      container,
      {
        levelId: 'L1',
        levelName: 'First Spark',
        stars: 0,
        turns: 2,
        par: 2,
        coreHp: 0,
        coreMax: 3,
        rewindCharges: 2,
      },
      { onRetry, onLevelSelect, onRewind },
    );
    const card = container.querySelector('.defeat-card');
    expect(card?.textContent).toContain('Defeat');
    expect(card?.querySelector('.defeat-core')?.textContent).toBe('Core 0/3');
    expect(card?.querySelector('.defeat-turn')?.textContent).toBe(
      'Turn 2 / Par 2',
    );
    const rewind = container.querySelector<HTMLButtonElement>('.rewind-btn');
    expect(rewind?.textContent).toBe('Rewind (2)');
    expect(rewind?.disabled).toBe(false);
    expect(rewind?.getAttribute('aria-disabled')).toBe('false');
    expect(rewind?.getAttribute('aria-label')).toContain('Rewind (2)');
    rewind?.click();
    expect(onRewind).toHaveBeenCalledTimes(1);
    container.querySelector<HTMLButtonElement>('.retry-btn')?.click();
    container.querySelector<HTMLButtonElement>('.level-select-btn')?.click();
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onLevelSelect).toHaveBeenCalledTimes(1);
    buttonsAtLeast44(container);
    view.destroy();
  });

  it('omits Defeat Rewind when no charges remain and shares the attempt rewind count', () => {
    const container = document.createElement('div');
    document.body.append(container);
    const view = mountDefeatCard(
      container,
      {
        levelId: 'L1',
        levelName: 'First Spark',
        stars: 0,
        turns: 2,
        par: 2,
        coreHp: 0,
        coreMax: 3,
        rewindCharges: 0,
      },
      { onRetry: vi.fn(), onLevelSelect: vi.fn(), onRewind: vi.fn() },
    );
    expect(container.querySelector('.rewind-btn')).toBeNull();
    expect(container.querySelector('.retry-btn')).not.toBeNull();
    expect(container.querySelector('.level-select-btn')).not.toBeNull();
    view.destroy();

    const victoryView = mountVictoryCard(
      container,
      {
        levelId: 'L2',
        levelName: 'Trading Places',
        stars: 2,
        turns: 4,
        par: 2,
        coreHp: 2,
        coreMax: 3,
        rewinds: 1,
      },
      {
        onReplay: vi.fn(),
        onNext: vi.fn(),
        onLevelSelect: vi.fn(),
      },
    );
    expect(container.querySelector('.share-string')?.textContent).toBe(
      'WIZBREACH L2 ★★ 4 turns · Core 2/3 · 1 rewinds',
    );
    victoryView.destroy();
  });

  it('renders Ward Secured total stars, elapsed time, and Gilded Ward locked/unlocked states', () => {
    const container = document.createElement('div');
    document.body.append(container);
    const onLevelSelect = vi.fn();
    const locked = mountWardSecuredCard(
      container,
      {
        totalStars: 13,
        elapsedLabel: '00:01:02',
        gildedWardUnlocked: false,
      },
      { onLevelSelect },
    );
    const card = container.querySelector('.ward-secured-card');
    expect(card?.textContent).toContain('Ward Secured');
    expect(card?.querySelector('.ward-total')?.textContent).toBe(
      'Total stars: 13 / 15',
    );
    expect(card?.querySelector('.ward-time')?.textContent).toBe(
      'Time: 00:01:02',
    );
    const lockedReward = card?.querySelector<HTMLElement>('.ward-reward');
    expect(lockedReward?.dataset.locked).toBe('true');
    expect(lockedReward?.textContent).toContain('requires 15 / 15 stars');
    container.querySelector<HTMLButtonElement>('.level-select-btn')?.click();
    expect(onLevelSelect).toHaveBeenCalledTimes(1);
    buttonsAtLeast44(container);
    locked.destroy();

    const unlocked = mountWardSecuredCard(
      container,
      {
        totalStars: 15,
        elapsedLabel: '01:02:03',
        gildedWardUnlocked: true,
      },
      { onLevelSelect: vi.fn() },
    );
    const unlockedReward = container.querySelector<HTMLElement>('.ward-reward');
    expect(unlockedReward?.dataset.locked).toBe('false');
    expect(unlockedReward?.textContent).toContain('Gilded Ward — unlocked');
    expect(unlockedReward?.textContent).toContain('cosmetic');
    expect(container.querySelector('.ward-total-stars')?.textContent).toBe(
      '15 / 15',
    );
    unlocked.destroy();
  });

  it('routes L5 Continue to Ward Secured and Level Select in the app', () => {
    const fake = installFakeCanvas();
    let now = 0;
    const session = createSession({ clock: () => now });
    for (const levelId of ['L1', 'L2', 'L3', 'L4']) {
      session.recordWin(levelId, {
        stars: 3,
        turns: 2,
        coreHp: 3,
        coreMax: 3,
        rewinds: 0,
      });
    }
    now = 61_000;
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    const handle: GameHandle = mountApp(root, { session });
    root
      .querySelector<HTMLButtonElement>('.ls-node[data-level="L5"]')
      ?.click();
    expect(handle.getView()).toBe('game');
    const parsed = parseWalkthrough(
      handle.store.level.walkthrough,
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    for (const action of parsed.value.actions) {
      const state = handle.store.getState();
      if (action.type === 'endTurn') {
        expect(handle.controller.endTurn()?.ok).toBe(true);
      } else if (action.type === 'move') {
        handle.controller.selectWizard(action.wizard);
        expect(handle.controller.tapTile(action.to)).toBe(true);
      } else if (action.type === 'bolt') {
        handle.controller.selectWizard(action.wizard);
        expect(handle.controller.selectSpell('Bolt')).toBe(true);
        const enemy = state.enemies.find((item) => item.id === action.target);
        expect(enemy).toBeDefined();
        expect(
          handle.controller.tapTile({ x: enemy?.x ?? 0, y: enemy?.y ?? 0 }),
        ).toBe(true);
      } else if (action.type === 'gale') {
        handle.controller.selectWizard(action.wizard);
        expect(handle.controller.selectSpell('Gale')).toBe(true);
        const enemy = state.enemies.find((item) => item.id === action.target);
        expect(enemy).toBeDefined();
        expect(
          handle.controller.tapTile({ x: enemy?.x ?? 0, y: enemy?.y ?? 0 }),
        ).toBe(true);
        expect(handle.controller.chooseDirection(action.direction)).toBe(true);
      } else if (action.type === 'swap') {
        handle.controller.selectWizard(action.wizard);
        expect(handle.controller.selectSpell('Swap')).toBe(true);
        const enemy = state.enemies.find((item) => item.id === action.target);
        const wizard = state.wizards[action.target];
        const coord = enemy
          ? { x: enemy.x, y: enemy.y }
          : { x: wizard?.x ?? 0, y: wizard?.y ?? 0 };
        expect(handle.controller.tapTile(coord)).toBe(true);
      } else if (action.type === 'ward') {
        handle.controller.selectWizard(action.wizard);
        expect(handle.controller.selectSpell('Ward')).toBe(true);
        expect(handle.controller.tapTile(action.tile)).toBe(true);
      }
    }
    expect(handle.store.getState().won).toBe(true);
    expect(handle.getView()).toBe('victory');
    expect(session.totalStars).toBe(15);
    expect(session.gildedWardUnlocked).toBe(true);
    const continueButton = root.querySelector<HTMLButtonElement>('.continue-btn');
    expect(continueButton).not.toBeNull();
    continueButton?.click();
    expect(handle.getView()).toBe('wardSecured');
    const wardCard = root.querySelector('.ward-secured-card');
    expect(wardCard?.querySelector('.ward-total-stars')?.textContent).toBe(
      '15 / 15',
    );
    expect(wardCard?.querySelector('.ward-time')?.textContent).toBe(
      'Time: 00:01:01',
    );
    expect(wardCard?.querySelector('.ward-reward')?.textContent).toContain(
      'Gilded Ward — unlocked',
    );
    wardCard?.querySelector<HTMLButtonElement>('.level-select-btn')?.click();
    expect(handle.getView()).toBe('levelSelect');
    expect(root.querySelector('.ls-stars-total')?.textContent).toBe('15 / 15');
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    handle.destroy();
    fake.restore();
  });
});
