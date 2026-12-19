import type { EnemyKind, Spell } from '../rules/types';

/**
 * Shared, pure GDD-derived reference copy for the Stage 5 browser UX layer.
 *
 * The HUD spell tray, Rules Ledger cards, onboarding cards/coach marks, Level
 * Select hints, and share-string formatter all read these values so copy and
 * tooltips cannot drift between views. No DOM, state, or storage imports.
 */

export const SPELL_ORDER: readonly Spell[] = ['Bolt', 'Gale', 'Swap', 'Ward'];

export interface SpellCardCopy {
  readonly spell: Spell;
  readonly name: Spell;
  readonly owner: string;
  readonly target: string;
  readonly range: string;
  readonly description: string;
  readonly effect: string;
  readonly tooltip: string;
}

export const SPELL_REFERENCE: Readonly<Record<Spell, SpellCardCopy>> = {
  Bolt: {
    spell: 'Bolt',
    name: 'Bolt',
    owner: 'All wizards',
    target: 'Any living enemy',
    range: '≤3',
    description: '1 dmg, no push',
    effect: 'Deal 1 damage to the target. No push.',
    tooltip: 'Bolt: 1 damage to any enemy within range 3. No push.',
  },
  Gale: {
    spell: 'Gale',
    name: 'Gale',
    owner: 'Gust',
    target: 'Any living enemy + N/E/S/W',
    range: '≤3',
    description: 'Push P=2 (Brute P=1)',
    effect:
      'Choose N/E/S/W, then push with budget 2 (Brute 1). Collisions deal 1 damage.',
    tooltip:
      'Gale: push an enemy within range 3 one tile N/E/S/W. Push budget 2 (Brute 1); collisions deal 1 damage.',
  },
  Swap: {
    spell: 'Swap',
    name: 'Swap',
    owner: 'Slipp',
    target: 'Any other living unit',
    range: '≤3',
    description: 'Exchange tiles, no damage',
    effect:
      'Trade places with any other living unit in range 3. No damage or hazard triggers; budgets stay with wizards.',
    tooltip:
      'Swap: trade tiles with any other living unit within range 3. No damage or hazard triggers.',
  },
  Ward: {
    spell: 'Ward',
    name: 'Ward',
    owner: 'Bram',
    target: 'Empty Floor tile',
    range: '≤3',
    description: 'One-turn wall, blocks LOS',
    effect:
      'Place a Ward wall on an empty Floor tile. Blocks movement and Spitter LOS; breaks on push for 1 damage; expires next player turn.',
    tooltip:
      'Ward: place a wall on an empty Floor tile within range 3. Blocks movement and LOS for one enemy phase.',
  },
};

export function spellCardCopy(spell: Spell): SpellCardCopy {
  return SPELL_REFERENCE[spell];
}

/** Common alias used by reference/UI consumers. */
export const SPELL_CARDS = SPELL_REFERENCE;

export const ENEMY_ORDER: readonly EnemyKind[] = ['Mite', 'Spitter', 'Brute'];

export interface EnemyCardCopy {
  readonly kind: EnemyKind;
  readonly name: EnemyKind;
  readonly hp: number;
  readonly movement: string;
  readonly attackName: string;
  readonly attack: string;
  readonly special: string;
}

export const ENEMY_REFERENCE: Readonly<Record<EnemyKind, EnemyCardCopy>> = {
  Mite: {
    kind: 'Mite',
    name: 'Mite',
    hp: 1,
    movement: 'Greedy 1 step toward the Core',
    attackName: 'Bite',
    attack: 'Bite: Core −1 if adjacent at start of action',
    special: 'Dies to any single damage or Rift.',
  },
  Spitter: {
    kind: 'Spitter',
    name: 'Spitter',
    hp: 2,
    movement: 'Stationary',
    attackName: 'Spit',
    attack: 'Spit: Core −1 along a clear orthogonal line',
    special: 'LOS blocked only by permanent Walls, Wards, and wizards.',
  },
  Brute: {
    kind: 'Brute',
    name: 'Brute',
    hp: 4,
    movement: 'Greedy 1 step toward the Core',
    attackName: 'Smash',
    attack: 'Smash: Core −2 if adjacent at start of action',
    special: 'Heavy: Gale push budget is 1 instead of 2.',
  },
};

export function enemyCardCopy(kind: EnemyKind): EnemyCardCopy {
  return ENEMY_REFERENCE[kind];
}

export const ENEMY_CARDS = ENEMY_REFERENCE;

