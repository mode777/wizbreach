/** Small DOM helpers shared by the Stage 5 UI views. */

export const MIN_TARGET_SIZE = 44;

export function makeElement<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const element = doc.createElement(tag);
  if (className) {
    element.className = className;
  }
  return element;
}

export function applyMinTarget(
  element: HTMLElement,
  size = MIN_TARGET_SIZE,
): void {
  element.style.minWidth = `${size}px`;
  element.style.minHeight = `${size}px`;
}

export function makeButton(
  doc: Document,
  label: string,
  className?: string,
  onClick?: () => void,
): HTMLButtonElement {
  const button = makeElement(doc, 'button', className);
  button.type = 'button';
  button.textContent = label;
  applyMinTarget(button);
  if (onClick) {
    button.addEventListener('click', onClick);
  }
  return button;
}

export function setDisabled(button: HTMLButtonElement, disabled: boolean): void {
  button.disabled = disabled;
  button.setAttribute('aria-disabled', String(disabled));
  button.classList.toggle('is-disabled', disabled);
}
