/**
 * Accessibility preference adapters.
 *
 * Wraps `matchMedia` / `navigator.getBattery` behind small injectable
 * interfaces so reduced-motion and battery-saver detection can be unit-tested
 * and always fail closed (preference off / not saving battery) when an API is
 * missing, throws, or rejects.
 */

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
export const BATTERY_SAVER_MAX_LEVEL = 0.2;

export interface MediaQueryChangeEvent {
  readonly matches: boolean;
}

export interface MediaQueryListLike {
  readonly matches: boolean;
  addEventListener?: (
    type: 'change',
    listener: (event: MediaQueryChangeEvent) => void,
  ) => void;
  removeEventListener?: (
    type: 'change',
    listener: (event: MediaQueryChangeEvent) => void,
  ) => void;
  addListener?: (listener: (event: MediaQueryChangeEvent) => void) => void;
  removeListener?: (listener: (event: MediaQueryChangeEvent) => void) => void;
}

export type MatchMediaLike = (query: string) => MediaQueryListLike;

export interface MediaSourceLike {
  readonly matchMedia?: MatchMediaLike;
}

export interface ReducedMotionPreferenceOptions {
  readonly matchMedia?: MatchMediaLike | null;
  readonly win?: MediaSourceLike | null;
}

export interface ReducedMotionPreference {
  matches(): boolean;
  subscribe(listener: (matches: boolean) => void): () => void;
  destroy(): void;
}

function resolveMatchMedia(
  options: ReducedMotionPreferenceOptions,
): MatchMediaLike | null {
  if (options.matchMedia === null) {
    return null;
  }
  if (typeof options.matchMedia === 'function') {
    return options.matchMedia;
  }
  if (options.win === null) {
    return null;
  }
  const win =
    options.win ??
    (typeof window !== 'undefined'
      ? (window as unknown as MediaSourceLike)
      : undefined);
  if (win && typeof win.matchMedia === 'function') {
    return win.matchMedia.bind(win);
  }
  return null;
}

/** Query the media preference once, returning false if unsupported/throwing. */
export function isReducedMotionPreferred(
  options: ReducedMotionPreferenceOptions = {},
): boolean {
  const matchMedia = resolveMatchMedia(options);
  if (!matchMedia) {
    return false;
  }
  try {
    return matchMedia(REDUCED_MOTION_QUERY).matches === true;
  } catch {
    return false;
  }
}

export function createReducedMotionPreference(
  options: ReducedMotionPreferenceOptions = {},
): ReducedMotionPreference {
  const matchMedia = resolveMatchMedia(options);
  let queryList: MediaQueryListLike | null = null;
  let current = false;
  if (matchMedia) {
    try {
      queryList = matchMedia(REDUCED_MOTION_QUERY);
      current = queryList.matches === true;
    } catch {
      queryList = null;
      current = false;
    }
  }

  const listeners = new Set<(matches: boolean) => void>();
  let attached = false;

  const handleChange = (event: MediaQueryChangeEvent): void => {
    const next = event.matches === true;
    if (next === current) {
      return;
    }
    current = next;
    for (const listener of [...listeners]) {
      listener(current);
    }
  };

  const attach = (): void => {
    if (attached || !queryList) {
      return;
    }
    attached = true;
    try {
      if (typeof queryList.addEventListener === 'function') {
        queryList.addEventListener('change', handleChange);
      } else if (typeof queryList.addListener === 'function') {
        queryList.addListener(handleChange);
      }
    } catch {
      attached = false;
    }
  };

  return {
    matches: (): boolean => current,
    subscribe(listener: (matches: boolean) => void): () => void {
      listeners.add(listener);
      attach();
      return () => {
        listeners.delete(listener);
      };
    },
    destroy: (): void => {
      if (!queryList || !attached) {
        listeners.clear();
        return;
      }
      attached = false;
      try {
        if (typeof queryList.removeEventListener === 'function') {
          queryList.removeEventListener('change', handleChange);
        } else if (typeof queryList.removeListener === 'function') {
          queryList.removeListener(handleChange);
        }
      } catch {
        // Ignore teardown failures from partially implemented mocks.
      }
      listeners.clear();
    },
  };
}

