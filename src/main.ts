import './styles.css';
import { mountShell } from './shell';

const root = document.querySelector<HTMLElement>('#app');
if (root) {
  mountShell(root);
}
