/**
 * Optional haptics helpers (GDD §9.2).
 *
 * 10 ms light tap on unit select / valid cast; 25 ms double pulse on Core
 * damage. Disabled while Reduced Motion or best-effort battery-saver is
 * active. Unsupported vibration APIs are treated as unavailable, never as an
 * error, and remembered toggle values are always respected.
 */

export const HAPTIC_SELECT_MS = 10;
export const HAPTIC_CAST_MS = 10;
export const HAPTIC_CORE_PULSE_MS = 25;
export const HAPTIC_CORE_GAP_MS = 50;

export const HAPTIC_PATTERNS = {
  select: HAPTIC_SELECT_MS,
  cast: HAPTIC_CAST_MS,
  coreDamage: Object.freeze([
    HAPTIC_CORE_PULSE_MS,
    HAPTIC_CORE_GAP_MS,
    HAPTIC_CORE_PULSE_MS,
  ]),
} as const;

export type HapticCue = 'select' | 'cast' | 'coreDamage';
export type HapticCueInput =
  | HapticCue
  | 'uiSelect'
  | 'valid-cast'
  | 'core-damage'
  | 'coreHit';

export type VibrationAdapter = (
  pattern: number | readonly number[],
) => unknown;

export interface HapticsOptions {
  readonly vibrate?: VibrationAdapter | null;
  readonly supported?: boolean;
  readonly isEnabled?: () => boolean;
  readonly isReducedMotion?: () => boolean;
  readonly isBatterySaver?: () => boolean;
}

export interface HapticsManager {
  isAvailable(): boolean;
  isSuppressed(): boolean;
  isEnabled(): boolean;
  canEmit(): boolean;
  emit(cue: HapticCueInput): boolean;
  patternFor(cue: HapticCueInput): number | readonly number[];
}

export function normalizeHapticCue(cue: HapticCueInput): HapticCue {
  switch (cue) {
    case 'select':
    case 'uiSelect':
      return 'select';
    case 'cast':
    case 'valid-cast':
      return 'cast';
    case 'coreDamage':
    case 'core-damage':
    case 'coreHit':
      return 'coreDamage';
  }
}

export type HapticManager = HapticsManager;
export const HAPTIC_CORE_DAMAGE_PATTERN = HAPTIC_PATTERNS.coreDamage;
export const HAPTIC_CORE_DAMAGE_MS = HAPTIC_CORE_PULSE_MS;
export const createHapticManager = createHaptics;

export function hapticPatternFor(
  cue: HapticCueInput,
): number | readonly number[] {
  return HAPTIC_PATTERNS[normalizeHapticCue(cue)];
}

function resolveVibrate(options: HapticsOptions): VibrationAdapter | null {
  if (options.vibrate === null) {
    return null;
  }
  if (typeof options.vibrate === 'function') {
    return options.vibrate;
  }
  if (options.supported === false) {
    return null;
  }
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return null;
  }
  return (pattern) => {
    try {
      return navigator.vibrate(pattern as VibratePattern);
    } catch {
      return false;
    }
  };
}

export function createHaptics(options: HapticsOptions = {}): HapticsManager {
  const vibrate = resolveVibrate(options);
  const available =
    options.supported === false ? false : vibrate !== null;
  const enabled = options.isEnabled ?? (() => true);
  const reducedMotion = options.isReducedMotion ?? (() => false);
  const batterySaver = options.isBatterySaver ?? (() => false);

  const isSuppressed = (): boolean => {
    try {
      return reducedMotion() === true || batterySaver() === true;
    } catch {
      return true;
    }
  };

  const isEnabled = (): boolean => {
    try {
      return enabled() !== false;
    } catch {
      return false;
    }
  };

  const canEmit = (): boolean =>
    available && isEnabled() && !isSuppressed();

  return {
    isAvailable: (): boolean => available,
    isSuppressed,
    isEnabled,
    canEmit,
    patternFor: hapticPatternFor,
    emit(cue: HapticCueInput): boolean {
      if (!canEmit() || !vibrate) {
        return false;
      }
      try {
        const result = vibrate(hapticPatternFor(cue));
        return result !== false;
      } catch {
        return false;
      }
    },
  };
}
