import { describe, expect, it } from 'vitest';
import { orderedPosts, blogDescription } from './blog.ts';
import { createSiteData } from '../test-fixtures.ts';

describe('orderedPosts', () => {
  it('returns the posts newest first, whatever order data.json gives', () => {
    const data = createSiteData();
    data.blog = [
      { id: 'oldest', title: 'Oldest', date: '2020-01-01', intro: ['a'] },
      { id: 'newest', title: 'Newest', date: '2026-12-31', intro: ['b'] },
      { id: 'middle', title: 'Middle', date: '2024-06-15', intro: ['c'] },
    ];
    expect(orderedPosts(data).map(post => post.id)).toEqual(['newest', 'middle', 'oldest']);
  });

  it('does not mutate the data it is given', () => {
    const data = createSiteData();
    const before = data.blog.map(post => post.id);
    orderedPosts(data);
    expect(data.blog.map(post => post.id)).toEqual(before);
  });

  it('handles an empty list', () => {
    const data = createSiteData();
    data.blog = [];
    expect(orderedPosts(data)).toEqual([]);
  });
});

describe('blogDescription', () => {
  it('names the most-used tags, not the newest post’s', () => {
    const data = createSiteData();
    data.blog = [
      { id: 'a', title: 'A', date: '2026-01-01', intro: ['a'], tags: ['Novelty'] },
      { id: 'b', title: 'B', date: '2025-01-01', intro: ['b'], tags: ['AWS', 'Lambda'] },
      { id: 'c', title: 'C', date: '2024-01-01', intro: ['c'], tags: ['AWS'] },
    ];
    expect(blogDescription(data)).toBe(
      'Articles and notes on AWS, Novelty and Lambda by Ada "A&B" O\'Hara, Engineer & Architect.'
    );
  });

  it('caps the topics it lists', () => {
    const data = createSiteData();
    data.blog = [
      { id: 'a', title: 'A', date: '2026-01-01', intro: ['a'], tags: ['One', 'Two', 'Three'] },
    ];
    expect(blogDescription(data, 2)).toContain('on One and Two by');
    expect(blogDescription(data, 2)).not.toContain('Three');
  });

  it('drops the topic clause when no post is tagged', () => {
    const data = createSiteData();
    data.blog = [{ id: 'a', title: 'A', date: '2026-01-01', intro: ['a'] }];
    expect(blogDescription(data)).toBe(
      'Articles and notes by Ada "A&B" O\'Hara, Engineer & Architect.'
    );
  });

  it('falls back to the handle and omits the role when config has neither', () => {
    const data = createSiteData();
    data.blog = [];
    data.config.real_name = '';
    data.config.title = '';
    expect(blogDescription(data)).toBe('Articles and notes by tester.');
  });
});