export interface BatteryLike {
  readonly charging?: boolean;
  readonly level?: number;
  readonly chargingTime?: number;
  readonly dischargingTime?: number;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface BatteryNavigatorLike {
  getBattery?: () => Promise<BatteryLike> | BatteryLike;
}

export interface BatterySaverMonitorOptions {
  readonly navigator?: BatteryNavigatorLike | null;
}

export interface BatterySaverMonitor {
  isActive(): boolean;
  isSupported(): boolean;
  subscribe(listener: (active: boolean) => void): () => void;
  refresh(): Promise<boolean>;
  destroy(): void;
}

/** Best-effort battery-saver heuristic: discharging at <= 20% charge. */
export function isBatterySaverActive(
  battery: BatteryLike | null | undefined,
): boolean {
  if (!battery || typeof battery !== 'object') {
    return false;
  }
  const charging = battery.charging;
  const level = battery.level;
  if (typeof charging !== 'boolean' || typeof level !== 'number') {
    return false;
  }
  if (!Number.isFinite(level)) {
    return false;
  }
  return charging === false && level <= BATTERY_SAVER_MAX_LEVEL;
}

function resolveNavigator(
  options: BatterySaverMonitorOptions,
): BatteryNavigatorLike | null {
  if (options.navigator === null) {
    return null;
  }
  if (options.navigator) {
    return options.navigator;
  }
  if (typeof navigator === 'undefined') {
    return null;
  }
  return navigator as unknown as BatteryNavigatorLike;
}

export function createBatterySaverMonitor(
  options: BatterySaverMonitorOptions = {},
): BatterySaverMonitor {
  const nav = resolveNavigator(options);
  const supported = typeof nav?.getBattery === 'function';
  let battery: BatteryLike | null = null;
  let active = false;
  let destroyed = false;
  let inFlight: Promise<boolean> | null = null;
  const listeners = new Set<(active: boolean) => void>();

  const emit = (): void => {
    for (const listener of [...listeners]) {
      listener(active);
    }
  };

  const updateFromBattery = (): void => {
    const next = isBatterySaverActive(battery);
    if (next !== active) {
      active = next;
      emit();
    }
  };

  const onBatteryChange = (): void => {
    updateFromBattery();
  };

  const attachBattery = (next: BatteryLike): void => {
    battery = next;
    try {
      if (typeof next.addEventListener === 'function') {
        next.addEventListener('chargingchange', onBatteryChange);
        next.addEventListener('levelchange', onBatteryChange);
      }
    } catch {
      // Treat partially implemented battery objects as best-effort.
    }
  };

  const refresh = (): Promise<boolean> => {
    if (destroyed || !supported || !nav || typeof nav.getBattery !== 'function') {
      active = false;
      return Promise.resolve(false);
    }
    if (inFlight) {
      return inFlight;
    }
    const finish = (value: BatteryLike | null): boolean => {
      if (destroyed) {
        return active;
      }
      if (value) {
        attachBattery(value);
      } else {
        battery = null;
      }
      updateFromBattery();
      return active;
    };
    let result: Promise<BatteryLike | null>;
    try {
      result = Promise.resolve(nav.getBattery()).catch(() => null);
    } catch {
      result = Promise.resolve(null);
    }
    inFlight = result
      .then((value) => finish(value))
      .catch(() => finish(null))
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };

  return {
    isActive: (): boolean => active,
    isSupported: (): boolean => supported,
    subscribe(listener: (active: boolean) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh,
    destroy: (): void => {
      destroyed = true;
      listeners.clear();
      if (battery) {
        try {
          if (typeof battery.removeEventListener === 'function') {
            battery.removeEventListener('chargingchange', onBatteryChange);
            battery.removeEventListener('levelchange', onBatteryChange);
          }
        } catch {
          // Ignore teardown failures.
        }
      }
      battery = null;
    },
  };
}

/** Alias used by consumers/tests. */
export const createReducedMotion = createReducedMotionPreference;
export const prefersReducedMotion = isReducedMotionPreferred;
export const createA11yPreferences = (options: {
  readonly reducedMotion?: ReducedMotionPreferenceOptions;
  readonly battery?: BatterySaverMonitorOptions;
} = {}): {
  readonly reducedMotion: ReducedMotionPreference;
  readonly battery: BatterySaverMonitor;
} => ({
  reducedMotion: createReducedMotionPreference(options.reducedMotion),
  battery: createBatterySaverMonitor(options.battery),
});
