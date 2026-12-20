import {
  LEDGER_TABS,
  SPELL_REFERENCE,
  ENEMY_REFERENCE,
  type LedgerEntry,
  type LedgerTabId,
} from '../content/reference';
import type { EnemyKind, Spell } from '../rules/types';
import { createFocusTrap } from '../a11y/focus';
import { applyMinTarget, makeButton, makeElement } from './dom';

/**
 * Rules Ledger overlay (SCR-LEDGER): five semantic tabs, labeled
 * case-insensitive search, spell/enemy cards using shared reference copy and
 * tooltips. Opening/closing never mutates game state.
 */

export interface LedgerOptions {
  readonly onClose: () => void;
  readonly returnFocusTo?: HTMLElement | null;
}

export interface LedgerView {
  readonly root: HTMLElement;
  readonly render: () => void;
  readonly setTab: (tab: LedgerTabId) => void;
  readonly setSearch: (query: string) => void;
  readonly destroy: () => void;
}

export function mountLedgerOverlay(
  container: HTMLElement,
  options: LedgerOptions,
): LedgerView {
  const doc = container.ownerDocument;
  let activeTab: LedgerTabId = 'basics';
  let query = '';

  const root = makeElement(doc, 'section', 'overlay ledger-overlay');
  root.dataset.view = 'ledger';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Rules Ledger');

  const card = makeElement(doc, 'div', 'overlay-card ledger-card');
  const header = makeElement(doc, 'header', 'ledger-header');
  const title = makeElement(doc, 'h2', 'ledger-title');
  title.textContent = 'Rules Ledger';
  const closeButton = makeButton(
    doc,
    'Close',
    'ledger-close-btn',
    options.onClose,
  );
  closeButton.setAttribute('aria-label', 'Close Rules Ledger');
  header.append(title, closeButton);

  const searchWrap = makeElement(doc, 'label', 'ledger-search-label');
  searchWrap.setAttribute('for', 'ledger-search-input');
  searchWrap.textContent = 'Search rules';
  const searchInput = makeElement(doc, 'input', 'ledger-search-input');
  searchInput.type = 'search';
  searchInput.id = 'ledger-search-input';
  searchInput.placeholder = 'Search rules...';
  searchInput.setAttribute('aria-label', 'Search rules');
  searchInput.style.minHeight = '44px';
  searchInput.style.minWidth = '44px';
  searchInput.style.width = '100%';
  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    renderContent();
  });

  const tabs = makeElement(doc, 'div', 'ledger-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Rules sections');
  const tabButtons = new Map<LedgerTabId, HTMLButtonElement>();
  for (const tab of LEDGER_TABS) {
    const button = makeElement(doc, 'button', 'ledger-tab');
    button.type = 'button';
    button.dataset.tab = tab.id;
    button.textContent = tab.label;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', 'ledger-panel');
    applyMinTarget(button);
    button.addEventListener('click', () => {
      setTab(tab.id);
    });
    tabButtons.set(tab.id, button);
    tabs.append(button);
  }

  const content = makeElement(doc, 'div', 'ledger-content');
  content.id = 'ledger-panel';
  content.setAttribute('role', 'tabpanel');

  const renderTabState = (): void => {
    for (const tab of LEDGER_TABS) {
      const button = tabButtons.get(tab.id);
      if (!button) {
        continue;
      }
      const selected = tab.id === activeTab;
      button.setAttribute('aria-selected', String(selected));
      button.setAttribute('tabindex', selected ? '0' : '-1');
      button.classList.toggle('is-active', selected);
    }
  };

  const focusTab = (id: LedgerTabId): void => {
    setTab(id);
    tabButtons.get(id)?.focus();
  };

  tabs.addEventListener('keydown', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || target.getAttribute('role') !== 'tab') {
      return;
    }
    const ids = LEDGER_TABS.map((tab) => tab.id);
    const index = ids.indexOf(activeTab);
    if (index < 0) {
      return;
    }
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % ids.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + ids.length) % ids.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = ids.length - 1;
    }
    if (nextIndex === null) {
      return;
    }
    const nextId = ids[nextIndex];
    if (!nextId) {
      return;
    }
    event.preventDefault();
    focusTab(nextId);
  });

  const renderEntry = (entry: LedgerEntry, tabId: LedgerTabId): HTMLElement => {
    const item = makeElement(doc, 'article', 'ledger-card-item');
    item.dataset.entry = entry.id;
    const heading = makeElement(doc, 'h3', 'ledger-card-title');
    heading.textContent = entry.title;
    item.append(heading);

    if (tabId === 'spells') {
      item.classList.add('ledger-spell-card');
      const spell = entry.title as Spell;
      const copy = SPELL_REFERENCE[spell];
      if (copy) {
        item.dataset.spell = copy.spell;
        item.dataset.tooltip = copy.tooltip;
        item.setAttribute('title', copy.tooltip);
        const owner = makeElement(doc, 'p', 'ledger-spell-owner');
        owner.textContent = `Owner: ${copy.owner} · Target: ${copy.target} · Range ${copy.range}`;
        const effect = makeElement(doc, 'p', 'ledger-spell-effect');
        effect.textContent = copy.effect;
        const tooltip = makeElement(doc, 'p', 'ledger-tooltip');
        tooltip.textContent = copy.tooltip;
        item.append(owner, effect, tooltip);
        return item;
      }
    }

    if (tabId === 'enemies') {
      item.classList.add('ledger-enemy-card');
      const kind = entry.title as EnemyKind;
      const copy = ENEMY_REFERENCE[kind];
      if (copy) {
        item.dataset.enemy = copy.kind;
        const hp = makeElement(doc, 'p', 'ledger-enemy-hp');
        hp.textContent = `HP: ${copy.hp}`;
        const attack = makeElement(doc, 'p', 'ledger-enemy-attack');
        attack.textContent = `Attack: ${copy.attack}`;
        const movement = makeElement(doc, 'p', 'ledger-enemy-movement');
        movement.textContent = `Movement: ${copy.movement}`;
        const special = makeElement(doc, 'p', 'ledger-enemy-special');
        special.textContent = `Special: ${copy.special}`;
        item.append(hp, movement, attack, special);
        return item;
      }
    }

    const body = makeElement(doc, 'p', 'ledger-card-body');
    body.textContent = entry.body;
    item.append(body);
    return item;
  };

  const renderContent = (): void => {
    const tab = LEDGER_TABS.find((item) => item.id === activeTab);
    if (!tab) {
      return;
    }
    content.setAttribute('aria-label', `${tab.label} rules`);
    content.replaceChildren();
    const needle = query.trim().toLowerCase();
    const entries = tab.entries.filter((entry) => {
      if (needle === '') {
        return true;
      }
      const haystack = [entry.title, entry.body, entry.tooltip ?? '']
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
    if (entries.length === 0) {
      const empty = makeElement(doc, 'p', 'ledger-empty');
      empty.textContent = `No rules match "${query.trim()}".`;
      content.append(empty);
      return;
    }
    for (const entry of entries) {
      content.append(renderEntry(entry, tab.id));
    }
  };

  const render = (): void => {
    renderTabState();
    renderContent();
  };

  const setTab = (tab: LedgerTabId): void => {
    activeTab = tab;
    renderTabState();
    renderContent();
  };

  const setSearch = (value: string): void => {
    query = value;
    searchInput.value = value;
    renderContent();
  };

  card.append(header, searchWrap, searchInput, tabs, content);
  root.append(card);
  container.append(root);
  render();
  const trap = createFocusTrap(root, {
    doc,
    onEscape: options.onClose,
    returnFocusTo: options.returnFocusTo ?? null,
  });
  trap.activate();

  return {
    root,
    render,
    setTab,
    setSearch,
    destroy: () => {
      trap.destroy();
      root.remove();
    },
  };
}

export const mountLedger = mountLedgerOverlay;
