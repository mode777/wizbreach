import {
  createAudioManager,
  attachGestureUnlock,
  type AudioManager,
  type AudioManagerOptions,
} from '../audio/audio';
import type { MusicTrack } from '../audio/manifest';
import {
  createHaptics,
  type HapticsManager,
  type HapticsOptions,
} from '../a11y/haptics';
import {
  createBatterySaverMonitor,
  createReducedMotionPreference,
  type BatteryNavigatorLike,
  type BatterySaverMonitor,
  type MatchMediaLike,
} from '../a11y/preferences';
import { LEVELS, requireLevel } from '../content/levels';
import type { LevelData } from '../content/types';
import { renderBoard } from '../render/board';
import {
  createAnimationPlayer,
  createDefaultFxTiming,
  drawFxOverlay,
  type AnimationPlayer,
  type FxTiming,
} from '../render/fx';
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
import type { Coord, Direction, GameEvent, GameState, Spell } from '../rules/types';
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
 * history changes and settings, routes Pause/Settings/Ledger/Victory/Defeat/
 * Ward Secured overlays without mutating the active board, and integrates the
 * Stage 7 audio, haptics, reduced-motion preference, presentation fx, and
 * focus/live-region accessibility infrastructure. No external network calls.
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
  readonly fx: AnimationPlayer;
  readonly canvas: HTMLCanvasElement;
  layout: IsoLayout;
  revealedEnemyId: string | null;
  unsubscribeController: () => void;
  unsubscribeStore: () => void;
  destroy: () => void;
}

export interface MountAppOptions {
  readonly session?: Session;
  readonly timing?: FxTiming | null;
  readonly matchMedia?: MatchMediaLike | null;
  readonly audio?: AudioManager;
  readonly audioOptions?: AudioManagerOptions;
  readonly haptics?: HapticsManager;
  readonly hapticsOptions?: HapticsOptions;
  readonly batteryNavigator?: BatteryNavigatorLike | null;
  readonly batterySaver?: BatterySaverMonitor;
}

