import { escapeHtml } from '../lib/escape.ts';
import { orderedPosts, postCount } from '../lib/blog.ts';
import { formatPostDate } from '../lib/date.ts';
import { BLOG_PATH, postPath, projectPath, siteContext } from '../lib/site.ts';
import type { SiteData } from '../types.ts';

/**
 * How many posts the home page's blog band carries.
 *
 * The band is a sample of the writing, not the index of it. Every band on
 * the page is one screen tall, and a list that grew by a row with every
 * post published is the one thing that would make the home page longer each
 * time. `/blog/` is the index, and the last row of the band says how many
 * posts are there.
 *
 * Six because six is what fits. Measured: a row is 88px up to about 1440px
 * wide and grows with `--blog-title` after that (122px at 3440px), against
 * a body row of the band that is the screen less the header and the padding.
 * Seven rows fit from 1920px up, five at 1024x768; six is the count that
 * fills the band at a laptop size without overflowing it. Raising this past
 * what fits does not make the band taller -- `--screen-min` caps it -- it
 * pushes rows out of sight, which is worse than linking to the index.
 */
const BAND_POSTS = 6;

/**
 * Human label on a timeline card's category tag.
 *
 * data.json owns this: `config.filters` names each category and its `tag` is
 * documented as the text on a card's tag, defaulting to the `id`. This was a
 * three-entry map in code saying the same thing, which meant renaming a tag
 * in data.json changed the filter button and the tag the browser writes, and
 * left the prerendered tag saying the old word until hydration replaced it.
 *
 * Resolved exactly as `tagFor` in `src/features/timeline` resolves it, so the
 * markup the build ships and the markup the browser rewrites agree. A
 * category data.json names no filter for keeps its own name, which is what
 * the map's `|| item.category` fallback already did.
 */
function categoryLabel(data: SiteData, category: string): string {
  return data.config.filters?.find(filter => filter.id === category)?.tag ?? category;
}

function renderNavigation(data: SiteData): string {
  return data.navigation
    .filter(item => item.enabled)
    .map(item => {
      const target = item.id === 'home' ? 'hero-section' : `${item.id}-section`;
      return `<a class="nav-item" href="#${escapeHtml(target)}"><span>${escapeHtml(item.title)}</span></a>`;
    })
    .join('\n');
}

function renderSocialLinks(data: SiteData): string {
  return data.social
    .map(item => {
      const label = item.platform || item.url;
      const external = item.url.startsWith('mailto:')
        ? ''
        : ' target="_blank" rel="noopener noreferrer"';
      return `<a href="${escapeHtml(item.url)}"${external} class="social-link"><span>${escapeHtml(label)}</span></a>`;
    })
    .join('\n');
}

function renderTimeline(data: SiteData): string {
  return [...data.timeline]
    .sort((a, b) => b.order - a.order)
    .map((item, index) => {
      const dates = `${escapeHtml(item.startDate)}${item.endDate ? ` — ${escapeHtml(item.endDate)}` : ''}`;
      return `<article class="timeline-item visible" data-category="${escapeHtml(item.category)}" style="--item-index: ${index}">
        <div class="timeline-dot ${escapeHtml(item.category)}" aria-hidden="true"></div>
        <div class="timeline-content">
          <div class="timeline-date">${dates}</div>
          <h3>${escapeHtml(item.company)}</h3>
          <p>${escapeHtml(item.title)}</p>
          <div class="timeline-tag">${escapeHtml(categoryLabel(data, item.category))}</div>
        </div>
      </article>`;
    })
    .join('\n');
}

/**
 * The home page's blog band: one row for each of the newest `BAND_POSTS`,
 * then the archive link that closes the index.
 *
 * An index rather than a reading surface. The opening paragraph and the
 * topics are in the dialog a row opens and on the post's own page, so the
 * home page stays scannable however many posts there are. Nothing renders
 * these rows a second time: `src/features/blog` wires the ones written
 * here, and the reading window fetches the post's own page.
 *
 * The archive link is the last row rather than a note in the section header:
 * beside the list it names what it leads to and how big it is, and it gives
 * the index a bottom edge instead of stopping mid-air. It carries no
 * `data-blog-item`, so `initBlog` walks straight past it.
 */
function renderBlog(data: SiteData): string {
  const rows = orderedPosts(data)
    .slice(0, BAND_POSTS)
    .map(post => {
      const href = postPath(post.id);
      // `data-post-id` is the hook the browser wires to. The link is the
      // control and is written here, so a row works without JavaScript, for
      // a crawler and in a new tab; the browser only intercepts it.
      return `<li>
            <article class="blog-row" data-blog-item data-post-id="${escapeHtml(post.id)}">
              <time class="blog-row-date" datetime="${escapeHtml(post.date)}">${escapeHtml(formatPostDate(post.date))}</time>
              <h3 class="blog-row-title"><a href="${href}">${escapeHtml(post.title)}</a></h3>
            </article>
          </li>`;
    })
    .join('\n');

  return `${rows}
          <li class="blog-feed-end"><a href="${BLOG_PATH}">all ${escapeHtml(postCount(data.blog))}</a></li>`;
}

