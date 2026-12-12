import { describe, expect, it } from 'vitest';
import { cardLinks, linkValue, renderCardPage } from './card-page.ts';
import { createSiteData, parseJson } from '../test-fixtures.ts';
import type { CardPageSchema, SiteData } from '../types.ts';

const CSS = '/assets/index-abc123.css';

/**
 * The fixture's socials plus a GitHub entry, which the card lists by name,
 * and the `config.card` block the page and `scripts/sync_card.py` share.
 */
function cardSiteData(): SiteData {
  const data = createSiteData();
  data.social = [...data.social, { platform: 'GitHub', url: 'https://github.example.com/ada' }];
  data.config.card = {
    location: 'Singapore',
    photo: {
      source: 'https://example.invalid/photo.jpg',
      file: 'ada.webp',
      size: 400,
      alt: 'Ada at her desk',
    },
  };
  return data;
}

function render(mutate: (data: SiteData) => void = () => undefined): string {
  const data = cardSiteData();
  mutate(data);
  return renderCardPage({ data, cssHref: CSS });
}

describe('cardLinks', () => {
  it('resolves every url out of data.json, in reading order', () => {
    expect(cardLinks(cardSiteData(), 'https://example.com')).toEqual([
      { text: 'email', url: 'mailto:ada@example.com', value: 'ada@example.com' },
      {
        text: 'LinkedIn',
        url: 'https://linkedin.example.com/in/ada',
        value: 'linkedin.example.com/in/ada',
      },
      { text: 'GitHub', url: 'https://github.example.com/ada', value: 'github.example.com/ada' },
      { text: 'portfolio', url: 'https://example.com/', value: 'example.com' },
      { text: 'resume', url: 'https://resume.example.com/ada', value: 'resume.example.com/ada' },
    ]);
  });

  it('omits the resume when data.json carries no resumeUrl', () => {
    const data = cardSiteData();
    delete data.config.resumeUrl;
    expect(cardLinks(data, 'https://example.com').map(link => link.text)).not.toContain('resume');
  });

  it('falls back to config.email when the socials list has no Email entry', () => {
    const data = cardSiteData();
    data.social = data.social.filter(entry => entry.platform !== 'Email');
    expect(cardLinks(data, 'https://example.com')[0]).toEqual({
      text: 'email',
      url: 'mailto:ada@example.com',
      value: 'ada@example.com',
    });
  });

  it('drops a link the data does not carry rather than inventing one', () => {
    const data = cardSiteData();
    data.social = [];
    data.config.email = '';
    expect(cardLinks(data, 'https://example.com').map(link => link.text)).toEqual([
      'portfolio',
      'resume',
    ]);
  });
});

describe('linkValue', () => {
  it.each([
    ['mailto:ada@example.com', 'ada@example.com'],
    ['https://www.linkedin.com/in/ada', 'linkedin.com/in/ada'],
    ['https://github.com/Ada', 'github.com/Ada'],
    ['https://example.com/', 'example.com'],
    ['https://example.com', 'example.com'],
    ['/', '/'],
    ['/card/', '/card'],
  ])('shows %s as %s', (url, expected) => {
    expect(linkValue(url)).toBe(expected);
  });

  it('shows an unparseable url verbatim rather than dropping it', () => {
    expect(linkValue('https://[not a url')).toBe('https://[not a url');
  });

  // Two rows point at the same site; only the first needs to say which.
  it('names a page on this site by its path alone', () => {
    expect(linkValue('https://www.example.com/cv', 'example.com')).toBe('/cv');
    expect(linkValue('https://example.com/', 'example.com')).toBe('example.com');
    expect(linkValue('https://elsewhere.com/cv', 'example.com')).toBe('elsewhere.com/cv');
  });
});

