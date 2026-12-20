// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createBatterySaverMonitor,
  createReducedMotionPreference,
  isBatterySaverActive,
  isReducedMotionPreferred,
  type BatteryLike,
  type MediaQueryChangeEvent,
  type MediaQueryListLike,
} from '../../src/a11y/preferences';
import {
  HAPTIC_CAST_MS,
  HAPTIC_CORE_DAMAGE_PATTERN,
  HAPTIC_SELECT_MS,
  createHaptics,
  hapticPatternFor,
} from '../../src/a11y/haptics';
import { loadSave } from '../../src/state/persist';
import { mountApp, type GameHandle } from '../../src/ui/app';
import { installFakeCanvas } from '../helpers/canvas';

function createMatchMediaStub(initial: boolean) {
  let current = initial;
  const listeners = new Set<(event: MediaQueryChangeEvent) => void>();
  const list: MediaQueryListLike = {
    get matches() {
      return current;
    },
    addEventListener: (_type, listener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type, listener) => {
      listeners.delete(listener);
    },
    addListener: (listener) => {
      listeners.add(listener);
    },
    removeListener: (listener) => {
      listeners.delete(listener);
    },
  };
  const fn = vi.fn(() => list);
  return {
    fn,
    list,
    set(value: boolean) {
      current = value;
      for (const listener of [...listeners]) {
        listener({ matches: current });
      }
    },
    listenerCount: () => listeners.size,
  };
}

function createBatteryStub(initial: {
  charging: boolean;
  level: number;
}) {
  const state = { ...initial };
  const listeners = new Map<string, Set<() => void>>();
  const battery: BatteryLike = {
    get charging() {
      return state.charging;
    },
    get level() {
      return state.level;
    },
    addEventListener: (type, listener) => {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type, listener) => {
      listeners.get(type)?.delete(listener);
    },
  };
  return {
    battery,
    set(next: { charging: boolean; level: number }) {
      state.charging = next.charging;
      state.level = next.level;
      for (const listener of [...(listeners.get('chargingchange') ?? [])]) {
        listener();
      }
      for (const listener of [...(listeners.get('levelchange') ?? [])]) {
        listener();
      }
    },
  };
}

