import { describe, expect, it } from 'vitest';
import { counter, linkList, paginationNav, pillList } from './parts.ts';

describe('counter', () => {
  it('counts from one and pads to two digits', () => {
    expect(counter(0, 7)).toBe('01 / 07');
    expect(counter(11, 120)).toBe('12 / 120');
  });
});

describe('pillList', () => {
  it('escapes, deduplicates and caps the labels', () => {
    const html = pillList({
      items: ['AWS', 'AWS', 'A & B', 'SNS', 'Lambda'],
      className: 'blog-tags',
      label: 'Topics',
      limit: 3,
    });
    expect(html).toBe(
      '<ul class="blog-tags" aria-label="Topics"><li>AWS</li><li>A &amp; B</li><li>SNS</li></ul>'
    );
  });

  it('keeps every label when there is no limit', () => {
    const html = pillList({ items: ['a', 'b'], className: 'c', label: 'l' });
    expect(html).toContain('<li>a</li><li>b</li>');
  });

  it('renders nothing for an empty list', () => {
    expect(pillList({ items: [], className: 'c', label: 'l' })).toBe('');
  });
});

describe('linkList', () => {
  const baseUrl = 'https://example.com';

  it('opens third-party links in a new tab and marks them external', () => {
    const html = linkList({
      links: [{ text: 'Read on Medium', url: 'https://medium.example.com/p' }],
      className: 'blog-link',
      baseUrl,
      empty: 'none',
    });
    expect(html).toBe(
      '<a class="blog-link" href="https://medium.example.com/p" target="_blank" rel="noopener noreferrer"><span>Read on Medium</span><span aria-hidden="true">External</span></a>'
    );
  });

  it('keeps a link back into this site in the tab', () => {
    const html = linkList({
      links: [{ text: 'Live', url: 'https://example.com/alpha/' }],
      className: 'case-study-link',
      baseUrl,
      prefix: 'Alpha & Co',
      empty: 'none',
    });
    expect(html).toContain('<a class="case-study-link" href="https://example.com/alpha/">');
    expect(html).toContain('<span>Alpha &amp; Co: Live</span>');
    expect(html).toContain('<span aria-hidden="true">Open</span>');
  });

  it('notes the empty case under the link class', () => {
    expect(linkList({ links: [], className: 'blog-link', baseUrl, empty: 'Only here.' })).toBe(
      '<p class="blog-link-note">Only here.</p>'
    );
  });
});

describe('paginationNav', () => {
  it('renders one link per neighbour', () => {
    const html = paginationNav({
      className: 'blog-pagination',
      label: 'Adjacent posts',
      links: [{ href: '/blog/older/', label: 'Older post', title: 'Older & wiser' }],
    });
    expect(html).toBe(
      '<nav class="blog-pagination shell" aria-label="Adjacent posts"><a href="/blog/older/"><span>Older post</span><strong>Older &amp; wiser</strong></a></nav>'
    );
  });

  it('renders nothing when there are no neighbours', () => {
    expect(paginationNav({ className: 'c', label: 'l', links: [] })).toBe('');
  });
});
