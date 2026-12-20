import { LEVELS, requireLevel } from '../content/levels';
import type { LevelData } from '../content/types';
import { renderBoard } from '../render/board';
import {
  baselineIsoLayout,
  createIsoLayout,
  pickTileFromClient,
  type IsoLayout,
} from '../render/iso';
import {
  createGameStore,
  type AttemptSnapshot,
  type GameStore,
} from '../state/store';
import {
  createSession,
  type Session,
} from '../state/session';
import {
  loadSave,
  saveSave,
  SAVE_VERSION,
  type ActiveAttempt,
} from '../state/persist';
import type { Coord, Direction, Spell } from '../rules/types';
import {
  createController,
  type GameController,
} from './controller';
import { mountHud, type HudView } from './hud';
import { mountLevelSelect, type LevelSelectView } from './levelSelect';
import { mountLedgerOverlay, type LedgerView } from './ledger';
import {
  mountPauseOverlay,
  mountSettingsOverlay,
  type OverlayView,
  type SettingsView,
} from './overlays';
import {
  mountDefeatCard,
  mountVictoryCard,
  mountWardSecuredCard,
} from './resultCards';
import { mountTutorial, type TutorialView } from './tutorial';

/**
 * Browser app view-state machine and composition root.
 *
 * Loads the `wizbreach.v1` save before creating the session and Level Select,
 * seeds progression/settings and any valid active attempt, creates a game store
 * and controller per level start/retry/replay/next/continue, persists attempt
 * history changes and settings, and routes Pause/Settings/Ledger/Victory/
 * Defeat/Ward Secured overlays without mutating the active board. No network.
 */

export type AppScreen =
  | 'levelSelect'
  | 'game'
  | 'victory'
  | 'defeat'
  | 'wardSecured';

export type AppOverlay = 'pause' | 'settings' | 'ledger' | null;

export type OverlayOpener = 'levelSelect' | 'game' | 'pause';

export type AppViewName =
  | 'levelSelect'
  | 'game'
  | 'pause'
  | 'settings'
  | 'ledger'
  | 'victory'
  | 'defeat'
  | 'wardSecured';

export interface AppStateSnapshot {
  readonly view: AppViewName;
  readonly screen: AppScreen;
  readonly overlay: AppOverlay;
  readonly overlayOpener: OverlayOpener | null;
  readonly levelId: string | null;
}

interface ActiveGame {
  readonly level: LevelData;
  readonly store: GameStore;
  readonly controller: GameController;
  readonly hud: HudView;
  readonly tutorial: TutorialView;
  readonly canvas: HTMLCanvasElement;
  layout: IsoLayout;
  unsubscribeController: () => void;
  unsubscribeStore: () => void;
  destroy: () => void;
}

export interface MountAppOptions {
  readonly session?: Session;
}

export interface GameHandle {
  readonly session: Session;
  readonly store: GameStore;
  readonly controller: GameController;
  readonly hud: HudView;
  readonly canvas: HTMLCanvasElement;
  readonly root: HTMLElement;
  getState(): AppStateSnapshot;
  getView(): AppViewName;
  getLayout(): IsoLayout;
  startLevel(levelId: string): boolean;
  openPause(): boolean;
  openSettings(): boolean;
  openLedger(): boolean;
  closeOverlay(): boolean;
  retry(): boolean;
  replay(): boolean;
  next(): boolean;
  continueToWardSecured(): boolean;
  goToLevelSelect(): void;
  render(): void;
  destroy(): void;
}

function pickFromEvent(
  layout: IsoLayout,
  canvas: HTMLCanvasElement,
  event: Event,
): Coord | null {
  const point = event as Partial<MouseEvent>;
  if (
    typeof point.clientX !== 'number' ||
    typeof point.clientY !== 'number'
  ) {
    return null;
  }
  const rect = canvas.getBoundingClientRect();
  return pickTileFromClient(
    layout,
    point.clientX,
    point.clientY,
    rect,
  );
}

