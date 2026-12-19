import './styles.css';
import { requireLevel } from './content/levels';
import { renderBoard } from './render/board';
import {
  baselineIsoLayout,
  createIsoLayout,
  pickTileFromClient,
  type IsoLayout,
} from './render/iso';
import { createGameStore, type GameStore } from './state/store';
import { createController, type GameController } from './ui/controller';
import { mountHud, type HudView } from './ui/hud';
import type { Direction } from './rules/types';

export interface GameHandle {
  readonly controller: GameController;
  readonly store: GameStore;
  readonly hud: HudView;
  readonly canvas: HTMLCanvasElement;
  getLayout(): IsoLayout;
  render(): void;
  destroy(): void;
}

/**
 * Mount the minimal playable L1 slice into `root`: plain Canvas2D board,
 * tap/controller state machine, and DOM HUD. No network or storage APIs.
 */
export function mountGame(root: HTMLElement): GameHandle {
  const store = createGameStore(requireLevel('L1'));
  const controller = createController({ store });
  const hud = mountHud(root, {
    onSelectWizard: (wizard) => {
      controller.selectWizard(wizard);
    },
    onSelectSpell: (spell) => {
      controller.selectSpell(spell);
    },
    onEndTurn: () => {
      controller.endTurn();
    },
    onChooseDirection: (direction: Direction) => {
      controller.chooseDirection(direction);
    },
  });
  const canvas = hud.canvas;
  let layout = baselineIsoLayout();

  const measureLayout = (): IsoLayout => {
    const measured = canvas.clientWidth;
    if (Number.isFinite(measured) && measured > 0) {
      return createIsoLayout(measured);
    }
    return baselineIsoLayout();
  };

  const render = (): void => {
    layout = measureLayout();
    const view = controller.getViewModel();
    hud.render(view, layout);
    renderBoard(canvas, layout, view);
  };

  const handleCanvasClick = (event: MouseEvent): void => {
    const rect = canvas.getBoundingClientRect();
    const coord = pickTileFromClient(
      layout,
      event.clientX,
      event.clientY,
      rect,
    );
    if (coord) {
      controller.tapTile(coord);
    }
  };

  canvas.addEventListener('click', handleCanvasClick);
  const unsubscribe = controller.subscribe(render);
  render();

  return {
    controller,
    store,
    hud,
    canvas,
    getLayout: () => layout,
    render,
    destroy: () => {
      unsubscribe();
      canvas.removeEventListener('click', handleCanvasClick);
      hud.destroy();
    },
  };
}

const app =
  typeof document !== 'undefined'
    ? document.querySelector<HTMLElement>('#app')
    : null;
if (app) {
  mountGame(app);
}
