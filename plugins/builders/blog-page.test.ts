import { describe, expect, it } from 'vitest';
import {
  buildBlogIndexSchema,
  buildBlogPostSchema,
  renderBlogIndex,
  renderBlogPost,
} from './blog-page.ts';
import { createSiteData, parseJson } from '../test-fixtures.ts';
import type { SiteData, BlogIndexPageSchema, BlogPostPageSchema } from '../types.ts';

const MODIFIED = '2026-11-08T12:34:56.000Z';
const CSS = '/assets/index-abc123.css';

function post(data: SiteData, index: number, body?: string): string {
  return renderBlogPost({
    data,
    post: data.blog[index]!,
    cssHref: CSS,
    dataModifiedIso: MODIFIED,
    body,
  });
}

function graph<T>(html: string): T {
  const match = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html);
  expect(match).not.toBeNull();
  return parseJson<T>(match![1]!.replace(/\\u003c/g, '<'));
}

describe('renderBlogPost', () => {
  const html = post(createSiteData(), 0);

  it('renders a complete, canonical document', () => {
    expect(html.startsWith('<!doctype html>\n<html lang="en-SG">')).toBe(true);
    expect(html).toContain('<link rel="canonical" href="https://example.com/blog/first-post/">');
    expect(html).toContain(`<link rel="stylesheet" href="${CSS}">`);
    expect(html).toContain('<body class="blog-page">');
  });

  it('escapes the title everywhere it appears', () => {
    expect(html).toContain(
      '<title>First &amp; Only &lt;post&gt; | Ada &quot;A&amp;B&quot; O&#39;Hara</title>'
    );
    expect(html).toContain('<h1>First &amp; Only &lt;post&gt;</h1>');
  });

  it('shows the position, date, reading time and tags', () => {
    expect(html).toContain('<p class="blog-eyebrow">Post <span>01 / 02</span></p>');
    expect(html).toContain(
      '<time datetime="2026-05-21">21 May 2026</time> · <span class="blog-reading">6 min read</span>'
    );
    expect(html).toContain('<li>AWS</li><li>SNS</li>');
  });

  it('builds the meta description from the intro paragraphs', () => {
    expect(html).toContain(
      '<meta name="description" content="Opening paragraph with &amp; and &quot;quotes&quot;. Second paragraph.">'
    );
  });

  it('renders the intro as the body, and links out for the rest', () => {
    expect(html).toContain('<p>Opening paragraph with &amp; and &quot;quotes&quot;.</p>');
    expect(html).toContain('<p>Second paragraph.</p>');
    expect(html).toContain('<h2 id="blog-links-title">Read the full article</h2>');
    expect(html).toContain(
      '<a class="blog-link" href="https://devto.example.com/p/first" target="_blank" rel="noopener noreferrer"><span>Read on Dev.to</span>'
    );
  });

  it('gives the newest post an older neighbour and no newer one', () => {
    expect(html).toContain('<span>Older post</span><strong>Bare post</strong>');
    expect(html).not.toContain('Newer post');
  });

  it('gives the oldest post a newer neighbour and no older one', () => {
    const oldest = post(createSiteData(), 1);
    expect(oldest).toContain(
      '<span>Newer post</span><strong>First &amp; Only &lt;post&gt;</strong>'
    );
    expect(oldest).not.toContain('Older post');
  });

  it('drops the pagination entirely for a lone post', () => {
    const data = createSiteData();
    data.blog = [data.blog[0]!];
    expect(post(data, 0)).not.toContain('blog-pagination');
  });

  it('notes when a post is published nowhere else', () => {
    const data = createSiteData();
    expect(post(data, 1)).toContain(
      '<p class="blog-link-note">This post is only published here.</p>'
    );
  });

  it('renders the synced article as the body when there is one', () => {
    const html = post(createSiteData(), 0, '  <p>The whole article.</p><h2>Part two</h2>  ');
    expect(html).toContain('<p>The whole article.</p><h2>Part two</h2>');
    // The intro is the fallback, so it is not repeated above the article.
    expect(html).not.toContain('<p>Second paragraph.</p>');
    // Medium becomes the footnote once the article is readable here.
    expect(html).toContain('<h2 id="blog-links-title">Also published on</h2>');
  });

  it('treats a whitespace-only body as absent', () => {
    const html = post(createSiteData(), 0, '   ');
    expect(html).toContain('<p>Second paragraph.</p>');
    expect(html).toContain('<h2 id="blog-links-title">Read the full article</h2>');
  });

  it("carries the site's default social card, since a post has no image", () => {
    expect(html).toContain(
      '<meta property="og:image" content="https://example.com/showcase/hero&amp;main.png">'
    );
    expect(html).toContain(
      '<meta property="og:image:alt" content="Ada &quot;A&amp;B&quot; O&#39;Hara - Engineer &amp; Architect Portfolio">'
    );
    expect(html).toContain(
      '<meta name="twitter:image" content="https://example.com/showcase/hero&amp;main.png">'
    );
  });

  it('emits no image tags when the site has no default image', () => {
    const data = createSiteData();
    delete data.seo.defaults!.image;
    const bare = post(data, 0);
    expect(bare).not.toContain('og:image');
    expect(bare).not.toContain('twitter:image');
  });
});

