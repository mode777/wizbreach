import { createFocusTrap } from '../a11y/focus';
import type { Settings, SettingKey } from '../state/session';
import type { Session } from '../state/session';
import {
  applyMinTarget,
  makeButton,
  makeElement,
} from './dom';

/**
 * Pause menu (SCR-PAUSE) and Settings sheet (SCR-SETTINGS) overlays.
 * Overlays are non-destructive: they never touch the game store or storage.
 * Each dialog moves focus in, traps Tab/Shift+Tab, closes on Escape, and
 * restores focus to its invoking control.
 */

export interface OverlayView {
  readonly root: HTMLElement;
  readonly destroy: () => void;
}

export interface PauseHandlers {
  readonly onResume: () => void;
  readonly onRetry: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenLedger: () => void;
  readonly onLevelSelect: () => void;
  readonly returnFocusTo?: HTMLElement | null;
}

export function mountPauseOverlay(
  container: HTMLElement,
  handlers: PauseHandlers,
): OverlayView {
  const doc = container.ownerDocument;
  const root = makeElement(doc, 'section', 'overlay pause-overlay');
  root.dataset.view = 'pause';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Paused');

  const card = makeElement(doc, 'div', 'overlay-card pause-card');
  const title = makeElement(doc, 'h2', 'pause-title');
  title.textContent = 'Paused';
  const actions = makeElement(doc, 'div', 'overlay-actions pause-actions');

  const resume = makeButton(
    doc,
    'Resume',
    'pause-resume-btn primary-btn',
    handlers.onResume,
  );
  const retry = makeButton(
    doc,
    'Retry',
    'pause-retry-btn',
    handlers.onRetry,
  );
  retry.setAttribute('aria-label', 'Retry, reset the current level');
  const ledger = makeButton(
    doc,
    'Rules Ledger',
    'pause-ledger-btn',
    handlers.onOpenLedger,
  );
  const settings = makeButton(
    doc,
    'Settings',
    'pause-settings-btn',
    handlers.onOpenSettings,
  );
  const levelSelect = makeButton(
    doc,
    'Level Select',
    'pause-levels-btn',
    handlers.onLevelSelect,
  );
  actions.append(resume, retry, ledger, settings, levelSelect);
  card.append(title, actions);
  root.append(card);
  container.append(root);

  const trap = createFocusTrap(root, {
    doc,
    onEscape: handlers.onResume,
    returnFocusTo: handlers.returnFocusTo ?? null,
  });
  trap.activate();

  return {
    root,
    destroy: () => {
      trap.destroy();
      root.remove();
    },
  };
}

export const mountPause = mountPauseOverlay;

export interface SettingsOptions {
  readonly settings?: Settings;
  readonly session?: Session;
  readonly onChange?: (key: SettingKey, value: boolean) => void;
  readonly onClose: () => void;
  readonly batterySaver?: boolean;
  readonly returnFocusTo?: HTMLElement | null;
}

export interface SettingsView extends OverlayView {
  readonly render: (settings?: Settings) => void;
  readonly setBatterySaver: (enabled: boolean) => void;
}

interface SettingRowSpec {
  readonly key: SettingKey;
  readonly label: string;
}

const SETTING_ROWS: readonly SettingRowSpec[] = [
  { key: 'music', label: 'Music' },
  { key: 'sfx', label: 'SFX' },
  { key: 'haptics', label: 'Haptics' },
  { key: 'reducedMotion', label: 'Reduced Motion' },
  { key: 'labels', label: 'Labels' },
];

