export const SHELL_TITLE = 'WIZBREACH';
export const SHELL_PLACEHOLDER =
  'Browser shell scaffold. The deterministic tactics puzzle arrives in a later stage.';

/** Mount the static placeholder shell into the provided root element. */
export function mountShell(root: HTMLElement): void {
  const main = document.createElement('main');
  main.className = 'shell';

  const heading = document.createElement('h1');
  heading.textContent = SHELL_TITLE;

  const status = document.createElement('p');
  status.className = 'shell-status';
  status.textContent = SHELL_PLACEHOLDER;

  main.append(heading, status);
  root.replaceChildren(main);
}