describe('buildBlogPostSchema', () => {
  const data = createSiteData();
  const schema = buildBlogPostSchema(data, data.blog[0]!, MODIFIED);

  it('nests the post under the portfolio and the blog index', () => {
    expect(schema['@graph'][0].itemListElement.map(item => item.item)).toEqual([
      'https://example.com/',
      'https://example.com/blog/',
      'https://example.com/blog/first-post/',
    ]);
  });

  it('describes the post as a BlogPosting authored by the Person', () => {
    expect(schema['@graph'][1]).toMatchObject({
      '@type': 'BlogPosting',
      '@id': 'https://example.com/blog/first-post/#post',
      headline: 'First & Only <post>',
      url: 'https://example.com/blog/first-post/',
      datePublished: '2026-05-21',
      dateModified: MODIFIED,
      keywords: ['AWS', 'SNS'],
      author: { '@id': 'https://example.com/#person' },
      isPartOf: { '@id': 'https://example.com/#blog' },
    });
  });

  it('declares the syndicated copies as the same work', () => {
    expect(schema['@graph'][1].sameAs).toEqual(['https://devto.example.com/p/first']);
  });

  it('omits keywords and sameAs for a post that has neither', () => {
    const bare = buildBlogPostSchema(data, data.blog[1]!, MODIFIED);
    expect(bare['@graph'][1]).not.toHaveProperty('keywords');
    expect(bare['@graph'][1]).not.toHaveProperty('sameAs');
  });

  it('is the graph embedded in the rendered page', () => {
    expect(graph<BlogPostPageSchema>(post(data, 0))).toEqual(schema);
  });
});

describe('renderBlogIndex', () => {
  const data = createSiteData();
  const html = renderBlogIndex({ data, cssHref: CSS });

  it('renders a canonical index page', () => {
    expect(html).toContain('<link rel="canonical" href="https://example.com/blog/">');
    expect(html).toContain('<title>Blog | Ada &quot;A&amp;B&quot; O&#39;Hara</title>');
    expect(html).toContain('<meta property="og:type" content="website">');
    expect(html).toContain('<body class="blog-index-page">');
  });

  it('links every post, newest first', () => {
    const hrefs = [...html.matchAll(/href="(\/blog\/[^"]+)"/g)].map(match => match[1]);
    expect(hrefs).toEqual(['/blog/first-post/', '/blog/bare-post/']);
  });

  it('lets each title carry the post, with no blurb under it', () => {
    // `intro[0]` is whichever paragraph the Medium sync happened to start
    // with: a definition, a pulled quote, a sentence ending in a colon that
    // points at an image this page does not have. Across the real archive it
    // ran 47 to 348 characters, which is what made the rows ragged.
    expect(html).not.toContain('blog-card-intro');
  });

  it('names the topic list once, rather than narrating the title into it', () => {
    expect(html).toContain('<ul class="blog-tags" aria-label="Topics">');
    expect(html).not.toContain('aria-label="Topics in ');
  });

  it('counts the posts in the eyebrow', () => {
    expect(html).toContain('<p class="blog-eyebrow">Index <span>2 posts</span></p>');
    const single = createSiteData();
    single.blog = [single.blog[0]!];
    expect(renderBlogIndex({ data: single, cssHref: CSS })).toContain('<span>1 post</span>');
  });

  it('describes the collection from its most-used tags', () => {
    expect(html).toContain(
      '<p class="blog-index-lead">Articles and notes on AWS and SNS by Ada &quot;A&amp;B&quot; O&#39;Hara, Engineer &amp; Architect.</p>'
    );
  });

  it('embeds breadcrumbs and the Blog, with one entry per post', () => {
    const schema = graph<BlogIndexPageSchema>(html);
    expect(schema).toEqual(buildBlogIndexSchema(data));
    expect(schema['@graph'][0]['@type']).toBe('BreadcrumbList');
    expect(schema['@graph'][1]).toMatchObject({
      '@type': 'Blog',
      '@id': 'https://example.com/#blog',
      url: 'https://example.com/blog/',
      author: { '@id': 'https://example.com/#person' },
    });
    expect(schema['@graph'][1].blogPost.map(entry => entry.url)).toEqual([
      'https://example.com/blog/first-post/',
      'https://example.com/blog/bare-post/',
    ]);
  });

  it('renders an empty list rather than failing when there are no posts', () => {
    const empty = createSiteData();
    empty.blog = [];
    const emptyHtml = renderBlogIndex({ data: empty, cssHref: CSS });
    expect(emptyHtml).toContain('<ol class="blog-list shell">');
    expect(emptyHtml).not.toContain('blog-card-title');
  });
});
