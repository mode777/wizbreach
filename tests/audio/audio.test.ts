// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUDIO_MANIFEST,
  MUSIC_TRACKS,
  SFX_CUES,
  attachGestureUnlock,
  createAudioManager,
  isLocalAssetUrl,
  listAudioAssetUrls,
  type AudioBufferLike,
  type AudioBufferSourceNodeLike,
  type AudioContextLike,
  type AudioManager,
  type FetchResponseLike,
  type GainNodeLike,
} from '../../src/audio/audio';
import { mountApp } from '../../src/ui/app';
import { installFakeCanvas } from '../helpers/canvas';

class FakeGain implements GainNodeLike {
  readonly gain = { value: 1 };
  readonly connected: unknown[] = [];
  connect(destination: unknown): unknown {
    this.connected.push(destination);
    return destination;
  }
  disconnect(): void {
    // no-op
  }
}

class FakeSource implements AudioBufferSourceNodeLike {
  buffer: AudioBufferLike | null = null;
  loop = false;
  started = false;
  startWhen: number | null = null;
  stopped = false;
  disconnected = false;
  readonly connected: unknown[] = [];
  onended: (() => void) | null = null;
  connect(destination: unknown): unknown {
    this.connected.push(destination);
    return destination;
  }
  disconnect(): void {
    this.disconnected = true;
  }
  start(when?: number): void {
    this.started = true;
    this.startWhen = when ?? 0;
  }
  stop(): void {
    this.stopped = true;
  }
}

class FakeAudioContext implements AudioContextLike {
  state = 'suspended';
  readonly destination = { kind: 'destination' };
  readonly gains: FakeGain[] = [];
  readonly sources: FakeSource[] = [];
  readonly resumeCalls: number[] = [];
  readonly suspendCalls: number[] = [];
  readonly closeCalls: number[] = [];
  resumeImpl: () => Promise<void> = async () => {
    this.state = 'running';
  };
  suspendImpl: () => Promise<void> = async () => {
    this.state = 'suspended';
  };

  createGain(): GainNodeLike {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }

  createBufferSource(): AudioBufferSourceNodeLike {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }

  async decodeAudioData(): Promise<AudioBufferLike> {
    return { duration: 0.01 };
  }

  resume(): Promise<void> {
    this.resumeCalls.push(Date.now());
    return this.resumeImpl();
  }

  suspend(): Promise<void> {
    this.suspendCalls.push(Date.now());
    return this.suspendImpl();
  }

  close(): Promise<void> {
    this.closeCalls.push(Date.now());
    this.state = 'closed';
    return Promise.resolve();
  }

  get musicGain(): FakeGain {
    return this.gains[0] as FakeGain;
  }

  get sfxGain(): FakeGain {
    return this.gains[1] as FakeGain;
  }
}

function makeFetchMock(onUrl?: (url: string) => void) {
  return vi.fn(async (url: string): Promise<FetchResponseLike> => {
    onUrl?.(url);
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(16),
    };
  });
}

let audio: AudioManager | null = null;
let detach: (() => void) | null = null;

