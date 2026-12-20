// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { levelToGameState, requireLevel } from '../../src/content/levels';
import { preview } from '../../src/rules/preview';
import { GILDED_CORE_COLORS } from '../../src/render/theme';
import {
  SAVE_KEY,
  createDefaultSave,
  loadSave,
  saveSave,
  type SaveData,
} from '../../src/state/persist';
import { mountApp, type GameHandle } from '../../src/ui/app';

interface RecordedFill {
  readonly op: string;
  readonly fillStyle?: string;
}

function installRecordingCanvas(): {
  ops: RecordedFill[];
  restore: () => void;
} {
  const ops: RecordedFill[] = [];
  let fillStyle = '';
  const ctx = {
    get fillStyle(): string {
      return fillStyle;
    },
    set fillStyle(value: string) {
      fillStyle = value;
    },
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(() => ops.push({ op: 'fill', fillStyle })),
    stroke: vi.fn(() => ops.push({ op: 'stroke' })),
    fillRect: vi.fn(() => ops.push({ op: 'fillRect', fillStyle })),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    setLineDash: vi.fn(),
  };
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = vi.fn(
    () => ctx,
  ) as unknown as HTMLCanvasElement['getContext'];
  return {
    ops,
    restore: () => {
      HTMLCanvasElement.prototype.getContext = original;
    },
  };
}

let handle: GameHandle | null = null;
let restoreCanvas: (() => void) | null = null;
let ops: RecordedFill[] = [];
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
let fetchSpy: ReturnType<typeof vi.fn>;

function mount(): GameHandle {
  const root = document.createElement('div');
  root.id = 'app';
  document.body.append(root);
  handle = mountApp(root);
  return handle;
}

function currentSave(): SaveData {
  return loadSave(window.localStorage);
}

function startLevel(active: GameHandle, levelId = 'L1'): void {
  const node = active.root.querySelector<HTMLButtonElement>(
    `.ls-node[data-level="${levelId}"]`,
  );
  expect(node, `level node ${levelId}`).not.toBeNull();
  node?.click();
  expect(active.getView()).toBe('game');
}

function pauseToLevelSelect(active: GameHandle): void {
  active.root
    .querySelector<HTMLButtonElement>('.hud-pause-btn')
    ?.click();
  expect(active.getView()).toBe('pause');
  active.root
    .querySelector<HTMLButtonElement>('.pause-levels-btn')
    ?.click();
  expect(active.getView()).toBe('levelSelect');
}

function winL1(active: GameHandle): void {
  expect(active.controller.selectSpell('Bolt')).toBe(true);
  expect(active.controller.tapTile({ x: 4, y: 1 })).toBe(true);
  expect(active.controller.endTurn()?.ok).toBe(true);
  expect(active.controller.selectSpell('Gale')).toBe(true);
  expect(active.controller.tapTile({ x: 3, y: 2 })).toBe(true);
  expect(active.controller.chooseDirection('N')).toBe(true);
}

function loseCurrentLevel(active: GameHandle): void {
  let guard = 0;
  while (active.getView() === 'game' && guard < 10) {
    active.controller.endTurn();
    guard += 1;
  }
  expect(active.getView()).toBe('defeat');
}