export interface GameHandle {
  readonly session: Session;
  readonly store: GameStore;
  readonly controller: GameController;
  readonly hud: HudView;
  readonly canvas: HTMLCanvasElement;
  readonly root: HTMLElement;
  readonly audio: AudioManager;
  readonly haptics: HapticsManager;
  readonly fx: AnimationPlayer;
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

function isEnemyPhaseEvents(events: readonly GameEvent[]): boolean {
  const hasPlayerAction = events.some(
    (event) =>
      event.type === 'cast' ||
      event.type === 'wizardMoved' ||
      event.type === 'swap' ||
      event.type === 'wardPlaced' ||
      event.type === 'pushStep',
  );
  if (hasPlayerAction) {
    return false;
  }
  return events.some(
    (event) =>
      event.type === 'enemyMoved' ||
      event.type === 'enemyAttack' ||
      event.type === 'enemySpit' ||
      event.type === 'enemyBlocked' ||
      event.type === 'enemyStuck' ||
      event.type === 'coreDamaged' ||
      event.type === 'turnStarted',
  );
}

function describeEvents(
  events: readonly GameEvent[],
  state: GameState,
): string {
  const parts: string[] = [];
  for (const event of events) {
    switch (event.type) {
      case 'wizardMoved':
        parts.push(`${event.wizard} moved`);
        break;
      case 'cast':
        parts.push(`${event.wizard} cast ${event.spell}`);
        break;
      case 'swap':
        parts.push(`${event.wizard} swapped with ${event.target}`);
        break;
      case 'wardPlaced':
        parts.push('Ward raised');
        break;
      case 'wardRemoved':
        parts.push('Ward removed');
        break;
      case 'enemyMoved':
        parts.push(`${event.enemyId} moved`);
        break;
      case 'enemyAttack':
        parts.push(`${event.enemyId} attacked Core for ${event.damage}`);
        break;
      case 'enemySpit':
        parts.push(`${event.enemyId} spat at Core for ${event.damage}`);
        break;
      case 'enemyBlocked':
        parts.push(`${event.enemyId} blocked`);
        break;
      case 'enemyStuck':
        parts.push(`${event.enemyId} stuck`);
        break;
      case 'coreDamaged':
        parts.push(
          `Core minus ${event.amount}, now ${event.hpAfter} of ${state.coreMax}`,
        );
        break;
      case 'enemyDied':
        parts.push(`${event.enemyId} defeated`);
        break;
      case 'turnStarted':
        parts.push(`Turn ${event.turn}`);
        break;
      case 'victory':
        parts.push('Victory');
        break;
      case 'defeat':
        parts.push('Defeat');
        break;
      default:
        break;
    }
  }
  const core = `Core ${state.coreHp} of ${state.coreMax}`;
  const body = parts.length > 0 ? `${parts.join('. ')}. ` : '';
  return `${body}Turn ${state.turn}. ${core}.`;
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

  const audio =
    options.audio ?? createAudioManager(options.audioOptions);
  audio.setMusicEnabled(session.getSetting('music'));
  audio.setSfxEnabled(session.getSetting('sfx'));

  const battery: BatterySaverMonitor =
    options.batterySaver ??
    createBatterySaverMonitor({ navigator: options.batteryNavigator });
  const haptics =
    options.haptics ??
    createHaptics({
      ...options.hapticsOptions,
      isEnabled:
        options.hapticsOptions?.isEnabled ??
        (() => session.getSetting('haptics')),
      isReducedMotion:
        options.hapticsOptions?.isReducedMotion ??
        (() => session.getSetting('reducedMotion')),
      isBatterySaver:
        options.hapticsOptions?.isBatterySaver ??
        (() => battery.isActive()),
    });
  const reducedMotionPreference = createReducedMotionPreference({
    matchMedia: options.matchMedia,
  });
  const fxTiming =
    options.timing === undefined
      ? createDefaultFxTiming()
      : options.timing;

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

  const activeElement = (): HTMLElement | null =>
    doc.activeElement instanceof HTMLElement && doc.activeElement !== doc.body
      ? doc.activeElement
      : null;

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

  const playMusic = (track: MusicTrack): void => {
    audio.playMusic(track);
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
    playMusic('menu');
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
    resultShown = 'victory';
    screen = 'victory';
    active.fx.cancel();
    clearOverlayView();
    clearResultView();
    clearWardView();
    overlay = null;
    overlayOpener = null;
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
        returnFocusTo: activeElement(),
      },
    );
    active.hud.announce(`Victory. ${view.victory.stars} of 3 stars.`, 'assertive');
  };

  const showDefeat = (active: ActiveGame): void => {
    resultShown = 'defeat';
    screen = 'defeat';
    active.fx.cancel();
    clearOverlayView();
    clearResultView();
    clearWardView();
    overlay = null;
    overlayOpener = null;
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
        returnFocusTo: activeElement(),
      },
    );
    active.hud.announce('Defeat. Core breached.', 'assertive');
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
      revealedEnemyIds: active.revealedEnemyId
        ? [active.revealedEnemyId]
        : [],
      gilded: session.isGildedWardUnlocked(),
    });
    if (active.fx.isActive()) {
      const ctx = active.canvas.getContext('2d');
      if (ctx) {
        drawFxOverlay(ctx, active.layout, active.fx.getFrame());
      }
    }
    if (screen === 'game' && resultShown === null) {
      checkTerminal(active);
    }
  };

  const clearPauseViewOnly = (): void => {
    pauseView?.destroy();
    pauseView = null;
  };

  const mountPause = (returnFocusTo: HTMLElement | null): void => {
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
      returnFocusTo,
    });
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
    game.fx.cancel();
    const invoker =
      activeElement() ??
      contentHost.querySelector<HTMLElement>('.hud-pause-btn');
    clearOverlayView();
    overlay = 'pause';
    overlayOpener = 'game';
    syncRootState();
    mountPause(invoker);
    return true;
  };

  const openSettingsFrom = (opener: OverlayOpener): boolean => {
    game?.fx.cancel();
    const invoker =
      activeElement() ??
      (opener === 'levelSelect'
        ? contentHost.querySelector<HTMLElement>('.ls-settings-btn')
        : opener === 'pause'
          ? overlayHost.querySelector<HTMLElement>('.pause-settings-btn')
          : contentHost.querySelector<HTMLElement>('.hud-pause-btn'));
    clearOverlayView();
    overlay = 'settings';
    overlayOpener = opener;
    syncRootState();
    settingsView = mountSettingsOverlay(overlayHost, {
      session,
      batterySaver: battery.isActive(),
      onClose: () => {
        closeOverlay();
      },
      returnFocusTo: invoker,
    });
    return true;
  };

  const openLedgerFrom = (opener: OverlayOpener): boolean => {
    game?.fx.cancel();
    const invoker =
      activeElement() ??
      (opener === 'levelSelect'
        ? contentHost.querySelector<HTMLElement>('.ls-help-btn')
        : opener === 'pause'
          ? overlayHost.querySelector<HTMLElement>('.pause-ledger-btn')
          : contentHost.querySelector<HTMLElement>('.hud-help-btn'));
    clearOverlayView();
    overlay = 'ledger';
    overlayOpener = opener;
    syncRootState();
    ledgerView = mountLedgerOverlay(overlayHost, {
      onClose: () => {
        closeOverlay();
      },
      returnFocusTo: invoker,
    });
    return true;
  };

  const closeOverlay = (): boolean => {
    if (overlay === null) {
      return false;
    }
    const opener = overlayOpener;
    const closing = overlay;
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
      mountPause(
        contentHost.querySelector<HTMLElement>('.hud-pause-btn'),
      );
      const target =
        closing === 'ledger'
          ? pauseView?.root.querySelector<HTMLElement>('.pause-ledger-btn')
          : pauseView?.root.querySelector<HTMLElement>('.pause-settings-btn');
      target?.focus();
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
    const controller = createController({
      store,
      labels: session.getSetting('labels'),
    });

    const playSelectionFeedback = (wizardName?: string | null): void => {
      audio.playSfx('uiSelect');
      haptics.emit('select');
      if (!game) {
        return;
      }
      const state = store.getState();
      const name = wizardName ?? controller.getState().selectedWizard;
      const wizard = name ? state.wizards[name] : undefined;
      game.fx.playSelection({
        unitId: name ?? null,
        coord: wizard ? { x: wizard.x, y: wizard.y } : null,
      });
    };

    const hud = mountHud(
      contentHost,
      {
        onSelectWizard: (wizard: string) => {
          if (game) {
            game.fx.cancel();
            if (controller.selectWizard(wizard)) {
              playSelectionFeedback(wizard);
            }
          } else {
            controller.selectWizard(wizard);
          }
        },
        onSelectSpell: (spell: Spell) => {
          if (game) {
            game.fx.cancel();
            if (controller.selectSpell(spell)) {
              playSelectionFeedback();
            }
          } else {
            controller.selectSpell(spell);
          }
        },
        onEndTurn: () => {
          if (game) {
            game.fx.cancel();
          }
          audio.playSfx('uiTap');
          controller.endTurn();
        },
        onChooseDirection: (direction: Direction) => {
          if (game) {
            game.fx.cancel();
          }
          controller.chooseDirection(direction);
        },
        onHelp: () => {
          audio.playSfx('uiTap');
          openLedgerFrom('game');
        },
        onPause: () => {
          audio.playSfx('uiTap');
          openPauseFromGame();
        },
        onUndo: () => {
          if (game) {
            game.fx.cancel();
          }
          audio.playSfx('uiTap');
          controller.undo();
        },
        onRewind: () => {
          if (game) {
            game.fx.cancel();
          }
          audio.playSfx('uiTap');
          controller.rewind();
        },
      },
      { showTerminalCard: false },
    );
    hud.root.dataset.view = 'game';
    const tutorial = mountTutorial(hud.tutorialHost, {
      session,
      level,
      onQuip: () => {
        audio.playSfx('quip');
      },
    });
    const canvas = hud.canvas;

    const fx = createAnimationPlayer({
      timing: fxTiming,
      reducedMotion: session.getSetting('reducedMotion'),
      onFrame: () => {
        renderGame();
      },
    });

    const active: ActiveGame = {
      level,
      store,
      controller,
      hud,
      tutorial,
      fx,
      canvas,
      layout: baselineIsoLayout(),
      revealedEnemyId: null,
      unsubscribeController: () => {},
      unsubscribeStore: () => {},
      destroy: () => {},
    };

    let previousState = store.getState();
    const unsubscribeStore = store.subscribe((snapshot) => {
      const state = snapshot.state;
      if (state.won) {
        activeAttempt = null;
      } else {
        activeAttempt = {
          levelId: id,
          ...store.exportAttempt(),
        };
      }
      persistNow();

      if (state !== previousState) {
        const events = snapshot.lastEvents;
        if (events.length > 0) {
          const enemyPhase = isEnemyPhaseEvents(events);
          fx.play(events, {
            previousState,
            nextState: state,
            enemyPhase,
            reducedMotion: session.getSetting('reducedMotion'),
          });
          dispatchFeedback(events);
          const announcement = `${describeEvents(events, state)} Preview Core minus ${store.getPreview().totalCoreDamage}.`;
          hud.announce(announcement, 'polite');
        } else {
          fx.cancel();
          hud.announce(
            `Turn ${state.turn}. Core ${state.coreHp} of ${state.coreMax}.`,
            'polite',
          );
        }
        previousState = state;
      }
    });

    const dispatchFeedback = (events: readonly GameEvent[]): void => {
      let wardCuePlayed = false;
      for (const event of events) {
        switch (event.type) {
          case 'cast':
            if (event.spell === 'Bolt') {
              audio.playSfx('bolt');
              haptics.emit('cast');
            } else if (event.spell === 'Gale') {
              audio.playSfx('gale');
              haptics.emit('cast');
            } else if (event.spell === 'Swap') {
              haptics.emit('cast');
            } else if (event.spell === 'Ward') {
              audio.playSfx('wardRaise');
              haptics.emit('cast');
              wardCuePlayed = true;
            }
            break;
          case 'wizardMoved':
            audio.playSfx('move');
            break;
          case 'swap':
            audio.playSfx('swap');
            break;
          case 'wardPlaced':
            if (!wardCuePlayed) {
              audio.playSfx('wardRaise');
            }
            wardCuePlayed = false;
            break;
          case 'wardRemoved':
            audio.playSfx('wardBreak');
            break;
          case 'enemyDied':
            if (event.reason === 'rift') {
              audio.playSfx('rift');
            }
            break;
          case 'enemyMoved':
            audio.playSfx('enemyMove');
            break;
          case 'enemyBlocked':
          case 'enemyStuck':
            audio.playSfx('enemyBlocked');
            break;
          case 'coreDamaged':
            if (event.amount > 0) {
              audio.playSfx('coreHit');
              haptics.emit('coreDamage');
            }
            break;
          case 'victory':
            audio.playSfx('victory');
            break;
          case 'defeat':
            audio.playSfx('defeat');
            break;
          default:
            break;
        }
      }
    };

    if (startOptions.clearAttempt === true) {
      activeAttempt = null;
    } else {
      activeAttempt = {
        levelId: id,
        ...store.exportAttempt(),
      };
    }
    persistNow();
    playMusic('gameplay');
    hud.announce(
      `Turn ${previousState.turn}. Core ${previousState.coreHp} of ${previousState.coreMax}. Preview Core minus ${store.getPreview().totalCoreDamage}.`,
      'polite',
    );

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

    const updateHoveredEnemy = (event: Event): void => {
      const coord = pickFromEvent(active.layout, canvas, event);
      let nextId: string | null = null;
      if (coord) {
        const occupant = active.controller
          .getViewModel()
          .entities.find(
            (entity) =>
              entity.kind === 'enemy' &&
              entity.coord.x === coord.x &&
              entity.coord.y === coord.y,
          );
        nextId = occupant?.id ?? null;
      }
      if (nextId !== active.revealedEnemyId) {
        active.revealedEnemyId = nextId;
        renderGame();
      }
    };

    const handleCanvasPointerMoveHover = (event: Event): void => {
      if (dragCandidate) {
        return;
      }
      updateHoveredEnemy(event);
    };

    const handleCanvasPointerLeave = (): void => {
      if (active.revealedEnemyId !== null) {
        active.revealedEnemyId = null;
        renderGame();
      }
    };

    const handleCanvasClick = (event: MouseEvent): void => {
      if (active.fx.isActive() && active.fx.isEnemyPhase()) {
        active.fx.finish();
        return;
      }
      if (active.fx.isActive()) {
        active.fx.cancel();
      }
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      const coord = pickFromEvent(active.layout, canvas, event);
      if (coord) {
        const before = controller.getState();
        const handled = controller.tapTile(coord);
        const after = controller.getState();
        if (handled && after.selectedWizard !== before.selectedWizard) {
          playSelectionFeedback(after.selectedWizard);
        }
      } else if (controller.getState().targeting !== null) {
        controller.cancel();
      }
    };

    const handlePointerDown = (event: Event): void => {
      suppressClick = false;
      if (active.fx.isActive() && active.fx.isEnemyPhase()) {
        active.fx.finish();
        suppressClick = true;
        return;
      }
      if (active.fx.isActive()) {
        active.fx.cancel();
      }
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
    canvas.addEventListener('pointermove', handleCanvasPointerMoveHover);
    canvas.addEventListener('pointerleave', handleCanvasPointerLeave);
    canvas.addEventListener('lostpointercapture', handleLostPointerCapture);
    eventWindow.addEventListener('pointermove', handlePointerMove, true);
    eventWindow.addEventListener('pointerup', handlePointerUp, true);
    eventWindow.addEventListener('pointercancel', handlePointerCancel, true);

    const unsubscribeController = controller.subscribe(() => {
      renderGame();
    });

    active.unsubscribeController = unsubscribeController;
    active.unsubscribeStore = unsubscribeStore;
    active.destroy = () => {
      unsubscribeController();
      unsubscribeStore();
      fx.destroy();
      canvas.removeEventListener('click', handleCanvasClick);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handleCanvasPointerMoveHover);
      canvas.removeEventListener('pointerleave', handleCanvasPointerLeave);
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
        returnFocusTo: activeElement(),
      },
    );
    return true;
  };

  const sessionUnsubscribe = session.subscribe(() => {
    syncRootState();
    if (game) {
      game.controller.setLabels(session.getSetting('labels'));
      game.fx.setReducedMotion(session.getSetting('reducedMotion'));
    }
    audio.setMusicEnabled(session.getSetting('music'));
    audio.setSfxEnabled(session.getSetting('sfx'));
    persistNow();
  });

  const batteryUnsubscribe = battery.subscribe((active) => {
    settingsView?.setBatterySaver(active);
  });

  const reducedMotionUnsubscribe = reducedMotionPreference.subscribe(
    (matches) => {
      if (matches && !session.getSetting('reducedMotion')) {
        session.setSetting('reducedMotion', true);
      }
    },
  );
  if (
    reducedMotionPreference.matches() &&
    !session.getSetting('reducedMotion')
  ) {
    session.setSetting('reducedMotion', true);
    persistNow();
  }
  void battery.refresh();

  const detachGesture = attachGestureUnlock(doc, audio);
  const handleVisibilityChange = (): void => {
    void audio.handleVisibility(doc.hidden);
  };
  const handleWindowBlur = (): void => {
    void audio.handleBlur();
  };
  const handleWindowFocus = (): void => {
    void audio.handleFocus();
  };
  doc.addEventListener('visibilitychange', handleVisibilityChange);
  const eventWindow = doc.defaultView;
  eventWindow?.addEventListener('blur', handleWindowBlur);
  eventWindow?.addEventListener('focus', handleWindowFocus);

  showLevelSelect();

  const handle: GameHandle = {
    session,
    audio,
    haptics,
    get fx(): AnimationPlayer {
      if (!game) {
        return createAnimationPlayer({ timing: null });
      }
      return game.fx;
    },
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
    openSettings: () =>
      openSettingsFrom(screen === 'levelSelect' ? 'levelSelect' : 'game'),
    openLedger: () =>
      openLedgerFrom(screen === 'levelSelect' ? 'levelSelect' : 'game'),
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
      reducedMotionUnsubscribe();
      batteryUnsubscribe();
      battery.destroy();
      reducedMotionPreference.destroy();
      detachGesture();
      doc.removeEventListener('visibilitychange', handleVisibilityChange);
      eventWindow?.removeEventListener('blur', handleWindowBlur);
      eventWindow?.removeEventListener('focus', handleWindowFocus);
      audio.destroy();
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
