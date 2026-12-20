import menuUrl from './assets/menu.wav?url';
import gameplayUrl from './assets/gameplay.wav?url';
import uiTapUrl from './assets/ui-tap.wav?url';
import uiSelectUrl from './assets/ui-select.wav?url';
import moveUrl from './assets/move.wav?url';
import boltUrl from './assets/bolt.wav?url';
import galeUrl from './assets/gale.wav?url';
import riftUrl from './assets/rift.wav?url';
import swapUrl from './assets/swap.wav?url';
import wardRaiseUrl from './assets/ward-raise.wav?url';
import wardBreakUrl from './assets/ward-break.wav?url';
import coreHitUrl from './assets/core-hit.wav?url';
import enemyMoveUrl from './assets/enemy-move.wav?url';
import enemyBlockedUrl from './assets/enemy-blocked.wav?url';
import victoryUrl from './assets/victory.wav?url';
import defeatUrl from './assets/defeat.wav?url';
import quipUrl from './assets/quip.wav?url';

/**
 * Local audio asset manifest.
 *
 * Every URL comes from Vite's local asset pipeline (`?url`), so the build
 * emits same-origin hashed files with the configured base path and never
 * references third-party hosts. No runtime dependency is added.
 */

export const AUDIO_MANIFEST = {
  music: {
    menu: menuUrl,
    gameplay: gameplayUrl,
  },
  sfx: {
    uiTap: uiTapUrl,
    uiSelect: uiSelectUrl,
    move: moveUrl,
    bolt: boltUrl,
    gale: galeUrl,
    rift: riftUrl,
    swap: swapUrl,
    wardRaise: wardRaiseUrl,
    wardBreak: wardBreakUrl,
    coreHit: coreHitUrl,
    enemyMove: enemyMoveUrl,
    enemyBlocked: enemyBlockedUrl,
    victory: victoryUrl,
    defeat: defeatUrl,
    quip: quipUrl,
  },
} as const;

export type MusicTrack = keyof typeof AUDIO_MANIFEST.music;
export type SfxCue = keyof typeof AUDIO_MANIFEST.sfx;

export interface AudioManifest {
  readonly music: Readonly<Record<string, string>>;
  readonly sfx: Readonly<Record<string, string>>;
}

export const MUSIC_TRACKS: readonly MusicTrack[] = [
  'menu',
  'gameplay',
] as const;

export const SFX_CUES: readonly SfxCue[] = [
  'uiTap',
  'uiSelect',
  'move',
  'bolt',
  'gale',
  'rift',
  'swap',
  'wardRaise',
  'wardBreak',
  'coreHit',
  'enemyMove',
  'enemyBlocked',
  'victory',
  'defeat',
  'quip',
] as const;

export function listAudioAssetUrls(
  manifest: AudioManifest = AUDIO_MANIFEST,
): string[] {
  return [...Object.values(manifest.music), ...Object.values(manifest.sfx)];
}

export function isLocalAssetUrl(url: string): boolean {
  if (typeof url !== 'string' || url.trim() === '') {
    return false;
  }
  const trimmed = url.trim();
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return false;
  }
  return true;
}
