import {
  AUDIO_MANIFEST,
  isLocalAssetUrl,
  SFX_CUES,
  type AudioManifest,
  type MusicTrack,
  type SfxCue,
} from './manifest';

/**
 * Single Web Audio manager for music and SFX.
 *
 * One context is created and resumed on the first user gesture; all local
 * assets are pre-decoded then. Music and SFX have independent gain nodes and
 * mute toggles. Missing AudioContext, resume failures, rejected fetches, and
 * decode errors all fall back to silent no-ops without console output. No
 * rules, storage, or network ownership lives here.
 */

export interface AudioParamLike {
  value: number;
  setValueAtTime?: (value: number, startTime: number) => void;
}

export interface GainNodeLike {
  readonly gain: AudioParamLike;
  connect?: (destination: unknown) => unknown;
  disconnect?: () => void;
}

export interface AudioBufferLike {
  readonly duration?: number;
}

export interface AudioBufferSourceNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  connect?: (destination: unknown) => unknown;
  disconnect?: () => void;
  start: (when?: number) => void;
  stop: (when?: number) => void;
  onended?: (() => void) | null;
}

export interface AudioContextLike {
  readonly state?: string;
  readonly currentTime?: number;
  readonly destination?: unknown;
  createGain: () => GainNodeLike;
  createBufferSource: () => AudioBufferSourceNodeLike;
  decodeAudioData: (data: ArrayBuffer) => Promise<AudioBufferLike>;
  resume?: () => Promise<void>;
  suspend?: () => Promise<void>;
  close?: () => Promise<void>;
}