afterEach(() => {
  detach?.();
  detach = null;
  audio?.destroy();
  audio = null;
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ALL_URLS = listAudioAssetUrls();

async function makeUnlocked(options: {
  context?: FakeAudioContext;
  fetchImpl?: ReturnType<typeof makeFetchMock> | null;
  decodeImpl?: (context: AudioContextLike, data: ArrayBuffer) => Promise<AudioBufferLike>;
} = {}) {
  const context = options.context ?? new FakeAudioContext();
  const fetchImpl = options.fetchImpl === undefined ? makeFetchMock() : options.fetchImpl;
  const decodeImpl =
    options.decodeImpl ??
    vi.fn(async () => ({ duration: 0.1 }));
  const contextFactory = vi.fn(() => context);
  audio = createAudioManager({
    contextFactory,
    fetchImpl: fetchImpl ?? null,
    decodeImpl,
  });
  const unlocked = await audio.unlock();
  return { context, fetchImpl, decodeImpl, contextFactory, unlocked };
}

describe('audio manager (T3)', () => {
  it('unlocks a single context on the first gesture, pre-decodes local assets, and stays silent before gesture', async () => {
    const context = new FakeAudioContext();
    const fetchImpl = makeFetchMock();
    const decodeImpl = vi.fn(async () => ({ duration: 0.1 }));
    const contextFactory = vi.fn(() => context);
    audio = createAudioManager({
      contextFactory,
      fetchImpl,
      decodeImpl,
    });

    audio.playMusic('menu');
    expect(audio.playSfx('move')).toBe(false);
    expect(audio.currentMusic).toBeNull();
    expect(contextFactory).not.toHaveBeenCalled();
    expect(context.sources).toHaveLength(0);
    expect(fetchImpl).not.toHaveBeenCalled();

    detach = attachGestureUnlock(document, audio);
    document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    // Attach only starts the unlock promise on the first gesture.
    const unlocked = await audio.unlock();
    expect(unlocked).toBe(true);
    expect(audio.unlocked).toBe(true);
    expect(contextFactory).toHaveBeenCalledTimes(1);
    expect(context.resumeCalls.length).toBeGreaterThanOrEqual(1);

    const fetchedUrls = fetchImpl.mock.calls.map(([url]) => String(url));
    expect(new Set(fetchedUrls)).toEqual(new Set(ALL_URLS));
    for (const url of fetchedUrls) {
      expect(isLocalAssetUrl(url)).toBe(true);
      expect(url).not.toMatch(/^https?:\/\//);
      expect(url.startsWith('data:')).toBe(false);
    }
    expect(decodeImpl).toHaveBeenCalledTimes(ALL_URLS.length);
    expect(new Set(audio.getDecodedUrls())).toEqual(new Set(ALL_URLS));

    // The pending menu track starts after unlock/pre-decode.
    expect(audio.currentMusic).toBe('menu');
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0]?.loop).toBe(true);
    expect(context.sources[0]?.buffer).not.toBeNull();

    // Later gestures reuse the same context.
    document.dispatchEvent(new Event('keydown', { bubbles: true }));
    await audio.unlock();
    expect(contextFactory).toHaveBeenCalledTimes(1);
  });

  it('switches menu/gameplay music, dispatches required SFX cues, and mutes music/SFX independently', async () => {
    const { context, unlocked } = await makeUnlocked();
    expect(unlocked).toBe(true);
    expect(context.sources).toHaveLength(0);

    audio?.playMusic('menu');
    expect(audio?.currentMusic).toBe('menu');
    const menuSource = context.sources[0];
    expect(menuSource?.loop).toBe(true);
    audio?.playMusic('gameplay');
    expect(audio?.currentMusic).toBe('gameplay');
    expect(menuSource?.stopped).toBe(true);
    const gameplaySource = context.sources[1];
    expect(gameplaySource?.loop).toBe(true);
    expect(context.musicGain.gain.value).toBeGreaterThan(0);
    expect(context.sfxGain.gain.value).toBeGreaterThan(0);

    // Music mute is independent from SFX.
    audio?.setMusicEnabled(false);
    expect(context.musicGain.gain.value).toBe(0);
    expect(context.sfxGain.gain.value).toBeGreaterThan(0);
    expect(gameplaySource?.stopped).toBe(true);
    expect(audio?.playSfx('move')).toBe(true);

    // SFX mute is independent from music.
    audio?.setMusicEnabled(true);
    expect(context.musicGain.gain.value).toBeGreaterThan(0);
    expect(audio?.currentMusic).toBe('gameplay');
    audio?.setSfxEnabled(false);
    expect(context.sfxGain.gain.value).toBe(0);
    const sourcesBefore = context.sources.length;
    expect(audio?.playSfx('bolt')).toBe(false);
    expect(context.sources.length).toBe(sourcesBefore);
    expect(audio?.setSfxMuted).toBeTypeOf('function');
    audio?.setMusicMuted(true);
    expect(audio?.musicEnabled).toBe(false);
    audio?.setMusicMuted(false);
    audio?.setSfxMuted(false);
    expect(audio?.sfxEnabled).toBe(true);

    // All required cues resolve and create a non-looping source.
    for (const cue of SFX_CUES) {
      const before = context.sources.length;
      expect(audio?.playSfx(cue), cue).toBe(true);
      const source = context.sources[context.sources.length - 1];
      expect(context.sources.length).toBe(before + 1);
      expect(source?.loop).toBe(false);
      expect(source?.started).toBe(true);
    }
    expect(audio?.playSfx('select')).toBe(true);
    expect(audio?.playSfx('ward')).toBe(true);
    expect(audio?.playSfx('not-a-cue')).toBe(false);
  });

  it('stops and suspends on blur/hidden and resumes on focus/visible', async () => {
    const { context, unlocked } = await makeUnlocked();
    expect(unlocked).toBe(true);
    audio?.playMusic('menu');
    const source = context.sources[0];
    expect(source?.started).toBe(true);

    await audio?.handleBlur();
    expect(source?.stopped).toBe(true);
    expect(context.suspendCalls.length).toBe(1);
    expect(audio?.currentMusic).toBeNull();

    await audio?.handleFocus();
    expect(context.resumeCalls.length).toBeGreaterThanOrEqual(2);
    expect(audio?.currentMusic).toBe('menu');
    const restarted = context.sources[context.sources.length - 1];
    expect(restarted).not.toBe(source);
    expect(restarted?.started).toBe(true);

    const restartedSource = restarted;
    await audio?.handleVisibility(true);
    expect(restartedSource?.stopped).toBe(true);
    expect(context.suspendCalls.length).toBe(2);
  });

  it('falls back silently for missing, throwing, and rejected audio APIs', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const missingFactory = vi.fn(() => null);
    audio = createAudioManager({
      contextFactory: missingFactory,
      fetchImpl: makeFetchMock(),
    });
    expect(await audio.unlock()).toBe(false);
    expect(audio.supported).toBe(false);
    audio.playMusic('menu');
    expect(audio.playSfx('move')).toBe(false);
    expect(audio.currentMusic).toBeNull();

    audio.destroy();
    audio = createAudioManager({
      contextFactory: () => {
        throw new Error('no audio');
      },
      fetchImpl: makeFetchMock(),
    });
    expect(await audio.unlock()).toBe(false);
    expect(audio.playSfx('bolt')).toBe(false);

    audio.destroy();
    const rejecting = new FakeAudioContext();
    rejecting.resumeImpl = async () => {
      throw new Error('resume rejected');
    };
    audio = createAudioManager({
      contextFactory: () => rejecting,
      fetchImpl: makeFetchMock(),
    });
    expect(await audio.unlock()).toBe(false);
    expect(audio.playSfx('bolt')).toBe(false);
    audio.playMusic('gameplay');

    audio.destroy();
    const decodeFailing = new FakeAudioContext();
    audio = createAudioManager({
      contextFactory: () => decodeFailing,
      fetchImpl: vi.fn(async () => {
        throw new Error('offline');
      }),
    });
    expect(await audio.unlock()).toBe(true);
    expect(audio.playSfx('bolt')).toBe(false);
    audio.playMusic('menu');
    expect(audio.currentMusic).toBeNull();

    audio.destroy();
    const decodeReject = new FakeAudioContext();
    audio = createAudioManager({
      contextFactory: () => decodeReject,
      fetchImpl: makeFetchMock(),
      decodeImpl: async () => {
        throw new Error('bad wav');
      },
    });
    expect(await audio.unlock()).toBe(true);
    expect(audio.playSfx('move')).toBe(false);
    expect(audio.playSfx('bolt')).toBe(false);

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('plays the quip SFX cue when a level-start quip is shown in the app', async () => {
    const context = new FakeAudioContext();
    audio = createAudioManager({
      contextFactory: () => context,
      fetchImpl: makeFetchMock(),
      decodeImpl: async () => ({ duration: 0.1 }),
    });
    expect(await audio.unlock()).toBe(true);
    const playSfx = vi.spyOn(audio, 'playSfx');
    const fakeCanvas = installFakeCanvas();
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    const app = mountApp(root, { audio });
    try {
      expect(app.startLevel('L1')).toBe(true);
      expect(root.querySelector('.quip-bubble')).not.toBeNull();
      expect(playSfx.mock.calls).toContainEqual(['quip']);
    } finally {
      app.destroy();
      fakeCanvas.restore();
      document.body.replaceChildren();
    }
  });

  it('keeps the manifest to local same-origin URLs only', () => {
    expect(MUSIC_TRACKS).toEqual(['menu', 'gameplay']);
    expect(SFX_CUES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(ALL_URLS).size).toBe(ALL_URLS.length);
    for (const url of ALL_URLS) {
      expect(isLocalAssetUrl(url), url).toBe(true);
      expect(url).not.toMatch(/^https?:\/\//);
      expect(url.startsWith('//')).toBe(false);
      expect(url.startsWith('data:')).toBe(false);
    }
    expect(Object.keys(AUDIO_MANIFEST.music).sort()).toEqual([
      'gameplay',
      'menu',
    ]);
  });
});
