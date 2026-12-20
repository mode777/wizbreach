/**
 * Dialog focus management: move focus into an overlay, trap Tab/Shift+Tab,
 * close on Escape, and restore focus to the invoking control.
 */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function isElementVisible(element: HTMLElement): boolean {
  if (element.hidden) {
    return false;
  }
  if (element.getAttribute('aria-hidden') === 'true') {
    return false;
  }
  if (element.hasAttribute('disabled')) {
    return false;
  }
  if (element.closest('[hidden]')) {
    return false;
  }
  return true;
}

export function getFocusableElements(root: HTMLElement): HTMLElement[] {
  const nodes = [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
  return nodes.filter(isElementVisible);
}

export interface FocusTrapOptions {
  readonly doc?: Document;
  readonly onEscape?: () => void;
  readonly initialFocus?: HTMLElement | null;
  readonly returnFocusTo?: HTMLElement | null;
  readonly restoreFocus?: boolean;
}

export interface FocusTrapHandle {
  readonly active: boolean;
  activate(): void;
  release(): void;
  destroy(): void;
}

export function createFocusTrap(
  root: HTMLElement,
  options: FocusTrapOptions = {},
): FocusTrapHandle {
  const doc = options.doc ?? root.ownerDocument;
  let active = false;
  let previousFocus: HTMLElement | null = null;

  const focusInitial = (): void => {
    const explicit = options.initialFocus;
    if (explicit && explicit.isConnected) {
      explicit.focus();
      return;
    }
    const focusables = getFocusableElements(root);
    const first = focusables[0];
    if (first) {
      first.focus();
      return;
    }
    if (!root.hasAttribute('tabindex')) {
      root.setAttribute('tabindex', '-1');
    }
    root.focus();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!active) {
      return;
    }
    if (event.key === 'Escape' || event.key === 'Esc') {
      if (options.onEscape) {
        event.preventDefault();
        event.stopPropagation();
        options.onEscape();
      }
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const focusables = getFocusableElements(root);
    if (focusables.length === 0) {
      event.preventDefault();
      focusInitial();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const activeElement = doc.activeElement;
    if (event.shiftKey) {
      if (
        activeElement === first ||
        !(activeElement instanceof HTMLElement) ||
        !root.contains(activeElement)
      ) {
        event.preventDefault();
        last?.focus();
      }
    } else if (
      activeElement === last ||
      !(activeElement instanceof HTMLElement) ||
      !root.contains(activeElement)
    ) {
      event.preventDefault();
      first?.focus();
    }
  };

  const activate = (): void => {
    if (active) {
      return;
    }
    active = true;
    const activeElement = doc.activeElement;
    previousFocus =
      options.returnFocusTo ??
      (activeElement instanceof HTMLElement && !root.contains(activeElement)
        ? activeElement
        : null);
    doc.addEventListener('keydown', onKeyDown, false);
    focusInitial();
  };

  const release = (): void => {
    if (!active) {
      return;
    }
    active = false;
    doc.removeEventListener('keydown', onKeyDown, false);
    const target = options.returnFocusTo ?? previousFocus;
    previousFocus = null;
    if (
      options.restoreFocus !== false &&
      target &&
      target.isConnected &&
      target !== doc.body
    ) {
      target.focus();
    }
  };

  return {
    get active(): boolean {
      return active;
    },
    activate,
    release,
    destroy: release,
  };
}

/** Activate a focus trap and return its cleanup function. */
export function activateFocusTrap(
  root: HTMLElement,
  options: FocusTrapOptions = {},
): () => void {
  const trap = createFocusTrap(root, options);
  trap.activate();
  return () => trap.release();
}