function renderShowcase(data: SiteData): string {
  return data.showcase
    .map((project, index) => {
      const description = project.modalContent?.description || '';
      const title = `<a href="${projectPath(project.id)}">${escapeHtml(project.title)}</a>`;
      const media = project.backgroundImage
        ? `<img class="showcase-media" src="${escapeHtml(project.backgroundImage)}" alt="${escapeHtml(project.title)} project preview" loading="${index < 3 ? 'eager' : 'lazy'}" decoding="async">`
        : '';
      const tech = project.technologies?.length
        ? `<div class="tech-stack">${project.technologies.map(item => `<span class="tech-badge">${escapeHtml(item)}</span>`).join('')}</div>`
        : '';
      return `<article class="showcase-card">
        <div class="showcase-image">${media}<div class="showcase-overlay" aria-hidden="true"></div><span class="showcase-index" aria-hidden="true"></span></div>
        <div class="showcase-content">
          <h3 class="showcase-title"><span>${title}</span></h3>
          ${description ? `<p class="showcase-description">${escapeHtml(description)}</p>` : ''}
          ${tech}
        </div>
      </article>`;
    })
    .join('\n');
}

/**
 * Accessible name for the timeline search field when data.json names none.
 *
 * The one piece of copy here with a code-side floor, because an unlabelled
 * search input is an accessibility defect rather than a missing nicety: a
 * screen reader would announce it as just "search". Every other label simply
 * renders empty when data.json omits it.
 */
const SEARCH_LABEL_FALLBACK = 'Search';

/**
 * Resolve a dotted `data-copy` path against `config`, e.g.
 * `sections.timeline.title`.
 *
 * Returns '' for anything missing or non-string, so a path naming a label
 * data.json does not carry leaves the element empty rather than printing
 * `undefined` into the page.
 */
function copyAt(config: SiteData['config'], path: string): string {
  const value = path
    .split('.')
    .reduce<unknown>(
      (node, key) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[key]
          : undefined,
      config
    );
  return typeof value === 'string' ? value : '';
}

/**
 * Fill every `data-copy="<path>"` element with the label at that path.
 *
 * These labels — the section headings and notes, the scroll cue, the drag
 * hint — used to be written out as literals in index.html *as well as* in
 * data.json, byte for byte, with the runtime overwriting one with the other
 * on load. Two spellings of the same string with nothing to keep them in
 * step. The path now lives in the markup and the words only in data.json,
 * and `src/features/copy` reads the same attribute at runtime, so the
 * prerendered text and the hydrated text come from one place.
 *
 * Matches only empty elements: the attribute marks where a label goes, so
 * anything already filled is not ours to overwrite.
 */
function fillCopySlots(html: string, config: SiteData['config']): string {
  return html.replace(
    /<(\w+)([^>]*\sdata-copy="([^"]+)"[^>]*)><\/\1>/g,
    (whole, tag: string, attrs: string, path: string) => {
      const text = copyAt(config, path);
      return text ? `<${tag}${attrs}>${escapeHtml(text)}</${tag}>` : whole;
    }
  );
}

/**
 * Fill the empty placeholders in `index.html` with the content from data.json
 * so the home page is meaningful before any JavaScript runs.
 */
export function renderStaticContent(html: string, data: SiteData): string {
  const { config } = data;
  const { authorName: name } = siteContext(data);

  const textReplacements = new Map([
    [
      '<span class="brand-text"></span>',
      `<span class="brand-text">${escapeHtml(config.name)}</span>`,
    ],
    ['<p class="loading-logo"></p>', `<p class="loading-logo">${escapeHtml(config.name)}</p>`],
    [
      '<span class="hero-handle-text"></span>',
      `<span class="hero-handle-text">${escapeHtml(config.name)}</span>`,
    ],
    ['<h1 class="hero-title"></h1>', `<h1 class="hero-title">${escapeHtml(name)}</h1>`],
    [
      '<p class="hero-role-title"></p>',
      `<p class="hero-role-title">${escapeHtml(config.title)}</p>`,
    ],
    [
      '<p class="hero-role-sub"></p>',
      `<p class="hero-role-sub">${escapeHtml(config.subtitle)}</p>`,
    ],
    ['<p class="hero-lead"></p>', `<p class="hero-lead">${escapeHtml(config.summary || '')}</p>`],
  ]);
  for (const [placeholder, content] of textReplacements) {
    html = html.replace(placeholder, content);
  }

  html = html.replace(
    '<!-- Navigation items are loaded from data.json -->',
    renderNavigation(data)
  );
  html = html.replace('<!-- Social links are loaded from data.json -->', renderSocialLinks(data));
  html = html.replace('<!-- Timeline items are loaded from data.json -->', renderTimeline(data));
  html = html.replace('<!-- Projects are loaded from data.json -->', renderShowcase(data));
  html = html.replace('<!-- Posts are loaded from data.json -->', renderBlog(data));

  html = fillCopySlots(html, config);

  // The search field is the only slot whose copy is attributes rather than
  // text, so it is filled here instead of through `data-copy`: one element
  // does not justify a second convention.
  html = html.replace(
    '<input type="search" id="timeline-search" />',
    `<input type="search" id="timeline-search" aria-label="${escapeHtml(
      config.searchLabel || SEARCH_LABEL_FALLBACK
    )}"${
      config.searchPlaceholder ? ` placeholder="${escapeHtml(config.searchPlaceholder)}"` : ''
    } />`
  );

  html = html.replace(
    '<span id="footer-brand"></span>',
    `<span id="footer-brand">${escapeHtml(name)}</span>`
  );
  if (config.email) {
    html = html.replace(
      '<span id="footer-meta"></span>',
      `<span id="footer-meta"><a href="mailto:${escapeHtml(config.email)}">${escapeHtml(config.email)}</a></span>`
    );
  }

  return html;
}