/** One-line mechanic hints shown on Level Select diorama nodes. */
export const LEVEL_SELECT_HINTS: Readonly<Record<string, string>> = {
  L1: 'Bolt, Gale, collisions',
  L2: 'Swap, Spitter LOS, Rifts',
  L3: 'Ward shield, Brute Heavy',
  L4: 'Swap trap, Rift zone',
  L5: 'Two Spitter lanes, collision chains',
};

export function levelHint(levelId: string): string {
  return LEVEL_SELECT_HINTS[levelId] ?? '';
}

export const LEVEL_HINTS = LEVEL_SELECT_HINTS;

/** GDD §6.4 coach marks; L4–L5 intentionally have no forced marks. */
export const COACH_MARKS: Readonly<Record<string, readonly string[]>> = {
  L1: [
    'Tap Gust, then tap a blue tile to move or a spell to cast.',
    'Enemies will do exactly what the preview shows.',
    'Bolt deals 1 damage. Gale pushes.',
    'End Turn shows the exact Core damage.',
  ],
  L2: [
    "Slipp's Swap trades places with any unit within 3 tiles. Walls don't matter.",
    'Spitters shoot along a row or column unless a wall, Ward, or wizard blocks the line.',
    'Rifts destroy any enemy pushed into them, no matter how much HP it has.',
  ],
  L3: [
    "Bram's Ward is a wall for one enemy phase. It blocks Spitters and stops pushes.",
    'Brutes are Heavy: Gale moves them only 1 tile.',
    'Brutes smash the Core for 2. Do not let one stand next to it.',
  ],
  L4: [],
  L5: [],
};

export function coachMarksForLevel(levelId: string): readonly string[] {
  return COACH_MARKS[levelId] ?? [];
}

/** Level Select lock copy for locked nodes. */
export function unlockRequirement(levelId: string): string {
  const match = /^L(\d+)$/.exec(levelId);
  const index = match ? Number(match[1]) : 1;
  return `Clear L${Math.max(1, index - 1)} to unlock`;
}

export type LedgerTabId = 'basics' | 'spells' | 'enemies' | 'stars' | 'controls';

export interface LedgerEntry {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly tooltip?: string;
}

export interface LedgerTab {
  readonly id: LedgerTabId;
  readonly label: string;
  readonly entries: readonly LedgerEntry[];
}

export const LEDGER_TABS: readonly LedgerTab[] = [
  {
    id: 'basics',
    label: 'Basics',
    entries: [
      {
        id: 'board',
        title: 'Board & spell range',
        body: '5×5 board, columns A–E, rows 1–5. Manhattan distance; spells reach distance ≤3 and ignore walls, Wards, Rifts, units, and line of sight.',
      },
      {
        id: 'push',
        title: 'Push & collisions',
        body: 'Gale pushes in a chosen cardinal direction. Edge or wall, Core, Ward, and unit stop the push with 1 damage to the pushed enemy; a Rift destroys it. Colliding enemies both take 1 damage simultaneously.',
      },
      {
        id: 'ward-timing',
        title: 'Ward timing',
        body: 'A Ward lasts through the upcoming enemy phase and expires at the start of the next player turn. A Gale collision removes it and deals 1 damage to the pushed enemy.',
      },
      {
        id: 'enemy-order',
        title: 'Enemy order',
        body: 'Enemies act Brute → Spitter → Mite, top-to-bottom then left-to-right, sequentially. Mite and Brute move one greedy step or attack when adjacent at the start of their action. Spitters shoot along a clear row or column. Walls, Wards, and wizards block Spitter LOS; Rifts and other enemies do not.',
      },
      {
        id: 'forgiveness',
        title: 'Undo & Rewind',
        body: 'Undo is free and unlimited during the current Player Phase. Rewind has 2 charges per attempt and restores the start of the latest completed player turn (or the defeat turn). Neither ever reduces stars.',
      },
    ],
  },
  {
    id: 'spells',
    label: 'Spells',
    entries: SPELL_ORDER.map((spell) => {
      const copy = SPELL_REFERENCE[spell];
      return {
        id: `spell-${spell.toLowerCase()}`,
        title: copy.name,
        body: `${copy.owner} · ${copy.target} · range ${copy.range}. ${copy.effect}`,
        tooltip: copy.tooltip,
      };
    }),
  },
  {
    id: 'enemies',
    label: 'Enemies',
    entries: ENEMY_ORDER.map((kind) => {
      const copy = ENEMY_REFERENCE[kind];
      return {
        id: `enemy-${kind.toLowerCase()}`,
        title: copy.name,
        body: `HP ${copy.hp} · ${copy.movement}. ${copy.attack}. Special: ${copy.special}`,
      };
    }),
  },
  {
    id: 'stars',
    label: 'Stars',
    entries: [
      {
        id: 'star-sealed',
        title: '★ Breach Sealed',
        body: 'Defeat all enemies with Core HP above 0.',
      },
      {
        id: 'star-par',
        title: '★★ Under Par',
        body: 'Win with turn count T ≤ Par for the level.',
      },
      {
        id: 'star-flawless',
        title: '★★★ Flawless Ward',
        body: 'Win with zero Core damage (Core HP equals its starting HP).',
      },
      {
        id: 'star-forgiveness',
        title: 'Stars & forgiveness',
        body: 'Undo and Rewind never reduce stars. Best results are saved per level; 15 stars unlock the cosmetic Gilded Ward palette.',
      },
    ],
  },
  {
    id: 'controls',
    label: 'Controls',
    entries: [
      {
        id: 'touch-flow',
        title: 'Touch flow',
        body: 'Tap a wizard or squad chip to select. Tap a blue tile to move. Tap a spell, then tap a highlighted target or tile. Re-tap the spell or tap empty space to cancel.',
      },
      {
        id: 'gale-drag',
        title: 'Gale direction',
        body: 'Tap a highlighted enemy, then tap one of the four direction arrows. Optional: drag from a legal Gale target toward N/E/S/W to preview the trajectory; release to commit or drag back to the center to cancel.',
      },
      {
        id: 'bottom-bar',
        title: 'Undo, Rewind & End Turn',
        body: 'Undo reverses the last unresolved action in the current turn. Rewind has 2 charges and restores the start of the latest completed player turn (or the defeat turn). End Turn commits the exact previewed Core damage.',
      },
      {
        id: 'accessibility',
        title: 'Accessibility',
        body: 'All controls are at least 44×44 px; Gale direction arrows are 48×48 px. Color is paired with shape, text, and numeric labels. One-handed portrait layout keeps primary actions at the bottom.',
      },
      {
        id: 'help-labels',
        title: 'Help & labels',
        body: 'The ? button opens the Rules Ledger. Enable Labels in Settings to show enemy ID tags (M1, S1, B1) on the board.',
      },
    ],
  },
];