beforeEach(() => {
  window.localStorage.clear();
  const recording = installRecordingCanvas();
  ops = recording.ops;
  restoreCanvas = recording.restore;
  fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  handle?.destroy();
  handle = null;
  restoreCanvas?.();
  restoreCanvas = null;
  window.localStorage.clear();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('app persistence and active-attempt lifecycle (T3–T4)', () => {
  it('reloads saved stars, unlocks, and settings and preserves best records through Retry', () => {
    const first = mount();
    first.session.recordWin('L1', {
      stars: 2,
      turns: 3,
      coreHp: 2,
      coreMax: 3,
      rewinds: 1,
    });
    first.session.setSetting('labels', true);
    first.session.updateSettings({ reducedMotion: true, music: false });
    first.destroy();
    handle = null;
    document.body.replaceChildren();

    const second = mount();
    expect(second.session.totalStars).toBe(2);
    expect(second.session.isUnlocked('L2')).toBe(true);
    expect(second.session.getBest('L1')).toEqual({
      stars: 2,
      bestTurns: 3,
      bestCore: 2,
    });
    expect(second.session.getSettings()).toEqual({
      music: false,
      sfx: true,
      haptics: true,
      reducedMotion: true,
      labels: true,
    });
    expect(second.root.querySelector('.ls-stars-total')?.textContent).toBe(
      '2 / 15',
    );
    expect(
      second.root.querySelector(
        '.ls-node[data-level="L1"] .ls-star-count',
      )?.textContent,
    ).toBe('2 of 3 stars');
    expect(second.root.classList.contains('is-reduced-motion')).toBe(true);

    startLevel(second, 'L1');
    expect(second.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    second.root.querySelector<HTMLButtonElement>('.hud-pause-btn')?.click();
    second.root.querySelector<HTMLButtonElement>('.pause-retry-btn')?.click();
    expect(second.getView()).toBe('game');
    expect(second.session.getBest('L1').stars).toBe(2);
    expect(second.session.totalStars).toBe(2);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('persists active-attempt changes, preserves on Pause → Level Select, and resumes exact stacks/charges', () => {
    const active = mount();
    startLevel(active);
    const initial = active.store.getState();

    expect(active.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    const afterMove = active.store.getState();
    let saved = currentSave().activeAttempt;
    expect(saved).not.toBeNull();
    expect(saved).toMatchObject({
      levelId: 'L1',
      rewindCharges: 2,
      rewindsUsed: 0,
    });
    expect(saved?.state).toEqual(afterMove);
    expect(saved?.undoStack).toHaveLength(1);
    expect(saved?.rewindStack).toHaveLength(0);

    expect(active.controller.selectSpell('Bolt')).toBe(true);
    expect(active.controller.tapTile({ x: 4, y: 1 })).toBe(true);
    saved = currentSave().activeAttempt;
    expect(saved?.undoStack).toHaveLength(2);
    expect(saved?.state.enemies.map((enemy) => enemy.id)).toEqual([
      'M2',
      'M3',
    ]);

    expect(active.controller.undo()).toBe(true);
    saved = currentSave().activeAttempt;
    expect(saved?.undoStack).toHaveLength(1);
    expect(saved?.state).toEqual(afterMove);

    expect(active.controller.endTurn()?.ok).toBe(true);
    saved = currentSave().activeAttempt;
    expect(saved?.state.turn).toBe(2);
    expect(saved?.rewindStack).toHaveLength(1);
    expect(saved?.undoStack).toHaveLength(0);
    expect(saved?.rewindCharges).toBe(2);

    // Rewind, take a fresh action, then verify settings changes persist too.
    expect(active.controller.rewind()).toBe(true);
    expect(active.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    active.session.setSetting('labels', true);
    const savedSave = currentSave();
    expect(savedSave.settings.labels).toBe(true);
    const beforePause = savedSave.activeAttempt;
    expect(beforePause).not.toBeNull();
    expect(beforePause?.state).toEqual(active.store.getState());
    expect(beforePause?.undoStack).toHaveLength(1);
    expect(beforePause?.rewindCharges).toBe(1);
    expect(beforePause?.rewindsUsed).toBe(1);
    // Saved payload stays under the 50 KB budget.
    expect(
      new TextEncoder().encode(window.localStorage.getItem(SAVE_KEY) ?? '')
        .length,
    ).toBeLessThan(50 * 1024);

    pauseToLevelSelect(active);
    expect(currentSave().activeAttempt).toEqual(beforePause);
    const continueButton = active.root.querySelector<HTMLButtonElement>(
      '.ls-continue-btn',
    );
    expect(continueButton?.hidden).toBe(false);
    expect(continueButton?.dataset.level).toBe('L1');
    expect(continueButton?.dataset.turn).toBe('1');
    continueButton?.click();

    expect(active.getView()).toBe('game');
    expect(active.store.getState()).toEqual(beforePause?.state);
    expect(active.store.getUndoDepth()).toBe(1);
    expect(active.store.getRewindCharges()).toBe(1);
    expect(active.store.getRewindsUsed()).toBe(1);
    expect(active.controller.getViewModel().rewind).toMatchObject({
      charges: 1,
      rewindsUsed: 1,
      label: 'Rewind 1',
    });

    // Undo stack is live after resume, then End Turn creates a rewind stack.
    expect(active.controller.undo()).toBe(true);
    expect(active.store.getState()).toEqual(initial);
    expect(active.controller.endTurn()?.ok).toBe(true);
    const turn2Attempt = currentSave().activeAttempt;
    expect(turn2Attempt?.rewindStack).toHaveLength(1);
    expect(turn2Attempt?.rewindCharges).toBe(1);
    expect(turn2Attempt?.rewindsUsed).toBe(1);

    pauseToLevelSelect(active);
    active.root.querySelector<HTMLButtonElement>('.ls-continue-btn')?.click();
    expect(active.store.getState()).toEqual(turn2Attempt?.state);
    expect(active.store.canRewind()).toBe(true);
    expect(active.controller.rewind()).toBe(true);
    expect(active.store.getState().turn).toBe(1);
    expect(active.store.getRewindCharges()).toBe(0);
    expect(active.store.getRewindsUsed()).toBe(2);

    // Starting another level replaces the legacy attempt.
    active.session.recordWin('L1', {
      stars: 1,
      turns: 2,
      coreHp: 2,
      coreMax: 3,
    });
    pauseToLevelSelect(active);
    startLevel(active, 'L2');
    const replaced = currentSave().activeAttempt;
    expect(replaced?.levelId).toBe('L2');
    expect(replaced?.state.turn).toBe(1);
    expect(replaced?.undoStack).toHaveLength(0);
    expect(replaced?.rewindStack).toHaveLength(0);
    expect(replaced?.rewindCharges).toBe(2);
    expect(replaced?.rewindsUsed).toBe(0);
    expect(replaced?.state).toEqual(active.store.getState());
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('resets on pause-retry, clears on defeat-retry/victory, and rewinds from Defeat back to play', () => {
    const active = mount();
    startLevel(active);

    // Pause-retry writes a fresh initial attempt.
    expect(active.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    expect(active.controller.selectSpell('Bolt')).toBe(true);
    expect(active.controller.tapTile({ x: 4, y: 1 })).toBe(true);
    active.root.querySelector<HTMLButtonElement>('.hud-pause-btn')?.click();
    active.root.querySelector<HTMLButtonElement>('.pause-retry-btn')?.click();
    expect(active.getView()).toBe('game');
    const fresh = currentSave().activeAttempt;
    expect(fresh?.levelId).toBe('L1');
    expect(fresh?.state).toEqual(levelToGameState(requireLevel('L1')));
    expect(fresh?.undoStack).toHaveLength(0);
    expect(fresh?.rewindStack).toHaveLength(0);
    expect(fresh?.rewindCharges).toBe(2);
    expect(fresh?.rewindsUsed).toBe(0);

    // Defeat screen offers Rewind (2); rewind returns to gameplay.
    loseCurrentLevel(active);
    expect(currentSave().activeAttempt?.state.lost).toBe(true);
    const defeatRewind = active.root.querySelector<HTMLButtonElement>(
      '.defeat-overlay .rewind-btn',
    );
    expect(defeatRewind?.textContent).toBe('Rewind (2)');
    expect(defeatRewind?.disabled).toBe(false);
    defeatRewind?.click();
    expect(active.getView()).toBe('game');
    expect(active.root.querySelector('.defeat-overlay')).toBeNull();
    expect(active.store.getState().lost).toBe(false);
    expect(active.store.getRewindCharges()).toBe(1);
    expect(active.store.getRewindsUsed()).toBe(1);
    expect(currentSave().activeAttempt?.rewindCharges).toBe(1);

    // Defeat-retry clears the persisted active attempt.
    loseCurrentLevel(active);
    active.root.querySelector<HTMLButtonElement>('.defeat-overlay .retry-btn')?.click();
    expect(active.getView()).toBe('game');
    expect(active.store.getState()).toEqual(levelToGameState(requireLevel('L1')));
    expect(currentSave().activeAttempt).toBeNull();

    // The next state-changing action persists a fresh attempt again.
    expect(active.controller.tapTile({ x: 2, y: 1 })).toBe(true);
    expect(currentSave().activeAttempt?.state.wizards.Gust?.moved).toBe(true);

    // Victory clears the active attempt and records best stars/unlocks.
    active.root.querySelector<HTMLButtonElement>('.hud-pause-btn')?.click();
    active.root.querySelector<HTMLButtonElement>('.pause-retry-btn')?.click();
    winL1(active);
    expect(active.getView()).toBe('victory');
    const save = currentSave();
    expect(save.activeAttempt).toBeNull();
    expect(save.best.L1?.stars).toBe(3);
    expect(save.unlocked).toBeGreaterThanOrEqual(2);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('hides a corrupt active attempt while keeping valid saved progression', () => {
    const base = createDefaultSave();
    window.localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        ...base,
        unlocked: 2,
        best: {
          L1: { stars: 1, bestTurns: 2, bestCore: 2 },
        },
        activeAttempt: {
          levelId: 'L1',
          state: { corrupted: true },
          undoStack: [],
          rewindStack: [],
          startOfTurn: { corrupted: true },
          rewindCharges: 2,
          rewindsUsed: 0,
        },
      }),
    );
    const active = mount();
    expect(active.session.totalStars).toBe(1);
    expect(active.session.isUnlocked('L2')).toBe(true);
    const continueButton = active.root.querySelector<HTMLButtonElement>(
      '.ls-continue-btn',
    );
    expect(continueButton?.hidden).toBe(true);
    expect(continueButton?.disabled).toBe(true);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});

describe('Gilded Ward cosmetic palette (T5)', () => {
  const STYLES_PATH = resolve(process.cwd(), 'src/styles.css');

  function seedSave(totalStars: number): void {
    const best: Record<string, { stars: number; bestTurns: number; bestCore: number }> = {};
    for (const id of ['L1', 'L2', 'L3', 'L4']) {
      best[id] = { stars: 3, bestTurns: 2, bestCore: 3 };
    }
    best.L5 = {
      stars: totalStars - 12,
      bestTurns: 3,
      bestCore: 5,
    };
    saveSave(
      {
        ...createDefaultSave(),
        unlocked: 5,
        best,
      },
      window.localStorage,
    );
  }

  it('stays locked below 15/15 without Gilded UI/Core palette', () => {
    seedSave(14);
    const active = mount();
    expect(active.root.classList.contains('is-gilded')).toBe(false);
    expect(
      active.root.querySelector<HTMLElement>('.ls-reward')?.dataset.locked,
    ).toBe('true');
    startLevel(active);
    expect(active.root.classList.contains('is-gilded')).toBe(false);
    expect(
      ops.some((op) => op.fillStyle === GILDED_CORE_COLORS.coreGold),
    ).toBe(false);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('applies at 15/15 to Level Select/HUD/board Core, persists across reloads, and leaves rules state unchanged', () => {
    seedSave(15);
    const active = mount();
    expect(active.root.classList.contains('is-gilded')).toBe(true);
    expect(
      active.root.querySelector<HTMLElement>('.ls-reward')?.dataset.locked,
    ).toBe('false');
    expect(active.session.isGildedWardUnlocked()).toBe(true);

    startLevel(active);
    expect(active.root.classList.contains('is-gilded')).toBe(true);
    const stateBefore = active.store.getState();
    const previewBefore = active.store.getPreview();
    expect(stateBefore).toEqual(levelToGameState(requireLevel('L1')));
    expect(previewBefore).toEqual(preview(levelToGameState(requireLevel('L1'))));
    ops.length = 0;
    active.render();
    expect(active.store.getState()).toBe(stateBefore);
    expect(active.store.getPreview()).toBe(previewBefore);
    expect(
      ops.some((op) => op.fillStyle === GILDED_CORE_COLORS.coreGold),
    ).toBe(true);

    // No separate Gilded setting is introduced.
    active.root.querySelector<HTMLButtonElement>('.hud-pause-btn')?.click();
    active.root.querySelector<HTMLButtonElement>('.pause-settings-btn')?.click();
    expect(
      active.root.querySelectorAll('[role="switch"]'),
    ).toHaveLength(5);
    active.root.querySelector<HTMLButtonElement>('.settings-close-btn')?.click();
    active.root.querySelector<HTMLButtonElement>('.pause-resume-btn')?.click();

    // CSS palette overrides are present.
    const css = readFileSync(STYLES_PATH, 'utf8');
    expect(css).toMatch(/\.app-column\.is-gilded\s*\{[^}]*--gold:/s);

    // Reload persists stars -> Gilded class remains.
    active.destroy();
    handle = null;
    document.body.replaceChildren();
    const reloaded = mount();
    expect(reloaded.root.classList.contains('is-gilded')).toBe(true);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('Stage 7 preference and setting persistence (T5)', () => {
  it('persists auto-enabled Reduced Motion, independent Music/SFX, and Labels across reload', () => {
    function createMedia(initial: boolean) {
      let matches = initial;
      const listeners = new Set<(event: { matches: boolean }) => void>();
      const list = {
        get matches() {
          return matches;
        },
        addEventListener: (
          _type: string,
          listener: (event: { matches: boolean }) => void,
        ) => {
          listeners.add(listener);
        },
        removeEventListener: (
          _type: string,
          listener: (event: { matches: boolean }) => void,
        ) => {
          listeners.delete(listener);
        },
      };
      return {
        fn: () => list,
        set(value: boolean) {
          matches = value;
          for (const listener of [...listeners]) {
            listener({ matches });
          }
        },
      };
    }

    const media = createMedia(false);
    window.localStorage.clear();
    window.localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        ...createDefaultSave(),
        settings: {
          music: false,
          sfx: true,
          haptics: true,
          reducedMotion: false,
          labels: true,
        },
      }),
    );
    const first = mount();
    startLevel(first, 'L1');
    expect(first.controller.getViewModel().labels).toBe(true);
    expect(
      first.controller
        .getViewModel()
        .entities.filter((entity) => entity.kind === 'enemy')
        .every((entity) => entity.showLabel),
    ).toBe(true);
    expect(first.session.getSetting('music')).toBe(false);
    expect(first.session.getSetting('sfx')).toBe(true);
    expect(first.session.getSetting('reducedMotion')).toBe(false);

    // Media-query change auto-enables Reduced Motion and persists it.
    const remountRoot = document.createElement('div');
    remountRoot.id = 'app';
    document.body.append(remountRoot);
    const remountCanvas = installRecordingCanvas();
    const second = mountApp(remountRoot, { matchMedia: media.fn });
    handle = second;
    second.session.setSetting('sfx', false);
    media.set(true);
    expect(second.session.getSetting('reducedMotion')).toBe(true);
    expect(second.session.getSetting('haptics')).toBe(true);
    const saved = loadSave();
    expect(saved.settings).toEqual({
      music: false,
      sfx: false,
      haptics: true,
      reducedMotion: true,
      labels: true,
    });
    expect(second.root.classList.contains('is-reduced-motion')).toBe(true);
    expect(second.root.classList.contains('is-gilded')).toBe(false);
    second.destroy();
    handle = null;
    remountCanvas.restore();
    remountRoot.remove();

    // Reload seeds all five stored settings (music/sfx stay independent).
    const third = mount();
    expect(third.session.getSettings()).toEqual({
      music: false,
      sfx: false,
      haptics: true,
      reducedMotion: true,
      labels: true,
    });
    expect(third.root.classList.contains('is-reduced-motion')).toBe(true);
    third.session.setSetting('music', true);
    expect(third.session.getSetting('music')).toBe(true);
    expect(third.session.getSetting('sfx')).toBe(false);
    expect(loadSave().settings.music).toBe(true);
    expect(loadSave().settings.sfx).toBe(false);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    void ops;
  });
});
