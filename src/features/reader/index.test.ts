import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMUtils } from '../../lib/dom';
import { initModal } from '../modal';
import { initReader, navigation, openReader, opensHere, postPath } from './index';

/** What the build writes for a post, reduced to the parts the window takes. */
function page(title: string): string {
  return `<!doctype html><html><body>
    <header class="doc-nav"><a href="/">marcus.cjh</a></header>
    <main id="main"><article>
      <header class="blog-hero"><h1>${title}</h1></header>
      <div class="blog-body"><p>The ${title} article.</p></div>
      <nav class="blog-pagination"><a href="/blog/second/">Older post</a></nav>
    </article></main>
    <footer class="doc-footer">Marcus Chan</footer>
  </body></html>`;
}

/**
 * No blog band: the window takes the title from whatever opened it and the
 * article from the post's own page, so the home page's list of the newest
 * few posts is none of its business.
 */
function buildFixture(): void {
  document.body.innerHTML = `
    <div class="modal-overlay" id="modal-overlay">
      <div class="modal-container" id="modal-container">
        <div class="modal-header">
          <h3 class="modal-title" id="modal-title"></h3>
          <button class="modal-close" id="modal-close"></button>
        </div>
        <div class="modal-content" id="modal-content"></div>
      </div>
    </div>
  `;
}

/** Lets the fetch and the parse that follow `openReader` finish. */
function settle(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}

function overlay(): HTMLElement | null {
  return document.getElementById('modal-overlay');
}

function isOpen(): boolean {
  return overlay()?.classList.contains('active') ?? false;
}

/**
 * Back, as the browser performs it: the entry's own state and URL are
 * restored, then popstate fires. The state is what the window reads.
 */
function pop(path: string, state: unknown = {}): void {
  history.replaceState(state, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  buildFixture();
  DOMUtils.clearCache();
  history.replaceState({}, '', '/');

  fetchMock = vi.fn((url: string) =>
    Promise.resolve({
      ok: true,
      text: () => Promise.resolve(page(url.includes('second') ? 'Second' : 'First')),
    })
  );
  vi.stubGlobal('fetch', fetchMock);

  initModal();
  initReader();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('postPath', () => {
  it('is the page the build writes for a post', () => {
    expect(postPath('a-post')).toBe('/blog/a-post/');
    expect(postPath('a post')).toBe('/blog/a%20post/');
  });
});

describe('opensHere', () => {
  it('claims a plain left click', () => {
    expect(opensHere(new MouseEvent('click'))).toBe(true);
  });

  it('leaves the browser its own ways of opening a link', () => {
    expect(opensHere(new MouseEvent('click', { metaKey: true }))).toBe(false);
    expect(opensHere(new MouseEvent('click', { ctrlKey: true }))).toBe(false);
    expect(opensHere(new MouseEvent('click', { shiftKey: true }))).toBe(false);
    expect(opensHere(new MouseEvent('click', { altKey: true }))).toBe(false);
    expect(opensHere(new MouseEvent('click', { button: 1 }))).toBe(false);
  });
});

describe('the reading window', () => {
  it("shows the post's own page, and says in the URL that it is one", async () => {
    openReader('first', 'First');
    await settle();

    expect(fetchMock).toHaveBeenCalledWith('/blog/first/', expect.anything());
    expect(window.location.pathname).toBe('/blog/first/');
    expect(isOpen()).toBe(true);
    expect(document.getElementById('modal-container')?.classList.contains('reader-modal')).toBe(
      true
    );
    expect(document.querySelector('#modal-content .blog-body')?.textContent).toContain(
      'The First article.'
    );
    expect(document.getElementById('modal-title')?.textContent).toBe('First');
  });

  it('takes the article alone, leaving the page its own chrome', async () => {
    openReader('first', 'First');
    await settle();

    const content = document.getElementById('modal-content');
    expect(content?.querySelector('.doc-nav')).toBeNull();
    expect(content?.querySelector('.doc-footer')).toBeNull();
    expect(content?.querySelector('.blog-hero h1')?.textContent).toBe('First');
  });

  it('reads each page once, however often it is opened', async () => {
    openReader('first', 'First');
    await settle();
    pop('/');
    openReader('first', 'First');
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('closes by going back, so the URL never outlives the window', async () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => undefined);
    openReader('first', 'First');
    await settle();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(back).toHaveBeenCalledTimes(1);
    // Still open: it closes when the navigation lands, not before.
    expect(isOpen()).toBe(true);

    pop('/');
    expect(isOpen()).toBe(false);
  });

  it('reopens when Back or Forward lands on a post again', async () => {
    pop('/blog/second/', { reader: 'second', title: 'Second' });
    await settle();

    expect(isOpen()).toBe(true);
    expect(document.getElementById('modal-title')?.textContent).toBe('Second');
  });

  it('opens a post the home page never listed', async () => {
    openReader('tenth-newest', 'Tenth newest');
    await settle();

    expect(fetchMock).toHaveBeenCalledWith('/blog/tenth-newest/', expect.anything());
    expect(isOpen()).toBe(true);
  });

  it('leaves a history entry it does not own to the page underneath', () => {
    pop('/blog/not-a-post/');

    expect(isOpen()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('will not open a post it has no name for', () => {
    openReader('nameless', '');

    expect(isOpen()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('prefers the title the fetched page gives itself', async () => {
    openReader('first', 'Older post');
    await settle();

    expect(document.getElementById('modal-title')?.textContent).toBe('First');
  });

  it('moves itself when a link inside it points at another post', async () => {
    openReader('first', 'First');
    await settle();

    const push = vi.spyOn(history, 'pushState');
    const replace = vi.spyOn(history, 'replaceState');
    const link = document.querySelector<HTMLAnchorElement>('#modal-content .blog-pagination a');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    link?.dispatchEvent(click);
    await settle();

    expect(click.defaultPrevented).toBe(true);
    expect(window.location.pathname).toBe('/blog/second/');
    expect(document.getElementById('modal-title')?.textContent).toBe('Second');
    // One entry for the window, not one per post read inside it, so Back
    // always means "close" rather than "the post before this one".
    expect(push).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it('leaves a link out of the window alone', async () => {
    openReader('first', 'First');
    await settle();

    const outside = document.createElement('a');
    outside.href = '/blog/second/';
    document.body.append(outside);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    outside.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(false);
    expect(window.location.pathname).toBe('/blog/first/');
  });

  it('sends the reader to the real page when it cannot borrow one', async () => {
    const leave = vi.spyOn(navigation, 'leave').mockImplementation(() => undefined);
    fetchMock.mockResolvedValueOnce({ ok: false, text: () => Promise.resolve('') });

    openReader('second', 'Second');
    await settle();

    expect(leave).toHaveBeenCalledWith('/blog/second/');
  });
});
