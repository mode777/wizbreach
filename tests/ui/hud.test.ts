// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { levelToGameState, requireLevel } from '../../src/content/levels';
import { applyAction } from '../../src/rules/engine';
import { DIRECTION_DELTAS, parseCoord } from '../../src/rules/geometry';
import { baselineIsoLayout, tileCenter, type IsoLayout } from '../../src/render/iso';
import { buildViewModel } from '../../src/render/viewModel';
import type { GameState, Spell } from '../../src/rules/types';
import { SPELL_REFERENCE } from '../../src/content/reference';
import { mountHud, type HudHandlers } from '../../src/ui/hud';
import { makeState } from '../rules/fixtures';

const STYLES_PATH = resolve(process.cwd(), 'src/styles.css');
const ARROW_GLYPHS = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'] as const;

const L1 = requireLevel('L1');
const layout = baselineIsoLayout();

function makeHandlers(): HudHandlers {
  return {
    onSelectWizard: vi.fn(),
    onSelectSpell: vi.fn(),
    onEndTurn: vi.fn(),
    onChooseDirection: vi.fn(),
  };
}

function setup() {
  const container = document.createElement('div');
  document.body.append(container);
  const hud = mountHud(container, makeHandlers());
  return { container, hud };
}

function viewFor(
  state: GameState,
  targeting: Parameters<typeof buildViewModel>[2]['targeting'] = null,
) {
  return buildViewModel(state, L1, {
    selectedWizard: 'Gust',
    targeting,
  });
}

function assertMinimumTargets(container: HTMLElement): void {
  const buttons = [...container.querySelectorAll('button')];
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) {
    const accessibleName =
      button.getAttribute('aria-label')?.trim() ||
      button.textContent?.trim() ||
      '';
    expect(accessibleName.length).toBeGreaterThan(0);
    const minWidth = Number.parseFloat(button.style.minWidth);
    const minHeight = Number.parseFloat(button.style.minHeight);
    expect(minWidth).toBeGreaterThanOrEqual(44);
    expect(minHeight).toBeGreaterThanOrEqual(44);
    if (button.classList.contains('direction-btn')) {
      expect(Number.parseFloat(button.style.width)).toBe(48);
      expect(Number.parseFloat(button.style.height)).toBe(48);
    }
  }
}

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

function boxOf(button: HTMLButtonElement): Box {
  const centerX = Number.parseFloat(button.style.left);
  const centerY = Number.parseFloat(button.style.top);
  const width = Number.parseFloat(button.style.width);
  const height = Number.parseFloat(button.style.height);
  return {
    left: centerX - width / 2,
    right: centerX + width / 2,
    top: centerY - height / 2,
    bottom: centerY + height / 2,
  };
}

function assertDirectionButtonsDisjoint(
  buttons: readonly HTMLButtonElement[],
  boardLayout: IsoLayout,
): void {
  const boxes = buttons.map(boxOf);
  for (const box of boxes) {
    expect(box.left).toBeGreaterThanOrEqual(-1e-6);
    expect(box.top).toBeGreaterThanOrEqual(-1e-6);
    expect(box.right).toBeLessThanOrEqual(boardLayout.canvasWidth + 1e-6);
    expect(box.bottom).toBeLessThanOrEqual(boardLayout.canvasHeight + 1e-6);
  }
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      if (!a || !b) {
        continue;
      }
      const disjoint =
        a.right <= b.left + 1e-6 ||
        b.right <= a.left + 1e-6 ||
        a.bottom <= b.top + 1e-6 ||
        b.bottom <= a.top + 1e-6;
      expect(disjoint, `direction buttons ${i} and ${j} overlap`).toBe(true);
    }
  }
}

