// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountShell, SHELL_PLACEHOLDER, SHELL_TITLE } from '../src/shell';

describe('mountShell', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders static placeholder content without network or storage calls', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const storageSpies = [
      vi.spyOn(Storage.prototype, 'getItem'),
      vi.spyOn(Storage.prototype, 'setItem'),
      vi.spyOn(Storage.prototype, 'removeItem'),
      vi.spyOn(Storage.prototype, 'clear'),
      vi.spyOn(Storage.prototype, 'key'),
    ];

    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);

    mountShell(root);

    expect(root.querySelector('h1')?.textContent).toBe(SHELL_TITLE);
    expect(root.querySelector('.shell-status')?.textContent).toBe(
      SHELL_PLACEHOLDER,
    );
    expect(root.textContent).toContain('Browser shell scaffold');

    expect(fetchSpy).not.toHaveBeenCalled();
    for (const spy of storageSpies) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});
