// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  createSession,
  formatElapsedTime,
} from '../../src/state/session';
import { COACH_MARKS } from '../../src/content/reference';

describe('session store (T1)', () => {
  it('starts a fresh session with only L1 unlocked and zero stars', () => {
    const session = createSession();
    expect(session.isUnlocked('L1')).toBe(true);
    expect(session.isUnlocked('L2')).toBe(false);
    expect(session.isUnlocked('L5')).toBe(false);
    expect(session.totalStars).toBe(0);
    expect(session.gildedWardUnlocked).toBe(false);
    expect(session.getBest('L1')).toEqual({
      stars: 0,
      bestTurns: null,
      bestCore: null,
    });
    expect(session.getSettings()).toEqual({
      music: true,
      sfx: true,
      haptics: true,
      reducedMotion: false,
      labels: false,
    });
  });

  it('records wins, unlocks the next level, and keeps max stars', () => {
    const session = createSession();
    session.recordWin('L1', {
      stars: 2,
      turns: 3,
      coreHp: 2,
      coreMax: 3,
      rewinds: 0,
    });
    expect(session.getBest('L1').stars).toBe(2);
    expect(session.isUnlocked('L2')).toBe(true);
    expect(session.isUnlocked('L3')).toBe(false);
    expect(session.totalStars).toBe(2);

    // Replaying with fewer stars cannot worsen records.
    session.recordWin('L1', {
      stars: 1,
      turns: 2,
      coreHp: 1,
      coreMax: 3,
      rewinds: 0,
    });
    expect(session.getBest('L1').stars).toBe(2);
    expect(session.getBest('L1').bestTurns).toBe(2);
    expect(session.totalStars).toBe(2);

    session.recordWin('L1', {
      stars: 3,
      turns: 2,
      coreHp: 3,
      coreMax: 3,
      rewinds: 0,
    });
    expect(session.getBest('L1').stars).toBe(3);
    expect(session.totalStars).toBe(3);
  });

  it('unlocks Gilded Ward only at 15 of 15 stars', () => {
    const session = createSession();
    const levelIds = ['L1', 'L2', 'L3', 'L4', 'L5'];
    for (let index = 0; index < levelIds.length; index += 1) {
      const id = levelIds[index];
      if (!id) {
        continue;
      }
      session.recordWin(id, {
        stars: index === levelIds.length - 1 ? 2 : 3,
        turns: 2,
        coreHp: 3,
        coreMax: 3,
        rewinds: 0,
      });
    }
    expect(session.totalStars).toBe(14);
    expect(session.gildedWardUnlocked).toBe(false);
    expect(session.getSnapshot().gildedWardUnlocked).toBe(false);

    session.recordWin('L5', {
      stars: 3,
      turns: 3,
      coreHp: 5,
      coreMax: 5,
      rewinds: 0,
    });
    expect(session.totalStars).toBe(15);
    expect(session.gildedWardUnlocked).toBe(true);
    expect(session.getSnapshot().gildedWardUnlocked).toBe(true);
  });

  it('updates five in-memory settings and notifies subscribers', () => {
    const session = createSession();
    const listener = vi.fn();
    const unsubscribe = session.subscribe(listener);
    expect(session.getSetting('haptics')).toBe(true);
    session.setSetting('music', false);
    expect(session.getSetting('music')).toBe(false);
    expect(session.toggleSetting('labels')).toBe(true);
    expect(session.getSetting('labels')).toBe(true);
    session.updateSettings({ reducedMotion: true, sfx: false });
    expect(session.getSettings()).toEqual({
      music: false,
      sfx: false,
      haptics: true,
      reducedMotion: true,
      labels: true,
    });
    expect(listener).toHaveBeenCalled();
    unsubscribe();
    const calls = listener.mock.calls.length;
    session.setSetting('sfx', true);
    expect(listener.mock.calls.length).toBe(calls);
  });

  it('persists seen enemy and coach flags per session', () => {
    const session = createSession();
    expect(session.hasSeenEnemy('Mite')).toBe(false);
    expect(session.markEnemySeen('Mite')).toBe(true);
    expect(session.markEnemySeen('Mite')).toBe(false);
    expect(session.hasSeenEnemy('Mite')).toBe(true);
    expect(session.hasSeenEnemy('Spitter')).toBe(false);

    const firstMarks = session.claimCoachMarks('L1');
    expect(firstMarks).toEqual(COACH_MARKS.L1);
    expect(firstMarks).toHaveLength(4);
    expect(session.hasSeenCoachMarks('L1')).toBe(true);
    expect(session.claimCoachMarks('L1')).toEqual([]);
    expect(session.hasSeenCoachMark('L1', 0)).toBe(true);
    expect(session.claimCoachMarks('L4')).toEqual([]);
    expect(session.hasSeenCoachMarks('L4')).toBe(false);

    const fresh = createSession();
    expect(fresh.hasSeenEnemy('Mite')).toBe(false);
    expect(fresh.claimCoachMarks('L1')).toHaveLength(4);
  });

  it('uses an injectable clock for session elapsed-time formatting', () => {
    let now = 1_000;
    const session = createSession({ clock: () => now });
    expect(session.getElapsedMs()).toBe(0);
    expect(session.getElapsedLabel()).toBe('00:00:00');
    now += 3_661_000;
    expect(session.getElapsedMs()).toBe(3_661_000);
    expect(session.getElapsedLabel()).toBe('01:01:01');
    expect(session.getSnapshot().elapsedLabel).toBe('01:01:01');
    expect(formatElapsedTime(0)).toBe('00:00:00');
    expect(formatElapsedTime(61_000)).toBe('00:01:01');
    expect(formatElapsedTime(86_399_000)).toBe('23:59:59');
  });

  it('seeds loaded progression, clamps unlocks, normalizes records/settings, and exposes serializable state', () => {
    const empty = createSession();
    expect(empty.getProgression()).toEqual({
      unlocked: 1,
      best: {},
      settings: {
        music: true,
        sfx: true,
        haptics: true,
        reducedMotion: false,
        labels: false,
      },
    });

    const loaded = createSession({
      progress: {
        unlocked: 99,
        best: {
          L1: { stars: 3, bestTurns: 2, bestCore: 3 },
          L2: { stars: 1, bestTurns: 4, bestCore: 1 },
          L9: { stars: 3, bestTurns: 1, bestCore: 3 },
        },
        settings: {
          music: false,
          sfx: true,
          haptics: false,
          reducedMotion: true,
          labels: true,
        },
      },
    });
    expect(loaded.isUnlocked('L1')).toBe(true);
    expect(loaded.isUnlocked('L5')).toBe(true);
    expect(loaded.totalStars).toBe(4);
    expect(loaded.gildedWardUnlocked).toBe(false);
    expect(loaded.getBest('L1')).toEqual({
      stars: 3,
      bestTurns: 2,
      bestCore: 3,
    });
    expect(loaded.getBest('L9')).toEqual({
      stars: 0,
      bestTurns: null,
      bestCore: null,
    });
    expect(loaded.getSettings()).toEqual({
      music: false,
      sfx: true,
      haptics: false,
      reducedMotion: true,
      labels: true,
    });
    expect(loaded.getProgression()).toEqual({
      unlocked: 5,
      best: {
        L1: { stars: 3, bestTurns: 2, bestCore: 3 },
        L2: { stars: 1, bestTurns: 4, bestCore: 1 },
      },
      settings: {
        music: false,
        sfx: true,
        haptics: false,
        reducedMotion: true,
        labels: true,
      },
    });

    const clampedLow = createSession({ progress: { unlocked: 0 } });
    expect(clampedLow.getProgression().unlocked).toBe(1);
    expect(clampedLow.isUnlocked('L2')).toBe(false);
    const clampedHigh = createSession({ progress: { unlocked: 2.9 } });
    expect(clampedHigh.getProgression().unlocked).toBe(2);
    expect(clampedHigh.isUnlocked('L2')).toBe(true);
    expect(clampedHigh.isUnlocked('L3')).toBe(false);

    // Best records only improve when recording a new win.
    loaded.recordWin('L1', {
      stars: 1,
      turns: 9,
      coreHp: 1,
      coreMax: 3,
      rewinds: 2,
    });
    expect(loaded.getBest('L1')).toEqual({
      stars: 3,
      bestTurns: 2,
      bestCore: 3,
    });
    loaded.recordWin('L1', {
      stars: 2,
      turns: 1,
      coreHp: 2,
      coreMax: 3,
      rewinds: 0,
    });
    expect(loaded.getBest('L1')).toEqual({
      stars: 3,
      bestTurns: 1,
      bestCore: 3,
    });
  });

  it('makes no storage calls while mutating session state', () => {
    const spies = [
      vi.spyOn(Storage.prototype, 'getItem'),
      vi.spyOn(Storage.prototype, 'setItem'),
      vi.spyOn(Storage.prototype, 'removeItem'),
      vi.spyOn(Storage.prototype, 'clear'),
    ];
    const session = createSession();
    session.recordWin('L1', {
      stars: 3,
      turns: 2,
      coreHp: 3,
      coreMax: 3,
    });
    session.toggleSetting('labels');
    session.markEnemySeen('Mite');
    session.claimCoachMarks('L1');
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
    }
    vi.restoreAllMocks();
  });
});