function expectedDirectionVector(
  boardLayout: IsoLayout,
  coord: { readonly x: number; readonly y: number },
  direction: keyof typeof DIRECTION_DELTAS,
): { readonly dx: number; readonly dy: number; readonly glyph: string } {
  const center = tileCenter(boardLayout, coord);
  const delta = DIRECTION_DELTAS[direction];
  const neighbor = tileCenter(boardLayout, {
    x: coord.x + delta.x,
    y: coord.y + delta.y,
  });
  const dx = neighbor.x - center.x;
  const dy = neighbor.y - center.y;
  const angle = Math.atan2(dy, dx);
  const index = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return { dx, dy, glyph: ARROW_GLYPHS[index] ?? '→' };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('HUD rendering (T4)', () => {
  it('renders the L1 top bar, Core pips, live stars, and squad pips', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container, hud } = setup();
    hud.render(viewFor(levelToGameState(L1)), layout);

    expect(container.querySelector('.hud-title')?.textContent).toBe(
      'L1 · First Spark',
    );
    expect(container.querySelector('.hud-turn')?.textContent).toBe(
      'Turn 1 / Par 2',
    );
    expect(container.querySelector('.core-number')?.textContent).toBe(
      'Core 3/3',
    );
    expect(
      container.querySelector('.core-health')?.getAttribute('aria-label'),
    ).toBe('Core health: 3 of 3');
    expect(container.querySelectorAll('.core-pip.filled')).toHaveLength(3);
    expect(
      container.querySelector('.live-stars')?.getAttribute('aria-label'),
    ).toBe('Live stars: 3 of 3 active');

    const chip = container.querySelector<HTMLButtonElement>(
      'button.squad-chip[data-wizard="Gust"]',
    );
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toContain('Gust');
    expect(chip?.querySelector('[data-pip="move"]')?.textContent).toBe('●');
    expect(chip?.querySelector('[data-pip="cast"]')?.textContent).toBe('●');
    expect(chip?.getAttribute('aria-label')).toContain('Move available');
    expect(chip?.getAttribute('aria-label')).toContain('Cast available');
    assertMinimumTargets(container);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('renders dimmed/disabled spell semantics and accessible tooltips', () => {
    const state = levelToGameState(L1);
    const { container, hud } = setup();
    hud.render(viewFor(state), layout);

    for (const spell of ['Bolt', 'Gale']) {
      const button = container.querySelector<HTMLButtonElement>(
        `[data-spell="${spell}"]`,
      );
      expect(button).not.toBeNull();
      expect(button?.disabled).toBe(false);
      expect(button?.getAttribute('aria-disabled')).toBe('false');
      expect(button?.getAttribute('title')?.length).toBeGreaterThan(0);
      expect(button?.getAttribute('aria-label')).toContain('available');
    }

    const cast = applyAction(state, {
      type: 'bolt',
      wizard: 'Gust',
      target: 'M1',
    });
    expect(cast.ok).toBe(true);
    if (!cast.ok) {
      return;
    }
    hud.render(viewFor(cast.state), layout);
    for (const spell of ['Bolt', 'Gale']) {
      const button = container.querySelector<HTMLButtonElement>(
        `[data-spell="${spell}"]`,
      );
      expect(button?.disabled).toBe(true);
      expect(button?.getAttribute('aria-disabled')).toBe('true');
      expect(button?.classList.contains('is-disabled')).toBe(true);
      expect(button?.getAttribute('aria-label')).toContain('unavailable');
    }
    expect(container.querySelector('.end-turn-btn')?.textContent).toBe(
      'End Turn · Core −0 (Safe)',
    );
    assertMinimumTargets(container);
  });

  it('renders the ordered intent list and predicted End Turn damage', () => {
    const { container, hud } = setup();
    hud.render(viewFor(levelToGameState(L1)), layout);

    const items = [...container.querySelectorAll('.intent-list li')].map(
      (item) => item.textContent,
    );
    expect(items).toEqual([
      '1. M3 MOVE → C3',
      '2. M2 MOVE → C2',
      '3. M1 SMASH Core −1',
    ]);
    expect(container.querySelector('.preview-total')?.textContent).toBe(
      'Total: Core −1',
    );
    const endTurn = container.querySelector<HTMLButtonElement>('.end-turn-btn');
    expect(endTurn?.textContent).toBe('End Turn · Core −1');
    expect(endTurn?.getAttribute('aria-label')).toBe(
      'End Turn, Core minus 1',
    );
    expect(endTurn?.classList.contains('is-lethal')).toBe(false);
  });

  it('renders lethal End Turn styling from preview', () => {
    const lethal = makeState({
      wizards: [{ name: 'Gust', tile: 'C1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D1' }],
      core: 'E1',
      coreHp: 1,
    });
    const { container, hud } = setup();
    hud.render(viewFor(lethal), layout);
    const endTurn = container.querySelector<HTMLButtonElement>('.end-turn-btn');
    expect(endTurn?.textContent).toBe('End Turn · Core −1 (Lethal)');
    expect(endTurn?.classList.contains('is-lethal')).toBe(true);
    expect(endTurn?.getAttribute('aria-label')).toBe(
      'End Turn, Core minus 1, lethal',
    );
  });

  it('renders 48 px Gale direction controls anchored to the target', () => {
    const { container, hud } = setup();
    hud.render(
      viewFor(levelToGameState(L1), {
        kind: 'gale-direction',
        wizard: 'Gust',
        targetId: 'M2',
      }),
      layout,
    );
    const buttons = [
      ...container.querySelectorAll<HTMLButtonElement>('.direction-btn'),
    ];
    expect(buttons).toHaveLength(4);
    const labels = buttons.map((button) =>
      button.getAttribute('aria-label'),
    );
    expect(labels).toEqual([
      'Push North (N)',
      'Push East (E)',
      'Push South (S)',
      'Push West (W)',
    ]);
    for (const button of buttons) {
      expect(button.style.width).toBe('48px');
      expect(button.style.height).toBe('48px');
      expect(button.disabled).toBe(false);
    }
    assertMinimumTargets(container);
    assertDirectionButtonsDisjoint(buttons, layout);

    // Each arrow's offset and glyph follow the isometric projection.
    const targetCoord = parseCoord('B2');
    const targetCenter = tileCenter(layout, targetCoord);
    for (const button of buttons) {
      const direction = button.dataset
        .direction as keyof typeof DIRECTION_DELTAS;
      const expected = expectedDirectionVector(
        layout,
        targetCoord,
        direction,
      );
      const centerX = Number.parseFloat(button.style.left);
      const centerY = Number.parseFloat(button.style.top);
      const dot =
        (centerX - targetCenter.x) * expected.dx +
        (centerY - targetCenter.y) * expected.dy;
      expect(dot).toBeGreaterThan(0);
      expect(button.textContent?.startsWith(expected.glyph)).toBe(true);
    }
  });

  it('keeps direction buttons disjoint and in-bounds near board edges', () => {
    for (const corner of ['A1', 'A5', 'E5', 'E1']) {
      document.body.replaceChildren();
      const state = makeState({
        wizards: [{ name: 'Gust', tile: 'C3' }],
        enemies: [{ id: 'M1', kind: 'Mite', tile: corner }],
        core: 'D5',
      });
      const { container, hud } = setup();
      hud.render(
        viewFor(state, {
          kind: 'gale-direction',
          wizard: 'Gust',
          targetId: 'M1',
        }),
        layout,
      );
      const buttons = [
        ...container.querySelectorAll<HTMLButtonElement>('.direction-btn'),
      ];
      expect(buttons).toHaveLength(4);
      assertDirectionButtonsDisjoint(buttons, layout);

      const targetCoord = parseCoord(corner);
      const targetCenter = tileCenter(layout, targetCoord);
      for (const button of buttons) {
        const direction = button.dataset
          .direction as keyof typeof DIRECTION_DELTAS;
        const expected = expectedDirectionVector(
          layout,
          targetCoord,
          direction,
        );
        const centerX = Number.parseFloat(button.style.left);
        const centerY = Number.parseFloat(button.style.top);
        const dot =
          (centerX - targetCenter.x) * expected.dx +
          (centerY - targetCenter.y) * expected.dy;
        expect(dot).toBeGreaterThan(0);
      }
    }
  });

  it('renders victory stars and stats with terminal lock', () => {
    const state = levelToGameState(L1);
    const bolt = applyAction(state, {
      type: 'bolt',
      wizard: 'Gust',
      target: 'M1',
    });
    if (!bolt.ok) {
      throw new Error('Bolt should be legal');
    }
    const end = applyAction(bolt.state, { type: 'endTurn' });
    if (!end.ok) {
      throw new Error('End Turn should be legal');
    }
    const gale = applyAction(end.state, {
      type: 'gale',
      wizard: 'Gust',
      target: 'M2',
      direction: 'N',
    });
    if (!gale.ok) {
      throw new Error('Gale should be legal');
    }
    const { container, hud } = setup();
    hud.render(viewFor(gale.state), layout);

    const card = container.querySelector('.victory-card');
    expect(card?.hasAttribute('hidden')).toBe(false);
    expect(card?.textContent).toContain('Victory');
    expect(card?.textContent).toContain('★★★');
    expect(card?.textContent).toContain('3 / 3 stars');
    expect(card?.textContent).toContain('Turn 2 / Par 2');
    expect(card?.textContent).toContain('Core 3/3');
    expect(
      card?.querySelector('.victory-stars')?.getAttribute('aria-label'),
    ).toBe('3 of 3 stars');
    expect(container.querySelector('.game')?.classList.contains('is-terminal')).toBe(
      true,
    );
    const buttons = [...container.querySelectorAll('button')];
    for (const button of buttons) {
      expect(button.disabled).toBe(true);
    }
    assertMinimumTargets(container);
  });

  it('keeps the 360x640 layout free of horizontal overflow and HUD overlap', () => {
    const css = readFileSync(STYLES_PATH, 'utf8');
    expect(css).toMatch(/\*\s*\{[^}]*box-sizing:\s*border-box/s);
    expect(css).toMatch(/body\s*\{[^}]*overflow-x:\s*hidden/s);
    expect(css).toMatch(
      /\.game\s*\{[^}]*width:\s*100%[^}]*max-width:\s*420px/s,
    );
    expect(css).toMatch(
      /\.game\s*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column/s,
    );
    expect(css).toMatch(/\.squad-strip\s*\{[^}]*flex-wrap:\s*wrap/s);
    expect(css).toMatch(
      /\.spell-tray\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s,
    );
    expect(css).toMatch(/\.board-stage\s*\{[^}]*position:\s*relative/s);
    expect(css).toMatch(
      /\.direction-overlay\s*\{[^}]*position:\s*absolute[^}]*inset:\s*0/s,
    );

    const { container, hud } = setup();
    hud.render(viewFor(levelToGameState(L1)), layout);
    const game = container.querySelector('.game');
    const children = [...(game?.children ?? [])];
    expect(children.map((child) => child.className)).toEqual([
      'hud-top',
      'board-panel',
      'hud-controls',
    ]);
    expect(layout.boardWidth).toBeLessThanOrEqual(360 - 24);
    expect(layout.boardWidth).toBeGreaterThanOrEqual(360 * 0.92);
    const directionOverlay = container.querySelector('.direction-overlay');
    expect(
      directionOverlay?.parentElement?.classList.contains('board-stage'),
    ).toBe(true);
  });

  it('emits no console.error while rendering states', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { hud } = setup();
    const state = levelToGameState(L1);
    hud.render(viewFor(state), layout);
    hud.render(
      viewFor(state, { kind: 'bolt', wizard: 'Gust' }),
      layout,
    );
    hud.render(
      viewFor(state, {
        kind: 'gale-direction',
        wizard: 'Gust',
        targetId: 'M2',
      }),
      layout,
    );
    expect(errorSpy).not.toHaveBeenCalled();
  });
});