describe('renderCardPage', () => {
  const html = render();

  it('renders a complete, canonical HTML document at /card/', () => {
    expect(html.startsWith('<!doctype html>\n<html lang="en-SG">')).toBe(true);
    expect(html.trimEnd().endsWith('</html>')).toBe(true);
    expect(html).toContain('<link rel="canonical" href="https://example.com/card/">');
    expect(html).toContain(`<link rel="stylesheet" href="${CSS}">`);
  });

  it('keeps the page out of search results, whatever data.json says', () => {
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).not.toContain('index, follow');
  });

  // Name, size and alt all come from config.card.photo, which is also what
  // the sync script crops to - so the page cannot reserve a box the file
  // does not fill, or point at one nothing was told to produce.
  it('opens with the portrait data.json names, at its reserved size', () => {
    expect(html).toContain(
      '<img class="card-avatar" src="/card/ada.webp" width="400" height="400" alt="Ada at her desk"'
    );
  });

  // config.title is the site's one job title. The hero, this line and the
  // vCard's TITLE all read it, so there is nothing here to keep in step.
  it('shows the name and the job title from config.title', () => {
    expect(html).toContain('<h1>Ada &quot;A&amp;B&quot; O&#39;Hara</h1>');
    expect(html).toContain('<p class="card-role">Engineer &amp; Architect</p>');
  });

  it('omits the role line when data.json carries no title', () => {
    const html = render(data => {
      data.config.title = '';
    });
    expect(html).not.toContain('card-role');
  });

  it('opens on the name alone when data.json names no portrait', () => {
    const html = render(data => delete data.config.card?.photo);
    expect(html).not.toContain('card-avatar');
    expect(html).not.toContain('og:image');
    expect(html).toContain('<h1>Ada &quot;A&amp;B&quot; O&#39;Hara</h1>');
  });

  it('links the vCard with no download attribute, so iOS previews it', () => {
    expect(html).toContain('<a class="card-save" href="/contact.vcf">Save contact</a>');
    expect(html).not.toMatch(/<a[^>]*\sdownload[\s=>]/);
  });

  it('renders each secondary link as a label and its destination', () => {
    expect(html).toContain(
      '<a class="card-link" href="mailto:ada@example.com"><span class="card-link-label">email</span><span class="card-link-value">ada@example.com</span></a>'
    );
    expect(html).toContain(
      '<a class="card-link" href="https://linkedin.example.com/in/ada"><span class="card-link-label">LinkedIn</span><span class="card-link-value">linkedin.example.com/in/ada</span></a>'
    );
    expect(html.match(/class="card-link"/g)).toHaveLength(5);
  });

  // The visitor came from a camera, so the back button is all the navigation
  // they have; a new tab takes it away where it is least replaceable.
  it('keeps every link in the same tab', () => {
    expect(html).not.toContain('target="_blank"');
  });

  // The name is the heading and the address is the first row; the shell's
  // footer would be the page saying both a second time.
  it('closes after the links, with no shell footer', () => {
    expect(html).not.toContain('doc-footer');
  });

  it('carries no phone number', () => {
    expect(html).not.toMatch(/tel:|\bphone\b/i);
  });

  it('needs no JavaScript', () => {
    expect(html).not.toContain('<script type="module"');
    expect(html.match(/<script/g)).toHaveLength(1);
  });

  it('embeds a JSON-LD graph with breadcrumbs and the contact page entity', () => {
    const match = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
    expect(match).not.toBeNull();
    const graph = parseJson<CardPageSchema>(match![1]!.replace(/\\u003c/g, '<'));
    expect(graph['@graph'][0]['@type']).toBe('BreadcrumbList');
    expect(graph['@graph'][0].itemListElement[1]!.item).toBe('https://example.com/card/');
    expect(graph['@graph'][1]).toMatchObject({
      '@type': 'ContactPage',
      '@id': 'https://example.com/card/#card',
      url: 'https://example.com/card/',
      about: { '@id': 'https://example.com/#person' },
    });
  });

  it('still renders a usable page when every link is missing', () => {
    const bare = render(data => {
      data.social = [];
      data.config.email = '';
      delete data.config.resumeUrl;
      data.seo.defaults = { ...data.seo.defaults, url: '' };
      data.config.website = '';
    });
    expect(bare).toContain('<link rel="canonical" href="/card/">');
    expect(bare).toContain(
      '<a class="card-link" href="/"><span class="card-link-label">portfolio</span><span class="card-link-value">/</span></a>'
    );
    expect(bare).toContain('href="/contact.vcf"');
  });
});
