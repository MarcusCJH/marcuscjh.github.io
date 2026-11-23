import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DOMUtils } from '../../lib/dom';
import { initBlog } from './index';

/** A row exactly as `renderBlog` prerenders it: no role, no tab stop. */
function row(id: string, title: string): string {
  return `
    <li>
      <article class="blog-row" data-blog-item data-post-id="${id}">
        <time class="blog-row-date" datetime="2026-05-21">21 May 2026</time>
        <h3 class="blog-row-title"><a href="/blog/${id}/">${title}</a></h3>
        <span class="blog-row-reading">6 min</span>
      </article>
    </li>`;
}

function buildFixture(markup = row('a-post', 'A &amp; B post') + row('older', 'Older')): void {
  document.body.innerHTML = `
    <section id="blog-section">
      <ol class="blog-feed" id="blog-grid">${markup}</ol>
    </section>
  `;
  DOMUtils.clearCache();
}

function rows(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('#blog-grid .blog-row'));
}

function titleLink(): HTMLAnchorElement | null {
  return document.querySelector<HTMLAnchorElement>('.blog-row-title a');
}

describe('initBlog', () => {
  beforeEach(() => {
    buildFixture();
  });

  it('leaves the prerendered band exactly as it found it', () => {
    initBlog(vi.fn());

    // Only attributes are added; no markup is rendered over the top.
    expect(rows()).toHaveLength(2);
    expect(titleLink()?.getAttribute('href')).toBe('/blog/a-post/');
    expect(titleLink()?.textContent).toBe('A & B post');
  });

  it('leaves the row a plain article, and the link the only control', () => {
    initBlog(vi.fn());

    const first = rows()[0];
    // The row carried `role="button"`, a tab stop and an `aria-label` once.
    // That made every post two tab stops, and a button's children are
    // presentational, so it also took the titles out of the heading list.
    // CSS stretches the link across the row instead.
    expect(first?.getAttribute('role')).toBeNull();
    expect(first?.getAttribute('tabindex')).toBeNull();
    expect(first?.getAttribute('aria-label')).toBeNull();
    expect(titleLink()?.getAttribute('href')).toBe('/blog/a-post/');
  });

  it('opens the post when its title link is clicked', () => {
    const openPost = vi.fn();
    initBlog(openPost);

    document.querySelectorAll<HTMLAnchorElement>('.blog-row-title a')[1]?.click();

    // The title travels with the id: the window is never sent back to the
    // band to look up what a post is called.
    expect(openPost).toHaveBeenCalledWith('older', 'Older');
  });

  it('opens the post from the title link too, rather than leaving the page', () => {
    const openPost = vi.fn();
    initBlog(openPost);

    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    titleLink()?.dispatchEvent(click);

    expect(openPost).toHaveBeenCalledTimes(1);
    expect(openPost).toHaveBeenCalledWith('a-post', 'A & B post');
    expect(click.defaultPrevented).toBe(true);
  });

  it('leaves a modified click to the browser, which has the real page', () => {
    const openPost = vi.fn();
    initBlog(openPost);

    const click = new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true });
    titleLink()?.dispatchEvent(click);

    expect(openPost).not.toHaveBeenCalled();
    expect(click.defaultPrevented).toBe(false);
  });

  it('skips a row with nothing to open', () => {
    buildFixture('<li><article class="blog-row" data-blog-item></article></li>');
    const openPost = vi.fn();
    initBlog(openPost);

    rows()[0]?.click();
    expect(openPost).not.toHaveBeenCalled();
  });

  it('does nothing when the band is not on the page', () => {
    document.body.innerHTML = '';
    DOMUtils.clearCache();

    expect(() => initBlog(vi.fn())).not.toThrow();
  });
});