describe('HUD Stage 5 full layer (T5)', () => {
  function setupWithHandlers(handlers: HudHandlers) {
    const container = document.createElement('div');
    document.body.append(container);
    const hud = mountHud(container, handlers);
    return { container, hud };
  }

  function viewForLevel(
    levelId: string,
    wizard: string,
    state = levelToGameState(requireLevel(levelId)),
  ) {
    return buildViewModel(state, requireLevel(levelId), {
      selectedWizard: wizard,
      targeting: null,
    });
  }

  it('renders Help/Pause controls, Undo/Rewind inert guards, and accessible names', () => {
    const handlers: HudHandlers = {
      onSelectWizard: vi.fn(),
      onSelectSpell: vi.fn(),
      onEndTurn: vi.fn(),
      onChooseDirection: vi.fn(),
      onHelp: vi.fn(),
      onPause: vi.fn(),
      onUndo: vi.fn(),
      onRewind: vi.fn(),
    };
    const { container, hud } = setupWithHandlers(handlers);
    hud.render(viewFor(levelToGameState(L1)), layout);

    const help = container.querySelector<HTMLButtonElement>('.hud-help-btn');
    const pause = container.querySelector<HTMLButtonElement>('.hud-pause-btn');
    expect(help?.textContent).toBe('?');
    expect(help?.getAttribute('aria-label')).toBe('Rules Ledger');
    expect(pause?.textContent).toContain('Pause');
    expect(pause?.getAttribute('aria-label')).toContain('Pause');
    expect(help?.disabled).toBe(false);
    expect(pause?.disabled).toBe(false);
    help?.click();
    pause?.click();
    expect(handlers.onHelp).toHaveBeenCalledTimes(1);
    expect(handlers.onPause).toHaveBeenCalledTimes(1);

    const bottom = [...container.querySelectorAll('.bottom-bar button')];
    expect(bottom.map((button) => button.textContent)).toEqual([
      'Undo',
      'Rewind 2',
      'End Turn · Core −1',
    ]);
    const undo = container.querySelector<HTMLButtonElement>('.undo-btn');
    const rewind = container.querySelector<HTMLButtonElement>('.rewind-btn');
    for (const button of [undo, rewind]) {
      expect(button?.disabled).toBe(true);
      expect(button?.getAttribute('aria-disabled')).toBe('true');
      expect(button?.classList.contains('is-disabled')).toBe(true);
      expect(Number.parseFloat(button?.style.minWidth ?? '0')).toBeGreaterThanOrEqual(44);
      expect(Number.parseFloat(button?.style.minHeight ?? '0')).toBeGreaterThanOrEqual(44);
    }
    undo?.click();
    rewind?.click();
    expect(handlers.onUndo).not.toHaveBeenCalled();
    expect(handlers.onRewind).not.toHaveBeenCalled();
    expect(container.querySelector('.bottom-bar')).not.toBeNull();
    assertMinimumTargets(container);
  });

  it('renders enabled Undo/Rewind from view-model availability and dispatches handlers', () => {
    const handlers: HudHandlers = {
      onSelectWizard: vi.fn(),
      onSelectSpell: vi.fn(),
      onEndTurn: vi.fn(),
      onChooseDirection: vi.fn(),
      onUndo: vi.fn(),
      onRewind: vi.fn(),
    };
    const { container, hud } = setupWithHandlers(handlers);
    const active = buildViewModel(levelToGameState(L1), L1, {
      selectedWizard: 'Gust',
      targeting: null,
      undoAvailable: true,
      undoDepth: 2,
      rewindAvailable: true,
      rewindCharges: 1,
      rewindsUsed: 1,
    });
    hud.render(active, layout);
    const undo = container.querySelector<HTMLButtonElement>('.undo-btn');
    const rewind = container.querySelector<HTMLButtonElement>('.rewind-btn');
    expect(undo?.disabled).toBe(false);
    expect(undo?.getAttribute('aria-disabled')).toBe('false');
    expect(undo?.classList.contains('is-disabled')).toBe(false);
    expect(undo?.getAttribute('aria-label')).toBe('Undo last action');
    expect(rewind?.disabled).toBe(false);
    expect(rewind?.getAttribute('aria-disabled')).toBe('false');
    expect(rewind?.classList.contains('is-disabled')).toBe(false);
    expect(rewind?.textContent).toBe('Rewind 1');
    expect(rewind?.getAttribute('aria-label')).toContain('Rewind 1');
    expect(rewind?.getAttribute('aria-label')).toContain('restore the previous turn');
    undo?.click();
    rewind?.click();
    expect(handlers.onUndo).toHaveBeenCalledTimes(1);
    expect(handlers.onRewind).toHaveBeenCalledTimes(1);
    assertMinimumTargets(container);

    const spent = buildViewModel(levelToGameState(L1), L1, {
      selectedWizard: 'Gust',
      targeting: null,
      undoAvailable: false,
      rewindAvailable: false,
      rewindCharges: 0,
      rewindsUsed: 2,
    });
    hud.render(spent, layout);
    const undoOff = container.querySelector<HTMLButtonElement>('.undo-btn');
    const rewindOff = container.querySelector<HTMLButtonElement>('.rewind-btn');
    expect(undoOff?.disabled).toBe(true);
    expect(undoOff?.getAttribute('aria-label')).toContain(
      'No actions to undo this turn.',
    );
    expect(rewindOff?.disabled).toBe(true);
    expect(rewindOff?.textContent).toBe('Rewind 0');
    expect(rewindOff?.getAttribute('aria-label')).toContain(
      'No Rewind charges remaining.',
    );
    undoOff?.click();
    rewindOff?.click();
    expect(handlers.onUndo).toHaveBeenCalledTimes(1);
    expect(handlers.onRewind).toHaveBeenCalledTimes(1);
  });

  it('renders only the current squad strip', () => {
    const l1 = setupWithHandlers(makeHandlers());
    l1.hud.render(viewForLevel('L1', 'Gust'), layout);
    expect(l1.container.querySelectorAll('.squad-chip')).toHaveLength(1);
    expect(
      l1.container.querySelector('.squad-chip[data-wizard="Slipp"]'),
    ).toBeNull();
    document.body.replaceChildren();

    const l2 = setupWithHandlers(makeHandlers());
    l2.hud.render(viewForLevel('L2', 'Gust'), layout);
    expect(
      [...l2.container.querySelectorAll<HTMLButtonElement>('.squad-chip')].map(
        (chip) => chip.dataset.wizard,
      ),
    ).toEqual(['Gust', 'Slipp']);
    document.body.replaceChildren();

    const l3 = setupWithHandlers(makeHandlers());
    const state = levelToGameState(requireLevel('L3'));
    const view = buildViewModel(state, requireLevel('L3'), {
      selectedWizard: 'Slipp',
      targeting: { kind: 'swap', wizard: 'Slipp' },
    });
    l3.hud.render(view, layout);
    expect(
      [...l3.container.querySelectorAll<HTMLButtonElement>('.squad-chip')].map(
        (chip) => chip.dataset.wizard,
      ),
    ).toEqual(['Gust', 'Slipp', 'Bram']);
  });

  it('renders all four spell cards with shared one-line tooltips and disabled reasons', () => {
    const expectedByWizard: Readonly<Record<string, readonly Spell[]>> = {
      Gust: ['Bolt', 'Gale'],
      Slipp: ['Bolt', 'Swap'],
      Bram: ['Bolt', 'Ward'],
    };
    const seen = new Set<Spell>();
    for (const [levelId, wizard] of [
      ['L1', 'Gust'],
      ['L2', 'Slipp'],
      ['L3', 'Bram'],
    ] as const) {
      document.body.replaceChildren();
      const { container, hud } = setupWithHandlers(makeHandlers());
      hud.render(viewForLevel(levelId, wizard), layout);
      const cards = [
        ...container.querySelectorAll<HTMLButtonElement>('.spell-card'),
      ];
      expect(cards.map((card) => card.dataset.spell)).toEqual(
        expectedByWizard[wizard],
      );
      for (const card of cards) {
        const name = card.dataset.spell as Spell;
        seen.add(name);
        expect(card.getAttribute('title')).toBe(SPELL_REFERENCE[name].tooltip);
        expect(card.querySelector('.spell-tooltip')?.textContent).toBe(
          SPELL_REFERENCE[name].tooltip,
        );
        expect(card.getAttribute('aria-label')).toContain(
          SPELL_REFERENCE[name].description,
        );
      }
      assertMinimumTargets(container);
    }
    expect([...seen].sort()).toEqual(['Bolt', 'Gale', 'Swap', 'Ward']);

    // Cast Slipp's Swap and confirm visible disabled reason.
    document.body.replaceChildren();
    const state = levelToGameState(requireLevel('L2'));
    const swapped = applyAction(state, {
      type: 'swap',
      wizard: 'Slipp',
      target: 'S1',
    });
    expect(swapped.ok).toBe(true);
    if (!swapped.ok) {
      return;
    }
    const { container, hud } = setupWithHandlers(makeHandlers());
    hud.render(
      buildViewModel(swapped.state, requireLevel('L2'), {
        selectedWizard: 'Slipp',
        targeting: null,
      }),
      layout,
    );
    const swap = container.querySelector<HTMLButtonElement>(
      '[data-spell="Swap"]',
    );
    expect(swap?.disabled).toBe(true);
    expect(swap?.querySelector('.spell-reason')?.textContent).toBe(
      'Already cast this turn.',
    );
    expect(swap?.querySelector('.spell-reason')?.hasAttribute('hidden')).toBe(
      false,
    );
  });

  it('toggles the collapsible preview drawer handle and keeps exact labels', () => {
    const { container, hud } = setup();
    hud.render(viewFor(levelToGameState(L1)), layout);
    const handle = container.querySelector<HTMLButtonElement>(
      '.preview-drawer-handle',
    );
    const body = container.querySelector('.preview-drawer-body');
    expect(handle?.getAttribute('aria-expanded')).toBe('false');
    expect(body?.hasAttribute('hidden')).toBe(true);
    expect(
      Number.parseFloat(handle?.style.minWidth ?? '0'),
    ).toBeGreaterThanOrEqual(44);
    handle?.click();
    expect(handle?.getAttribute('aria-expanded')).toBe('true');
    expect(body?.hasAttribute('hidden')).toBe(false);
    expect(handle?.textContent).toContain('▴');
    handle?.click();
    expect(body?.hasAttribute('hidden')).toBe(true);
    expect(handle?.textContent).toContain('▾');

    const spitState = makeState({
      wizards: [{ name: 'Gust', tile: 'C3' }],
      enemies: [
        { id: 'S1', kind: 'Spitter', tile: 'E5' },
        { id: 'S2', kind: 'Spitter', tile: 'A2' },
      ],
      core: 'E1',
    });
    hud.render(
      buildViewModel(spitState, L1, {
        selectedWizard: 'Gust',
        targeting: null,
      }),
      layout,
    );
    expect(
      [...container.querySelectorAll('.intent-list li')].map(
        (item) => item.textContent,
      ),
    ).toEqual(['1. S1 SPIT Core −1', '2. S2 BLOCKED']);
    expect(container.querySelector('.preview-total')?.textContent).toBe(
      'Total: Core −1',
    );

    const stuckState = makeState({
      wizards: [{ name: 'Gust', tile: 'A1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'C2' }],
      walls: ['D2', 'C1'],
      core: 'E1',
    });
    hud.render(
      buildViewModel(stuckState, L1, {
        selectedWizard: 'Gust',
        targeting: null,
      }),
      layout,
    );
    expect(
      [...container.querySelectorAll('.intent-list li')].map(
        (item) => item.textContent,
      ),
    ).toEqual(['1. M1 STUCK']);
    expect(container.querySelector('.preview-total')?.textContent).toBe(
      'Total: Core −0',
    );
    expect(container.querySelector('.end-turn-btn')?.textContent).toBe(
      'End Turn · Core −0 (Safe)',
    );
  });

  it('marks safe and lethal End Turn states with exact labels', () => {
    const { container, hud } = setup();
    const state = levelToGameState(L1);
    const cast = applyAction(state, {
      type: 'bolt',
      wizard: 'Gust',
      target: 'M1',
    });
    if (!cast.ok) {
      throw new Error('Bolt should be legal');
    }
    hud.render(viewFor(cast.state), layout);
    const safe = container.querySelector<HTMLButtonElement>('.end-turn-btn');
    expect(safe?.textContent).toBe('End Turn · Core −0 (Safe)');
    expect(safe?.classList.contains('is-safe')).toBe(true);
    expect(safe?.classList.contains('is-lethal')).toBe(false);

    const lethal = makeState({
      wizards: [{ name: 'Gust', tile: 'C1' }],
      enemies: [{ id: 'M1', kind: 'Mite', tile: 'D1' }],
      core: 'E1',
      coreHp: 1,
    });
    hud.render(viewFor(lethal), layout);
    const risky = container.querySelector<HTMLButtonElement>('.end-turn-btn');
    expect(risky?.textContent).toBe('End Turn · Core −1 (Lethal)');
    expect(risky?.classList.contains('is-lethal')).toBe(true);
    expect(risky?.getAttribute('aria-label')).toBe(
      'End Turn, Core minus 1, lethal',
    );
  });

  it('disables every control on terminal HUD views', () => {
    const { container, hud } = setup();
    const state = levelToGameState(L1);
    const bolt = applyAction(state, {
      type: 'bolt',
      wizard: 'Gust',
      target: 'M1',
    });
    if (!bolt.ok) {
      throw new Error('Bolt');
    }
    const end = applyAction(bolt.state, { type: 'endTurn' });
    if (!end.ok) {
      throw new Error('End');
    }
    const gale = applyAction(end.state, {
      type: 'gale',
      wizard: 'Gust',
      target: 'M2',
      direction: 'N',
    });
    if (!gale.ok) {
      throw new Error('Gale');
    }
    hud.render(viewFor(gale.state), layout);
    for (const button of container.querySelectorAll<HTMLButtonElement>('button')) {
      expect(button.disabled).toBe(true);
    }
    assertMinimumTargets(container);
  });
});