export function ledgerTab(id: LedgerTabId): LedgerTab {
  const tab = LEDGER_TABS.find((item) => item.id === id);
  if (!tab) {
    throw new Error(`Unknown ledger tab: ${id}`);
  }
  return tab;
}

export interface ShareResultInput {
  readonly levelId?: string;
  readonly level?: string | number;
  readonly levelNumber?: number;
  readonly stars: number;
  readonly turns: number;
  readonly coreHp: number;
  readonly coreMax: number;
  readonly rewinds?: number;
}

function normalizeLevelId(input: ShareResultInput): string {
  if (input.levelId !== undefined) {
    const raw = input.levelId.trim();
    if (/^L\d+$/i.test(raw)) {
      return raw.toUpperCase();
    }
    return `L${raw}`;
  }
  if (input.level !== undefined) {
    if (typeof input.level === 'number') {
      return `L${input.level}`;
    }
    const raw = input.level.trim();
    if (/^L\d+$/i.test(raw)) {
      return raw.toUpperCase();
    }
    return `L${raw}`;
  }
  if (input.levelNumber !== undefined) {
    return `L${input.levelNumber}`;
  }
  return 'L1';
}

export function starGlyphs(stars: number): string {
  const filled = Math.max(0, Math.min(3, Math.trunc(stars)));
  return '★'.repeat(filled);
}

export function starSlots(stars: number): string {
  const filled = Math.max(0, Math.min(3, Math.trunc(stars)));
  return `${'★'.repeat(filled)}${'☆'.repeat(3 - filled)}`;
}

/** Exact GDD §8 share result string. */
export function formatShareString(result: ShareResultInput): string;
export function formatShareString(
  levelId: string,
  stars: number,
  turns: number,
  coreHp: number,
  coreMax: number,
  rewinds?: number,
): string;
export function formatShareString(
  input: ShareResultInput | string,
  stars?: number,
  turns?: number,
  coreHp?: number,
  coreMax?: number,
  rewinds?: number,
): string {
  const result: ShareResultInput =
    typeof input === 'string'
      ? {
          levelId: input,
          stars: stars ?? 0,
          turns: turns ?? 0,
          coreHp: coreHp ?? 0,
          coreMax: coreMax ?? 0,
          rewinds: rewinds ?? 0,
        }
      : input;
  const levelId = normalizeLevelId(result);
  const rewindCount = result.rewinds ?? 0;
  return `WIZBREACH ${levelId} ${starGlyphs(result.stars)} ${result.turns} turns · Core ${result.coreHp}/${result.coreMax} · ${rewindCount} rewinds`;
}
