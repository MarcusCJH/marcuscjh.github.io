import { describe, expect, it } from 'vitest';
import { renderStaticContent } from './static-content.ts';
import { createSiteData } from '../test-fixtures.ts';

const TEMPLATE = [
  '<span class="brand-text"></span>',
  '<h1 class="hero-title"></h1>',
  '<p class="hero-role-title"></p>',
  '<p class="hero-role-sub"></p>',
  '<p class="hero-lead"></p>',
  '<!-- Navigation items are loaded from data.json -->',
  '<!-- Social links are loaded from data.json -->',
  '<!-- Timeline items are loaded from data.json -->',
  '<!-- Projects are loaded from data.json -->',
  '<!-- Posts are loaded from data.json -->',
  '<span id="footer-brand"></span>',
  '<span id="footer-meta"></span>',
  '<h2 class="section-title" data-copy="sections.timeline.title"></h2>',
  '<p class="section-note" data-copy="sections.timeline.note"></p>',
  '<p class="timeline-hint" aria-hidden="true" data-copy="dragHint"></p>',
  '<span data-copy="nothing.here"></span>',
  '<input type="search" id="timeline-search" />',
].join('\n');

describe('renderStaticContent', () => {
  const html = renderStaticContent(TEMPLATE, createSiteData());

  it('fills the hero and brand placeholders with escaped content', () => {
    expect(html).toContain('<span class="brand-text">tester</span>');
    expect(html).toContain('<h1 class="hero-title">Ada &quot;A&amp;B&quot; O&#39;Hara</h1>');
    expect(html).toContain('<p class="hero-role-title">Engineer &amp; Architect</p>');
    expect(html).toContain('<p class="hero-role-sub">Builds &lt;things&gt;</p>');
  });

  it('renders only enabled navigation items and maps home to the hero section', () => {
    expect(html).toContain('<a class="nav-item" href="#hero-section"><span>home</span></a>');
    expect(html).toContain(
      '<a class="nav-item" href="#timeline-section"><span>timeline</span></a>'
    );
    expect(html).not.toContain('href="#hidden-section"');
    expect(html.match(/class="nav-item"/g)).toHaveLength(3);
  });

  it('links the blog nav item to its section on the home page', () => {
    expect(html).toContain('<a class="nav-item" href="#blog-section"><span>blog</span></a>');
  });

  it('prerenders the blog band, newest first, with each title linking to its page', () => {
    const titles = [...html.matchAll(/<h3 class="blog-row-title"><a href="([^"]+)">([^<]+)</g)];
    expect(titles.map(match => match[1])).toEqual(['/blog/first-post/', '/blog/bare-post/']);
    expect(titles[0]?.[2]).toBe('First &amp; Only &lt;post&gt;');
  });

  it('dates each row, and says nothing else about the post', () => {
    expect(html).toContain('<time class="blog-row-date" datetime="2026-05-21">21 May 2026</time>');
  });

  it('leaves the blurb, the topics and the length to the post page', () => {
    expect(html).not.toContain('blog-card-intro');
    expect(html).not.toContain('blog-tags');
    // Reading time is a Medium artefact, and a band is where posts are
    // chosen, not read. It survives in the hero of the post itself.
    expect(html).not.toContain('blog-row-reading');
  });

  it('gives each row an id to be wired by, but does not call it a control', () => {
    expect(html).toContain('<article class="blog-row" data-blog-item data-post-id="first-post">');
    // Before the script runs a row does nothing, so it must not claim to be a
    // button or take a tab stop. `initBlog` adds both.
    expect(html).not.toContain('role="button"');
    expect(html).not.toContain('tabindex');
  });

  it('leaves the blog placeholder comment behind', () => {
    expect(html).not.toContain('<!-- Posts are loaded from data.json -->');
  });

  it('carries only the newest few posts, however many have been written', () => {
    const many = createSiteData();
    many.blog = Array.from({ length: 9 }, (_unused, index) => ({
      id: `post-${index}`,
      title: `Post ${index}`,
      // Descending dates, so `post-0` is the newest and the band's first row.
      date: `2026-0${9 - index}-01`,
      intro: ['Intro.'],
    }));

    const band = renderStaticContent(TEMPLATE, many);
    const ids = [...band.matchAll(/data-post-id="([^"]+)"/g)].map(match => match[1]);

    expect(ids).toEqual(['post-0', 'post-1', 'post-2', 'post-3', 'post-4', 'post-5']);
  });

  it('closes the index with an archive link naming the size of the archive', () => {
    // Last row of the list, not a note in the section header: beside the
    // titles it says what it leads to, and it gives the list a bottom edge.
    expect(html).toContain('<li class="blog-feed-end"><a href="/blog/">all 2 posts</a></li>');
    expect(html.indexOf('blog-feed-end')).toBeGreaterThan(html.indexOf('data-post-id="bare-post"'));
  });

  it('leaves the archive row unwired, so it is not mistaken for a post', () => {
    const endRow = /<li class="blog-feed-end">.*?<\/li>/s.exec(html)?.[0] ?? '';
    expect(endRow).not.toContain('data-blog-item');
    expect(endRow).not.toContain('data-post-id');
  });

  it('opens web social links in a new tab but not mailto links', () => {
    expect(html).toContain(
      '<a href="https://linkedin.example.com/in/ada" target="_blank" rel="noopener noreferrer" class="social-link">'
    );
    expect(html).toContain('<a href="mailto:ada@example.com" class="social-link">');
  });

  it('sorts timeline entries newest first and tags each category', () => {
    const order = [...html.matchAll(/<h3>([^<]+)<\/h3>/g)].map(match => match[1]);
    expect(order).toEqual(['Current Employer', 'Cert Issuer', 'Old Employer', 'Polytechnic']);
    expect(html).toContain('<div class="timeline-tag">certification</div>');
  });

  it("takes a card's category tag from the filter data.json names for it", () => {
    const data = createSiteData();
    data.config.filters = [
      { id: 'all', label: 'All' },
      { id: 'certification', label: 'Certs', tag: 'credential & licence' },
    ];
    const tagged = renderStaticContent(TEMPLATE, data);

    expect(tagged).toContain('<div class="timeline-tag">credential &amp; licence</div>');
    // A category no filter names keeps its own name, as the hard-coded map
    // of three categories did through its fallback.
    expect(tagged).toContain('<div class="timeline-tag">work</div>');
  });

  it('falls back to a filter id when it carries no tag of its own', () => {
    // `tag` is documented as defaulting to `id`, and the browser resolves it
    // the same way in `src/features/timeline`, so the prerendered tag and the
    // one hydration writes cannot disagree.
    const data = createSiteData();
    data.config.filters = [{ id: 'education', label: 'Schooling' }];

    expect(renderStaticContent(TEMPLATE, data)).toContain(
      '<div class="timeline-tag">education</div>'
    );
  });

  it('links each showcase card to its project page and eagerly loads early images', () => {
    expect(html).toContain('<a href="/projects/alpha/">Alpha &amp; Co</a>');
    expect(html).toContain('loading="eager"');
    expect(html).toContain('<span class="tech-badge">TypeScript</span>');
  });

  it('fills the footer brand and email', () => {
    expect(html).toContain('<span id="footer-brand">Ada &quot;A&amp;B&quot; O&#39;Hara</span>');
    expect(html).toContain('<a href="mailto:ada@example.com">ada@example.com</a>');
  });
});