export function mountSettingsOverlay(
  container: HTMLElement,
  options: SettingsOptions,
): SettingsView {
  const doc = container.ownerDocument;
  const session = options.session;
  let batterySaver = options.batterySaver === true;
  let currentSettings: Settings = {
    ...(options.settings ?? session?.getSettings() ?? {
      music: true,
      sfx: true,
      haptics: true,
      reducedMotion: false,
      labels: false,
    }),
  };

  const root = makeElement(doc, 'section', 'overlay settings-overlay');
  root.dataset.view = 'settings';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Settings');

  const sheet = makeElement(doc, 'div', 'overlay-card settings-sheet');
  const header = makeElement(doc, 'header', 'settings-header');
  const title = makeElement(doc, 'h2', 'settings-title');
  title.textContent = 'Settings';
  const closeButton = makeButton(
    doc,
    'Close',
    'settings-close-btn',
    options.onClose,
  );
  closeButton.setAttribute('aria-label', 'Close Settings');
  header.append(title, closeButton);

  const list = makeElement(doc, 'div', 'settings-list');
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', 'Settings controls');

  interface RowRefs {
    readonly button: HTMLButtonElement;
    readonly stateText: HTMLElement;
    readonly hint: HTMLElement;
  }
  const rowRefs = new Map<SettingKey, RowRefs>();

  for (const spec of SETTING_ROWS) {
    const row = makeElement(doc, 'div', 'setting-row');
    row.dataset.settingRow = spec.key;
    const label = makeElement(doc, 'span', 'setting-label');
    label.textContent = spec.label;
    label.id = `setting-label-${spec.key}`;
    const button = makeElement(doc, 'button', 'setting-toggle');
    button.type = 'button';
    button.setAttribute('role', 'switch');
    button.dataset.setting = spec.key;
    applyMinTarget(button);
    const stateText = makeElement(doc, 'span', 'setting-state');
    button.append(stateText);
    const hint = makeElement(doc, 'span', 'setting-hint');
    hint.hidden = true;
    hint.id = `setting-hint-${spec.key}`;
    row.append(label, button, hint);
    list.append(row);

    const refs: RowRefs = { button, stateText, hint };
    rowRefs.set(spec.key, refs);
    button.addEventListener('click', () => {
      if (button.disabled) {
        return;
      }
      const nextValue = !currentSettings[spec.key];
      currentSettings = { ...currentSettings, [spec.key]: nextValue };
      if (session) {
        session.setSetting(spec.key, nextValue);
      } else if (options.onChange) {
        options.onChange(spec.key, nextValue);
      }
      render();
    });
  }

  const refreshFromSession = (): void => {
    if (session) {
      currentSettings = session.getSettings();
    }
  };

  const render = (nextSettings?: Settings): void => {
    if (nextSettings) {
      currentSettings = { ...nextSettings };
    } else {
      refreshFromSession();
    }
    const reducedMotion = currentSettings.reducedMotion;
    for (const spec of SETTING_ROWS) {
      const refs = rowRefs.get(spec.key);
      if (!refs) {
        continue;
      }
      const reasons: string[] = [];
      if (reducedMotion) {
        reasons.push('Reduced Motion is on');
      }
      if (batterySaver) {
        reasons.push('battery saver is on');
      }
      const disabled = spec.key === 'haptics' && reasons.length > 0;
      const checked = disabled ? false : currentSettings[spec.key];
      refs.button.disabled = disabled;
      refs.button.setAttribute('aria-disabled', String(disabled));
      refs.button.classList.toggle('is-disabled', disabled);
      refs.button.setAttribute('aria-checked', String(checked));
      refs.button.setAttribute(
        'aria-label',
        `${spec.label}, ${checked ? 'on' : 'off'}${
          disabled ? `, unavailable while ${reasons.join(' or ')}` : ''
        }`,
      );
      refs.button.setAttribute(
        'aria-describedby',
        disabled ? refs.hint.id : '',
      );
      if (!refs.button.getAttribute('aria-describedby')) {
        refs.button.removeAttribute('aria-describedby');
      }
      refs.stateText.textContent = checked ? 'on' : 'off';
      if (disabled) {
        refs.hint.hidden = false;
        refs.hint.textContent = `Unavailable while ${reasons.join(' or ')}.`;
      } else {
        refs.hint.hidden = true;
        refs.hint.textContent = '';
      }
    }
  };

  const unsubscribe = session ? session.subscribe(() => render()) : () => {};
  sheet.append(header, list);
  root.append(sheet);
  container.append(root);
  const trap = createFocusTrap(root, {
    doc,
    onEscape: options.onClose,
    returnFocusTo: options.returnFocusTo ?? null,
  });
  trap.activate();
  render();

  return {
    root,
    render,
    setBatterySaver: (enabled: boolean) => {
      if (batterySaver === enabled) {
        return;
      }
      batterySaver = enabled;
      render();
    },
    destroy: () => {
      trap.destroy();
      unsubscribe();
      root.remove();
    },
  };
}

export const mountSettings = mountSettingsOverlay;