async function flushAsync(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

let handle: GameHandle | null = null;
let fake: ReturnType<typeof installFakeCanvas> | null = null;
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  window.localStorage.clear();
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  handle?.destroy();
  handle = null;
  fake?.restore();
  fake = null;
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('reduced-motion preference (T4)', () => {
  it('tracks prefers-reduced-motion changes and fails closed when unsupported', () => {
    const media = createMatchMediaStub(false);
    const preference = createReducedMotionPreference({ matchMedia: media.fn });
    expect(media.fn).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    expect(preference.matches()).toBe(false);
    const listener = vi.fn();
    const unsubscribe = preference.subscribe(listener);
    media.set(true);
    expect(preference.matches()).toBe(true);
    expect(listener).toHaveBeenCalledWith(true);
    media.set(false);
    expect(preference.matches()).toBe(false);
    expect(listener).toHaveBeenCalledWith(false);
    unsubscribe();
    media.set(true);
    expect(listener).toHaveBeenCalledTimes(2);
    preference.destroy();
    expect(media.listenerCount()).toBe(0);

    expect(isReducedMotionPreferred({ matchMedia: null })).toBe(false);
    expect(
      isReducedMotionPreferred({
        matchMedia: () => {
          throw new Error('unsupported');
        },
      }),
    ).toBe(false);
    const broken = createReducedMotionPreference({
      matchMedia: () => {
        throw new Error('unsupported');
      },
    });
    expect(broken.matches()).toBe(false);
    broken.destroy();
  });

  it('auto-enables Reduced Motion on load and media-query change, persists it, and retains haptics toggle', async () => {
    const media = createMatchMediaStub(true);
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    fake = installFakeCanvas();
    handle = mountApp(root, { matchMedia: media.fn });

    expect(handle.session.getSetting('reducedMotion')).toBe(true);
    expect(handle.session.getSetting('haptics')).toBe(true);
    expect(loadSave().settings.reducedMotion).toBe(true);
    expect(handle.root.classList.contains('is-reduced-motion')).toBe(true);

    handle.destroy();
    handle = null;
    fake.restore();
    fake = null;
    document.body.replaceChildren();
    window.localStorage.clear();

    const idleMedia = createMatchMediaStub(false);
    const vibrate = vi.fn(() => true);
    fake = installFakeCanvas();
    const root2 = document.createElement('div');
    root2.id = 'app';
    document.body.append(root2);
    handle = mountApp(root2, {
      matchMedia: idleMedia.fn,
      hapticsOptions: { vibrate },
    });
    expect(handle.session.getSetting('reducedMotion')).toBe(false);
    idleMedia.set(true);
    expect(handle.session.getSetting('reducedMotion')).toBe(true);
    expect(loadSave().settings.reducedMotion).toBe(true);
    expect(handle.session.getSetting('haptics')).toBe(true);
    expect(handle.haptics.emit('select')).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
  });
});

describe('battery-saver best-effort preference (T4)', () => {
  it('detects discharging low battery and updates on battery events', async () => {
    const stub = createBatteryStub({ charging: false, level: 0.15 });
    const monitor = createBatterySaverMonitor({
      navigator: { getBattery: vi.fn(async () => stub.battery) },
    });
    expect(monitor.isSupported()).toBe(true);
    expect(await monitor.refresh()).toBe(true);
    expect(monitor.isActive()).toBe(true);
    const listener = vi.fn();
    monitor.subscribe(listener);

    stub.set({ charging: true, level: 0.15 });
    expect(monitor.isActive()).toBe(false);
    expect(listener).toHaveBeenLastCalledWith(false);

    stub.set({ charging: false, level: 0.9 });
    expect(monitor.isActive()).toBe(false);

    stub.set({ charging: false, level: 0.1 });
    expect(monitor.isActive()).toBe(true);
    expect(listener).toHaveBeenLastCalledWith(true);
    monitor.destroy();

    expect(isBatterySaverActive({ charging: false, level: 0.2 })).toBe(true);
    expect(isBatterySaverActive({ charging: true, level: 0.1 })).toBe(false);
    expect(isBatterySaverActive({ charging: false, level: 0.5 })).toBe(false);
  });

  it('treats unsupported, throwing, or rejected battery APIs as unavailable, not battery-saving', async () => {
    expect(isBatterySaverActive(null)).toBe(false);
    const unsupported = createBatterySaverMonitor({ navigator: {} });
    expect(unsupported.isSupported()).toBe(false);
    expect(await unsupported.refresh()).toBe(false);
    expect(unsupported.isActive()).toBe(false);

    const rejecting = createBatterySaverMonitor({
      navigator: {
        getBattery: vi.fn(async () => {
          throw new Error('denied');
        }),
      },
    });
    expect(await rejecting.refresh()).toBe(false);
    expect(rejecting.isActive()).toBe(false);

    const throwing = createBatterySaverMonitor({
      navigator: {
        getBattery: () => {
          throw new Error('sync failure');
        },
      },
    });
    expect(await throwing.refresh()).toBe(false);
    expect(throwing.isActive()).toBe(false);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});

describe('haptics (T4)', () => {
  it('emits 10 ms select/cast taps and a 25 ms double pulse for Core damage', () => {
    const vibrate = vi.fn(() => true);
    const haptics = createHaptics({ vibrate });
    expect(haptics.isAvailable()).toBe(true);
    expect(haptics.canEmit()).toBe(true);
    expect(haptics.emit('select')).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_SELECT_MS);
    expect(vibrate).toHaveBeenLastCalledWith(10);
    expect(haptics.emit('cast')).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_CAST_MS);
    expect(haptics.emit('coreDamage')).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith([25, 50, 25]);
    expect(HAPTIC_CORE_DAMAGE_PATTERN.filter((ms) => ms === 25)).toHaveLength(
      2,
    );
    expect(hapticPatternFor('core-damage')).toEqual([25, 50, 25]);
    expect(hapticPatternFor('valid-cast')).toBe(10);
  });

  it('suppresses haptics under Reduced Motion, battery-saver, off toggle, and unsupported APIs', () => {
    const vibrate = vi.fn(() => true);
    let reduced = false;
    let battery = false;
    let enabled = true;
    const haptics = createHaptics({
      vibrate,
      isEnabled: () => enabled,
      isReducedMotion: () => reduced,
      isBatterySaver: () => battery,
    });

    reduced = true;
    expect(haptics.isSuppressed()).toBe(true);
    expect(haptics.emit('select')).toBe(false);
    reduced = false;

    battery = true;
    expect(haptics.isSuppressed()).toBe(true);
    expect(haptics.emit('coreDamage')).toBe(false);
    battery = false;

    enabled = false;
    expect(haptics.canEmit()).toBe(false);
    expect(haptics.emit('select')).toBe(false);
    enabled = true;

    expect(haptics.emit('select')).toBe(true);
    expect(vibrate).toHaveBeenCalledTimes(1);

    const unsupported = createHaptics({ vibrate: null });
    expect(unsupported.isAvailable()).toBe(false);
    expect(unsupported.emit('select')).toBe(false);
    const throwing = createHaptics({
      vibrate: () => {
        throw new Error('vibrate failed');
      },
    });
    expect(throwing.emit('select')).toBe(false);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('keeps the stored haptics toggle while battery-saver suppresses emission', async () => {
    const stub = createBatteryStub({ charging: false, level: 0.1 });
    const vibrate = vi.fn(() => true);
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    fake = installFakeCanvas();
    const media = createMatchMediaStub(false);
    handle = mountApp(root, {
      matchMedia: media.fn,
      batteryNavigator: { getBattery: vi.fn(async () => stub.battery) },
      hapticsOptions: { vibrate },
    });
    await flushAsync();
    expect(handle.session.getSetting('haptics')).toBe(true);
    expect(handle.haptics.emit('select')).toBe(false);
    expect(handle.haptics.isSuppressed()).toBe(true);
    expect(vibrate).not.toHaveBeenCalled();

    handle.root.querySelector<HTMLButtonElement>('.ls-settings-btn')?.click();
    const hapticsToggle = handle.root.querySelector<HTMLButtonElement>(
      '[data-setting="haptics"]',
    );
    expect(hapticsToggle?.disabled).toBe(true);
    expect(hapticsToggle?.getAttribute('aria-label')).toContain('battery saver');
    expect(hapticsToggle?.getAttribute('aria-describedby')).toContain(
      'setting-hint-haptics',
    );
    expect(
      handle.root.querySelector('#setting-hint-haptics')?.textContent,
    ).toContain('battery saver');
    expect(handle.session.getSetting('haptics')).toBe(true);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