export function mountApp(
  root: HTMLElement,
  options: MountAppOptions = {},
): GameHandle {
  const doc = root.ownerDocument;
  const loadedSave = loadSave();
  const session =
    options.session ??
    createSession({
      progress: {
        unlocked: loadedSave.unlocked,
        best: loadedSave.best,
        settings: loadedSave.settings,
      },
    });
  let activeAttempt: ActiveAttempt | null = loadedSave.activeAttempt;

  const persistNow = (): void => {
    const progression = session.getProgression();
    saveSave({
      version: SAVE_VERSION,
      unlocked: progression.unlocked,
      best: progression.best,
      settings: progression.settings,
      activeAttempt,
    });
  };

  const appColumn = doc.createElement('div');
  appColumn.className = 'app-column';
  appColumn.dataset.testid = 'app';
  const contentHost = doc.createElement('div');
  contentHost.className = 'view-host';
  const overlayHost = doc.createElement('div');
  overlayHost.className = 'overlay-layer';
  appColumn.append(contentHost, overlayHost);
  root.replaceChildren(appColumn);

  let screen: AppScreen = 'levelSelect';
  let overlay: AppOverlay = null;
  let overlayOpener: OverlayOpener | null = null;
  let levelId: string | null = null;

  let levelSelectView: LevelSelectView | null = null;
  let game: ActiveGame | null = null;
  let pauseView: OverlayView | null = null;
  let settingsView: SettingsView | null = null;
  let ledgerView: LedgerView | null = null;
  let resultView: OverlayView | null = null;
  let wardView: OverlayView | null = null;
  let resultShown: 'victory' | 'defeat' | null = null;

  const currentView = (): AppViewName => overlay ?? screen;

  const syncRootState = (): void => {
    appColumn.dataset.view = currentView();
    appColumn.dataset.screen = screen;
    if (overlay) {
      appColumn.dataset.overlay = overlay;
    } else {
      delete appColumn.dataset.overlay;
    }
    appColumn.classList.toggle(
      'is-reduced-motion',
      session.getSetting('reducedMotion'),
    );
    appColumn.classList.toggle(
      'is-gilded',
      session.isGildedWardUnlocked(),
    );
  };

  const clearOverlayView = (): void => {
    pauseView?.destroy();
    pauseView = null;
    settingsView?.destroy();
    settingsView = null;
    ledgerView?.destroy();
    ledgerView = null;
  };

  const clearResultView = (): void => {
    resultView?.destroy();
    resultView = null;
  };

  const clearWardView = (): void => {
    wardView?.destroy();
    wardView = null;
  };

  const destroyLevelSelect = (): void => {
    levelSelectView?.destroy();
    levelSelectView = null;
  };

  const destroyGame = (): void => {
    if (!game) {
      return;
    }
    const active = game;
    game = null;
    active.destroy();
  };

  const measureLayout = (canvas: HTMLCanvasElement): IsoLayout => {
    const measured = canvas.clientWidth;
    if (Number.isFinite(measured) && measured > 0) {
      return createIsoLayout(measured);
    }
    return baselineIsoLayout();
  };

  const showLevelSelect = (options: { clearAttempt?: boolean } = {}): void => {
    clearOverlayView();
    clearResultView();
    clearWardView();
    destroyGame();
    destroyLevelSelect();
    overlay = null;
    overlayOpener = null;
    screen = 'levelSelect';
    levelId = null;
    resultShown = null;
    if (options.clearAttempt === true) {
      activeAttempt = null;
      persistNow();
    }
    syncRootState();
    const attempt = activeAttempt;
    const attemptLevel = attempt
      ? LEVELS.find((level) => level.id === attempt.levelId)
      : undefined;
    levelSelectView = mountLevelSelect(contentHost, {
      session,
      activeAttempt:
        attempt && attemptLevel
          ? {
              levelId: attempt.levelId,
              levelName: attemptLevel.name,
              turn: attempt.state.turn,
            }
          : null,
      onStartLevel: (id) => {
        startLevel(id);
      },
      onContinue: (id) => {
        continueLevel(id);
      },
      onOpenLedger: () => {
        openLedgerFrom('levelSelect');
      },
      onOpenSettings: () => {
        openSettingsFrom('levelSelect');
      },
    });
  };

  const showVictory = (active: ActiveGame): void => {
    clearOverlayView();
    clearResultView();
    clearWardView();
    overlay = null;
    overlayOpener = null;
    screen = 'victory';
    resultShown = 'victory';
    activeAttempt = null;
    persistNow();
    syncRootState();
    const state = active.store.getState();
    const view = active.controller.getViewModel();
    const rewinds = active.store.getRewindsUsed();
    resultView = mountVictoryCard(
      overlayHost,
      {
        levelId: active.level.id,
        levelName: active.level.name,
        stars: view.victory.stars,
        turns: state.turn,
        par: active.level.par,
        coreHp: state.coreHp,
        coreMax: state.coreMax,
        rewinds,
      },
      {
        onReplay: () => {
          replay();
        },
        onNext: () => {
          next();
        },
        onContinue: () => {
          continueToWardSecured();
        },
        onLevelSelect: () => {
          showLevelSelect();
        },
        isFinalLevel: active.level.id === 'L5',
      },
    );
  };

  const showDefeat = (active: ActiveGame): void => {
    clearOverlayView();
    clearResultView();
    clearWardView();
    overlay = null;
    overlayOpener = null;
    screen = 'defeat';
    resultShown = 'defeat';
    syncRootState();
    const state = active.store.getState();
    resultView = mountDefeatCard(
      overlayHost,
      {
        levelId: active.level.id,
        levelName: active.level.name,
        stars: 0,
        turns: state.turn,
        par: active.level.par,
        coreHp: state.coreHp,
        coreMax: state.coreMax,
        rewinds: active.store.getRewindsUsed(),
        rewindCharges: active.store.getRewindCharges(),
      },
      {
        onRetry: () => {
          if (!startLevelInternal(active.level.id, { clearAttempt: true })) {
            return;
          }
        },
        onRewind: () => {
          if (!active.controller.rewind()) {
            return;
          }
          clearResultView();
          overlay = null;
          overlayOpener = null;
          screen = 'game';
          resultShown = null;
          syncRootState();
          renderGame();
        },
        onLevelSelect: () => {
          showLevelSelect({ clearAttempt: true });
        },
      },
    );
  };

  const checkTerminal = (active: ActiveGame): void => {
    if (resultShown !== null) {
      return;
    }
    const state = active.store.getState();
    if (state.won) {
      const view = active.controller.getViewModel();
      session.recordWin(active.level.id, {
        stars: view.victory.stars,
        turns: state.turn,
        coreHp: state.coreHp,
        coreMax: state.coreMax,
        rewinds: active.store.getRewindsUsed(),
      });
      showVictory(active);
    } else if (state.lost) {
      showDefeat(active);
    }
  };

  const renderGame = (): void => {
    if (!game) {
      return;
    }
    const active = game;
    active.layout = measureLayout(active.canvas);
    const view = active.controller.getViewModel();
    active.hud.render(view, active.layout);
    renderBoard(active.canvas, active.layout, view, {
      labels: session.getSetting('labels'),
      gilded: session.isGildedWardUnlocked(),
    });
    if (screen === 'game' && resultShown === null) {
      checkTerminal(active);
    }
  };

  const clearPauseViewOnly = (): void => {
    pauseView?.destroy();
    pauseView = null;
  };

  const openPauseFromGame = (): boolean => {
    if (
      screen !== 'game' ||
      overlay !== null ||
      !game ||
      game.store.isLocked()
    ) {
      return false;
    }
    clearOverlayView();
    overlay = 'pause';
    overlayOpener = 'game';
    syncRootState();
    pauseView = mountPauseOverlay(overlayHost, {
      onResume: () => {
        closeOverlay();
      },
      onRetry: () => {
        retry();
      },
      onOpenSettings: () => {
        openSettingsFrom('pause');
      },
      onOpenLedger: () => {
        openLedgerFrom('pause');
      },
      onLevelSelect: () => {
        showLevelSelect();
      },
    });
    return true;
  };

  const openSettingsFrom = (opener: OverlayOpener): boolean => {
    clearOverlayView();
    overlay = 'settings';
    overlayOpener = opener;
    syncRootState();
    settingsView = mountSettingsOverlay(overlayHost, {
      session,
      onClose: () => {
        closeOverlay();
      },
    });
    return true;
  };

  const openLedgerFrom = (opener: OverlayOpener): boolean => {
    clearOverlayView();
    overlay = 'ledger';
    overlayOpener = opener;
    syncRootState();
    ledgerView = mountLedgerOverlay(overlayHost, {
      onClose: () => {
        closeOverlay();
      },
    });
    return true;
  };

  const closeOverlay = (): boolean => {
    if (overlay === null) {
      return false;
    }
    const opener = overlayOpener;
    clearOverlayView();
    overlay = null;
    overlayOpener = null;
    syncRootState();
    if (opener === 'pause') {
      // Return to the Pause menu preserving the exact game state.
      clearPauseViewOnly();
      overlay = 'pause';
      overlayOpener = 'game';
      syncRootState();
      pauseView = mountPauseOverlay(overlayHost, {
        onResume: () => {
          closeOverlay();
        },
        onRetry: () => {
          retry();
        },
        onOpenSettings: () => {
          openSettingsFrom('pause');
        },
        onOpenLedger: () => {
          openLedgerFrom('pause');
        },
        onLevelSelect: () => {
          showLevelSelect();
        },
      });
    }
    return true;
  };

  const startLevelInternal = (
    id: string,
    startOptions: {
      readonly attempt?: AttemptSnapshot;
      readonly clearAttempt?: boolean;
    } = {},
  ): boolean => {
    const level = LEVELS.find((item) => item.id === id);
    if (!level) {
      return false;
    }
    clearOverlayView();
    clearResultView();
    clearWardView();
    destroyGame();
    destroyLevelSelect();
    overlay = null;
    overlayOpener = null;
    screen = 'game';
    levelId = id;
    resultShown = null;
    syncRootState();

    const store = createGameStore(
      requireLevel(id),
      startOptions.attempt ? { attempt: startOptions.attempt } : {},
    );
    const unsubscribeStore = store.subscribe(() => {
      const state = store.getState();
      if (state.won) {
        activeAttempt = null;
      } else {
        activeAttempt = {
          levelId: id,
          ...store.exportAttempt(),
        };
      }
      persistNow();
    });
    if (startOptions.clearAttempt === true) {
      activeAttempt = null;
    } else {
      activeAttempt = {
        levelId: id,
        ...store.exportAttempt(),
      };
    }
    persistNow();

    const controller = createController({
      store,
      labels: session.getSetting('labels'),
    });
    const hud = mountHud(
      contentHost,
      {
        onSelectWizard: (wizard: string) => {
          controller.selectWizard(wizard);
        },
        onSelectSpell: (spell: Spell) => {
          controller.selectSpell(spell);
        },
        onEndTurn: () => {
          controller.endTurn();
        },
        onChooseDirection: (direction: Direction) => {
          controller.chooseDirection(direction);
        },
        onHelp: () => {
          openLedgerFrom('game');
        },
        onPause: () => {
          openPauseFromGame();
        },
        onUndo: () => {
          controller.undo();
        },
        onRewind: () => {
          controller.rewind();
        },
      },
      { showTerminalCard: false },
    );
    hud.root.dataset.view = 'game';
    const tutorial = mountTutorial(hud.tutorialHost, { session, level });
    const canvas = hud.canvas;

    const active: ActiveGame = {
      level,
      store,
      controller,
      hud,
      tutorial,
      canvas,
      layout: baselineIsoLayout(),
      unsubscribeController: () => {},
      unsubscribeStore,
      destroy: () => {},
    };

    let suppressClick = false;
    let dragCandidate: {
      readonly pointerId: number;
      readonly startCoord: Coord;
      moved: boolean;
    } | null = null;
    let capturedPointerId: number | null = null;

    const pointerIdOf = (event: Event): number | null => {
      const raw = (event as Event & { readonly pointerId?: unknown }).pointerId;
      return typeof raw === 'number' ? raw : null;
    };

    const matchesDragPointer = (event: Event): boolean => {
      if (!dragCandidate) {
        return false;
      }
      const pointerId = pointerIdOf(event);
      return pointerId === null || pointerId === dragCandidate.pointerId;
    };

    const releasePointerCapture = (): void => {
      const pointerId = capturedPointerId;
      capturedPointerId = null;
      if (pointerId === null) {
        return;
      }
      try {
        if (typeof canvas.releasePointerCapture === 'function') {
          canvas.releasePointerCapture(pointerId);
        }
      } catch {
        // Capture may already be released by the browser.
      }
    };

    const endDragTracking = (): void => {
      dragCandidate = null;
      canvas.classList.remove('is-dragging');
      releasePointerCapture();
    };

    const handleCanvasClick = (event: MouseEvent): void => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      const coord = pickFromEvent(active.layout, canvas, event);
      if (coord) {
        controller.tapTile(coord);
      } else if (controller.getState().targeting !== null) {
        controller.cancel();
      }
    };

    const handlePointerDown = (event: Event): void => {
      suppressClick = false;
      const point = event as Partial<MouseEvent> & {
        readonly pointerId?: number;
        readonly isPrimary?: boolean;
      };
      if (point.isPrimary === false) {
        return;
      }
      if (typeof point.button === 'number' && point.button !== 0) {
        return;
      }
      if (dragCandidate !== null) {
        return;
      }
      const coord = pickFromEvent(active.layout, canvas, event);
      if (!coord) {
        return;
      }
      const targeting = controller.getState().targeting;
      if (
        targeting !== null &&
        (targeting.kind === 'gale-target' ||
          targeting.kind === 'gale-direction')
      ) {
        if (controller.startGaleDrag(coord)) {
          const pointerId =
            typeof point.pointerId === 'number' ? point.pointerId : 0;
          dragCandidate = {
            pointerId,
            startCoord: coord,
            moved: false,
          };
          canvas.classList.add('is-dragging');
          try {
            if (typeof canvas.setPointerCapture === 'function') {
              canvas.setPointerCapture(pointerId);
              capturedPointerId = pointerId;
            }
          } catch {
            capturedPointerId = null;
          }
        }
      }
    };

    const handlePointerMove = (event: Event): void => {
      if (!matchesDragPointer(event)) {
        return;
      }
      const coord = pickFromEvent(active.layout, canvas, event);
      if (!coord) {
        return;
      }
      if (
        dragCandidate &&
        (coord.x !== dragCandidate.startCoord.x ||
          coord.y !== dragCandidate.startCoord.y)
      ) {
        dragCandidate.moved = true;
      }
      controller.updateGaleDrag(coord);
    };

    const handlePointerUp = (event: Event): void => {
      if (!matchesDragPointer(event)) {
        return;
      }
      const point = event as Partial<MouseEvent>;
      if (typeof point.button === 'number' && point.button !== 0) {
        return;
      }
      const candidate = dragCandidate;
      if (!candidate) {
        return;
      }
      endDragTracking();
      if (candidate.moved) {
        controller.endGaleDrag();
        suppressClick = true;
        return;
      }
      if (
        typeof point.clientX === 'number' &&
        typeof point.clientY === 'number'
      ) {
        const coord = pickFromEvent(active.layout, canvas, event);
        if (
          coord === null ||
          coord.x !== candidate.startCoord.x ||
          coord.y !== candidate.startCoord.y
        ) {
          controller.cancelGaleDrag();
          suppressClick = true;
        }
      }
    };

    const handlePointerCancel = (event: Event): void => {
      if (!matchesDragPointer(event)) {
        return;
      }
      endDragTracking();
      if (controller.getState().galeDrag.active) {
        controller.cancelGaleDrag();
      }
    };

    const handleLostPointerCapture = (event: Event): void => {
      if (!matchesDragPointer(event)) {
        return;
      }
      dragCandidate = null;
      canvas.classList.remove('is-dragging');
      capturedPointerId = null;
      if (controller.getState().galeDrag.active) {
        controller.cancelGaleDrag();
      }
    };

    const eventWindow = doc.defaultView ?? window;
    canvas.addEventListener('click', handleCanvasClick);
    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('lostpointercapture', handleLostPointerCapture);
    eventWindow.addEventListener('pointermove', handlePointerMove, true);
    eventWindow.addEventListener('pointerup', handlePointerUp, true);
    eventWindow.addEventListener('pointercancel', handlePointerCancel, true);

    const unsubscribeController = controller.subscribe(() => {
      renderGame();
    });

    active.unsubscribeController = unsubscribeController;
    active.destroy = () => {
      unsubscribeController();
      unsubscribeStore();
      canvas.removeEventListener('click', handleCanvasClick);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('lostpointercapture', handleLostPointerCapture);
      eventWindow.removeEventListener('pointermove', handlePointerMove, true);
      eventWindow.removeEventListener('pointerup', handlePointerUp, true);
      eventWindow.removeEventListener('pointercancel', handlePointerCancel, true);
      tutorial.destroy();
      hud.destroy();
    };

    game = active;
    renderGame();
    return true;
  };

  const startLevel = (id: string): boolean => {
    if (!session.isUnlocked(id)) {
      return false;
    }
    return startLevelInternal(id);
  };

  const continueLevel = (id: string): boolean => {
    const attempt = activeAttempt;
    if (!attempt || attempt.levelId !== id) {
      return false;
    }
    return startLevelInternal(id, { attempt });
  };

  const retry = (): boolean => {
    if (!levelId) {
      return false;
    }
    return startLevelInternal(levelId);
  };

  const replay = (): boolean => {
    return retry();
  };

  const next = (): boolean => {
    if (!levelId) {
      return false;
    }
    const index = LEVELS.findIndex((level) => level.id === levelId);
    const nextLevel = index >= 0 ? LEVELS[index + 1] : undefined;
    if (!nextLevel) {
      return false;
    }
    return startLevel(nextLevel.id);
  };

  const continueToWardSecured = (): boolean => {
    if (screen !== 'victory' || levelId !== 'L5') {
      return false;
    }
    clearResultView();
    clearOverlayView();
    screen = 'wardSecured';
    overlay = null;
    overlayOpener = null;
    syncRootState();
    wardView = mountWardSecuredCard(
      overlayHost,
      {
        totalStars: session.getTotalStars(),
        elapsedLabel: session.getElapsedLabel(),
        gildedWardUnlocked: session.isGildedWardUnlocked(),
      },
      {
        onLevelSelect: () => {
          showLevelSelect();
        },
      },
    );
    return true;
  };

  const sessionUnsubscribe = session.subscribe(() => {
    appColumn.classList.toggle(
      'is-reduced-motion',
      session.getSetting('reducedMotion'),
    );
    appColumn.classList.toggle(
      'is-gilded',
      session.isGildedWardUnlocked(),
    );
    if (game) {
      game.controller.setLabels(session.getSetting('labels'));
    }
    persistNow();
  });

  showLevelSelect();

  const handle: GameHandle = {
    session,
    get store(): GameStore {
      if (!game) {
        throw new Error('No active level has been started.');
      }
      return game.store;
    },
    get controller(): GameController {
      if (!game) {
        throw new Error('No active level has been started.');
      }
      return game.controller;
    },
    get hud(): HudView {
      if (!game) {
        throw new Error('No active level has been started.');
      }
      return game.hud;
    },
    get canvas(): HTMLCanvasElement {
      if (!game) {
        throw new Error('No active level has been started.');
      }
      return game.canvas;
    },
    root: appColumn,
    getState: () => ({
      view: currentView(),
      screen,
      overlay,
      overlayOpener,
      levelId,
    }),
    getView: currentView,
    getLayout: () =>
      game ? game.layout : baselineIsoLayout(),
    startLevel,
    openPause: openPauseFromGame,
    openSettings: () => openSettingsFrom(screen === 'levelSelect' ? 'levelSelect' : 'game'),
    openLedger: () => openLedgerFrom(screen === 'levelSelect' ? 'levelSelect' : 'game'),
    closeOverlay,
    retry,
    replay,
    next,
    continueToWardSecured,
    goToLevelSelect: showLevelSelect,
    render: () => {
      renderGame();
    },
    destroy: () => {
      sessionUnsubscribe();
      clearOverlayView();
      clearResultView();
      clearWardView();
      destroyGame();
      destroyLevelSelect();
      appColumn.remove();
    },
  };

  return handle;
}

export const mountGame = mountApp;
