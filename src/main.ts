import './styles.css';
import { mountApp, type GameHandle } from './ui/app';

export { mountApp, mountGame } from './ui/app';
export type { GameHandle } from './ui/app';

/**
 * Composition root: mount the Stage 5 browser app (entry at Level Select)
 * into `root`. The app is side-effect free on launch and play: no network
 * requests and no storage calls.
 */
export function createGame(root: HTMLElement): GameHandle {
  return mountApp(root);
}

const app =
  typeof document !== 'undefined'
    ? document.querySelector<HTMLElement>('#app')
    : null;
if (app) {
  mountApp(app);
}