describe('renderStaticContent copy slots', () => {
  /** data.json carrying every label a `data-copy` slot can name. */
  function labelled() {
    const data = createSiteData();
    data.config.sections = {
      timeline: { title: 'history', note: 'where I have been <br>' },
    };
    data.config.dragHint = 'pull me';
    data.config.searchLabel = 'Search the "timeline"';
    data.config.searchPlaceholder = 'Find an entry';
    return data;
  }

  it('fills each data-copy slot from the path it names, escaped', () => {
    const html = renderStaticContent(TEMPLATE, labelled());

    expect(html).toContain(
      '<h2 class="section-title" data-copy="sections.timeline.title">history</h2>'
    );
    expect(html).toContain(
      '<p class="section-note" data-copy="sections.timeline.note">where I have been &lt;br&gt;</p>'
    );
    expect(html).toContain(
      '<p class="timeline-hint" aria-hidden="true" data-copy="dragHint">pull me</p>'
    );
  });

  it('fills the search field label and placeholder as escaped attributes', () => {
    expect(renderStaticContent(TEMPLATE, labelled())).toContain(
      '<input type="search" id="timeline-search" aria-label="Search the &quot;timeline&quot;" placeholder="Find an entry" />'
    );
  });

  it('leaves a slot empty when data.json names no label for its path', () => {
    // The fixture carries no `sections`, `dragHint` or search copy at all.
    const html = renderStaticContent(TEMPLATE, createSiteData());

    expect(html).toContain('<h2 class="section-title" data-copy="sections.timeline.title"></h2>');
    expect(html).toContain('<p class="timeline-hint" aria-hidden="true" data-copy="dragHint"></p>');
  });

  it('leaves a path that resolves to nothing untouched rather than printing undefined', () => {
    const html = renderStaticContent(TEMPLATE, labelled());

    expect(html).toContain('<span data-copy="nothing.here"></span>');
    expect(html).not.toContain('undefined');
  });

  it('still labels the search field when data.json omits the label', () => {
    // An unlabelled search input is an a11y defect, so this one slot keeps a
    // generic floor in the builder instead of rendering empty.
    const html = renderStaticContent(TEMPLATE, createSiteData());

    expect(html).toContain('<input type="search" id="timeline-search" aria-label="Search" />');
    expect(html).not.toContain('placeholder=""');
  });
});