export interface FetchResponseLike {
  readonly ok?: boolean;
  readonly status?: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type FetchLike = (
  input: string,
) => Promise<FetchResponseLike>;

export interface AudioManagerOptions {
  readonly contextFactory?: () => AudioContextLike | null;
  readonly fetchImpl?: FetchLike | null;
  readonly decodeImpl?: (
    context: AudioContextLike,
    data: ArrayBuffer,
  ) => Promise<AudioBufferLike>;
  readonly manifest?: AudioManifest;
  readonly musicVolume?: number;
  readonly sfxVolume?: number;
}

export interface AudioManager {
  readonly unlocked: boolean;
  readonly supported: boolean;
  readonly currentMusic: MusicTrack | null;
  readonly musicEnabled: boolean;
  readonly sfxEnabled: boolean;
  isSupported(): boolean;
  isUnlocked(): boolean;
  getCurrentMusic(): MusicTrack | null;
  getDecodedUrls(): readonly string[];
  unlock(): Promise<boolean>;
  predecode(): Promise<boolean>;
  setMusicMuted(muted: boolean): void;
  setSfxMuted(muted: boolean): void;
  preload(): Promise<boolean>;
  setMusicEnabled(enabled: boolean): void;
  setSfxEnabled(enabled: boolean): void;
  playSfx(cue: SfxCue | string): boolean;
  playMusic(track: MusicTrack): void;
  stopMusic(): void;
  handleVisibility(hidden: boolean): Promise<void>;
  handleBlur(): Promise<void>;
  handleFocus(): Promise<void>;
  suspend(): Promise<void>;
  destroy(): void;
}

function hasNativeAudioContext(): boolean {
  if (typeof globalThis === 'undefined') {
    return false;
  }
  const scope = globalThis as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  return (
    typeof scope.AudioContext === 'function' ||
    typeof scope.webkitAudioContext === 'function'
  );
}

function defaultContextFactory(): AudioContextLike | null {
  try {
    const scope = globalThis as unknown as {
      AudioContext?: new () => AudioContextLike;
      webkitAudioContext?: new () => AudioContextLike;
    };
    const Ctor = scope.AudioContext ?? scope.webkitAudioContext;
    if (typeof Ctor !== 'function') {
      return null;
    }
    return new Ctor();
  } catch {
    return null;
  }
}

const SFX_ALIASES: Readonly<Record<string, SfxCue>> = {
  select: 'uiSelect',
  cast: 'uiSelect',
  tap: 'uiTap',
  ward: 'wardRaise',
  wardRaise: 'wardRaise',
  wardBreak: 'wardBreak',
  coreHit: 'coreHit',
  coreDamage: 'coreHit',
  enemyMove: 'enemyMove',
  enemyBlocked: 'enemyBlocked',
  enemyStuck: 'enemyBlocked',
};

function normalizeSfxCue(cue: string): SfxCue | null {
  if ((SFX_CUES as readonly string[]).includes(cue)) {
    return cue as SfxCue;
  }
  const alias = SFX_ALIASES[cue];
  return alias ?? null;
}

function safeConnect(node: { connect?: (dest: unknown) => unknown }, dest: unknown): void {
  try {
    node.connect?.(dest);
  } catch {
    // Silent fallback when a mock or browser rejects the connection.
  }
}

export function createAudioManager(
  options: AudioManagerOptions = {},
): AudioManager {
  const manifest: AudioManifest = options.manifest ?? AUDIO_MANIFEST;
  const fetchImpl: FetchLike | null =
    options.fetchImpl === null
      ? null
      : options.fetchImpl ??
        (typeof fetch === 'function'
          ? (input: string) => fetch(input)
          : null);
  const musicVolume = options.musicVolume ?? 0.35;
  const sfxVolume = options.sfxVolume ?? 0.7;

  let context: AudioContextLike | null = null;
  let musicGain: GainNodeLike | null = null;
  let sfxGain: GainNodeLike | null = null;
  let supported = options.contextFactory
    ? true
    : hasNativeAudioContext();
  let unlocked = false;
  let disposed = false;
  let unlockPromise: Promise<boolean> | null = null;
  let preloadPromise: Promise<boolean> | null = null;
  let musicEnabled = true;
  let sfxEnabled = true;
  let desiredMusic: MusicTrack | null = null;
  let currentMusic: MusicTrack | null = null;
  let activeMusicSource: AudioBufferSourceNodeLike | null = null;
  const decoded = new Map<string, AudioBufferLike>();
  const attempted = new Set<string>();

  const decode = (
    ctx: AudioContextLike,
    data: ArrayBuffer,
  ): Promise<AudioBufferLike> => {
    if (options.decodeImpl) {
      return options.decodeImpl(ctx, data);
    }
    return ctx.decodeAudioData(data);
  };

  const applyGains = (): void => {
    try {
      if (musicGain) {
        musicGain.gain.value = musicEnabled ? musicVolume : 0;
      }
      if (sfxGain) {
        sfxGain.gain.value = sfxEnabled ? sfxVolume : 0;
      }
    } catch {
      // Ignore gain assignment failures.
    }
  };

  const setupGains = (ctx: AudioContextLike): void => {
    try {
      musicGain = ctx.createGain();
      sfxGain = ctx.createGain();
      safeConnect(musicGain, ctx.destination);
      safeConnect(sfxGain, ctx.destination);
      applyGains();
    } catch {
      musicGain = null;
      sfxGain = null;
    }
  };

  const stopMusicSource = (): void => {
    const source = activeMusicSource;
    activeMusicSource = null;
    if (!source) {
      return;
    }
    try {
      source.stop();
    } catch {
      // Already stopped or not started.
    }
    try {
      source.disconnect?.();
    } catch {
      // Ignore disconnect failures.
    }
  };

  const bufferForUrl = (url: string): AudioBufferLike | null =>
    decoded.get(url) ?? null;

  const startMusicSource = (track: MusicTrack): boolean => {
    if (
      !context ||
      !unlocked ||
      !musicEnabled ||
      currentMusic === track && activeMusicSource !== null
    ) {
      return activeMusicSource !== null;
    }
    const url = manifest.music[track];
    if (!url || !isLocalAssetUrl(url)) {
      return false;
    }
    const buffer = bufferForUrl(url);
    if (!buffer) {
      return false;
    }
    stopMusicSource();
    try {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      safeConnect(source, musicGain ?? context.destination);
      source.start(0);
      activeMusicSource = source;
      currentMusic = track;
      return true;
    } catch {
      activeMusicSource = null;
      currentMusic = null;
      return false;
    }
  };

  const preloadAssets = async (): Promise<boolean> => {
    if (!context || !unlocked || disposed) {
      return false;
    }
    if (preloadPromise) {
      return preloadPromise;
    }
    const urls = [
      ...Object.values(manifest.music),
      ...Object.values(manifest.sfx),
    ].filter((url) => isLocalAssetUrl(url));
    preloadPromise = (async () => {
      if (!fetchImpl) {
        return false;
      }
      let anyDecoded = false;
      await Promise.all(
        urls.map(async (url) => {
          if (decoded.has(url) || attempted.has(url)) {
            anyDecoded = true;
            return;
          }
          attempted.add(url);
          try {
            const response = await fetchImpl(url);
            if (!response || response.ok === false) {
              return;
            }
            const data = await response.arrayBuffer();
            if (!data || typeof context?.decodeAudioData !== 'function') {
              return;
            }
            const buffer = await decode(context, data);
            if (buffer) {
              decoded.set(url, buffer);
              anyDecoded = true;
            }
          } catch {
            // Missing/failed asset: keep silent and playable.
          }
        }),
      );
      return anyDecoded;
    })();
    try {
      return await preloadPromise;
    } catch {
      return false;
    } finally {
      preloadPromise = null;
    }
  };

  const unlock = (): Promise<boolean> => {
    if (disposed) {
      return Promise.resolve(false);
    }
    if (unlocked) {
      return Promise.resolve(true);
    }
    if (unlockPromise) {
      return unlockPromise;
    }
    unlockPromise = (async () => {
      try {
        const factory = options.contextFactory ?? defaultContextFactory;
        const ctx = factory();
        if (!ctx) {
          supported = false;
          return false;
        }
        context = ctx;
        setupGains(ctx);
        if (typeof ctx.resume === 'function') {
          await ctx.resume();
        }
        if (disposed) {
          return false;
        }
        unlocked = true;
        applyGains();
        await preloadAssets();
        if (desiredMusic && musicEnabled) {
          startMusicSource(desiredMusic);
        }
        return true;
      } catch {
        supported = false;
        unlocked = false;
        context = null;
        musicGain = null;
        sfxGain = null;
        return false;
      }
    })();
    return unlockPromise;
  };

  const playSfx = (cue: string): boolean => {
    if (!context || !unlocked || !sfxEnabled || disposed) {
      return false;
    }
    const normalized = normalizeSfxCue(cue);
    if (!normalized) {
      return false;
    }
    const url = manifest.sfx[normalized];
    if (!url || !isLocalAssetUrl(url)) {
      return false;
    }
    const buffer = bufferForUrl(url);
    if (!buffer) {
      return false;
    }
    try {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = false;
      safeConnect(source, sfxGain ?? context.destination);
      source.start(0);
      return true;
    } catch {
      return false;
    }
  };

  const playMusic = (track: MusicTrack): void => {
    if (disposed) {
      return;
    }
    desiredMusic = track;
    if (!unlocked || !musicEnabled) {
      return;
    }
    if (currentMusic === track && activeMusicSource !== null) {
      return;
    }
    startMusicSource(track);
  };

  const stopMusic = (): void => {
    desiredMusic = null;
    currentMusic = null;
    stopMusicSource();
  };

  const suspend = async (): Promise<void> => {
    stopMusicSource();
    currentMusic = null;
    if (!context || typeof context.suspend !== 'function') {
      return;
    }
    try {
      await context.suspend();
    } catch {
      // Ignore suspend failures.
    }
  };

  const handleVisibility = async (hidden: boolean): Promise<void> => {
    if (hidden) {
      await suspend();
      return;
    }
    if (!context || !unlocked || disposed) {
      return;
    }
    try {
      if (typeof context.resume === 'function') {
        await context.resume();
      }
    } catch {
      return;
    }
    if (desiredMusic && musicEnabled) {
      startMusicSource(desiredMusic);
    }
  };

  return {
    get unlocked(): boolean {
      return unlocked;
    },
    get supported(): boolean {
      return supported;
    },
    get currentMusic(): MusicTrack | null {
      return currentMusic;
    },
    get musicEnabled(): boolean {
      return musicEnabled;
    },
    get sfxEnabled(): boolean {
      return sfxEnabled;
    },
    isSupported: (): boolean => supported,
    isUnlocked: (): boolean => unlocked,
    getCurrentMusic: (): MusicTrack | null => currentMusic,
    getDecodedUrls: (): readonly string[] => [...decoded.keys()],
    unlock,
    preload: preloadAssets,
    predecode: preloadAssets,
    setMusicMuted(muted: boolean): void {
      this.setMusicEnabled(!muted);
    },
    setSfxMuted(muted: boolean): void {
      this.setSfxEnabled(!muted);
    },
    setMusicEnabled(enabled: boolean): void {
      musicEnabled = enabled;
      applyGains();
      if (!musicEnabled) {
        stopMusicSource();
        currentMusic = null;
      } else if (unlocked && desiredMusic) {
        startMusicSource(desiredMusic);
      }
    },
    setSfxEnabled(enabled: boolean): void {
      sfxEnabled = enabled;
      applyGains();
    },
    playSfx,
    playMusic,
    stopMusic,
    handleVisibility,
    handleBlur: () => handleVisibility(true),
    handleFocus: () => handleVisibility(false),
    suspend,
    destroy(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      stopMusicSource();
      desiredMusic = null;
      currentMusic = null;
      decoded.clear();
      attempted.clear();
      if (context && typeof context.close === 'function') {
        try {
          const maybePromise = context.close();
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Ignore close failures.
        }
      }
      context = null;
      musicGain = null;
      sfxGain = null;
      unlocked = false;
    },
  };
}

export interface GestureTarget {
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void;
}

/** Attach a one-shot gesture unlock listener set to the first input event. */
export function attachGestureUnlock(
  target: GestureTarget,
  audio: Pick<AudioManager, 'unlock'>,
): () => void {
  const events = ['pointerdown', 'touchstart', 'keydown', 'click'] as const;
  let removed = false;
  const cleanup = (): void => {
    if (removed) {
      return;
    }
    removed = true;
    for (const type of events) {
      target.removeEventListener(type, onGesture, true);
    }
  };
  const onGesture = (): void => {
    cleanup();
    void audio.unlock();
  };
  for (const type of events) {
    target.addEventListener(type, onGesture, { capture: true, passive: true });
  }
  return cleanup;
}

export const createAudio = createAudioManager;
export { AUDIO_MANIFEST } from './manifest';
export * from './manifest';
