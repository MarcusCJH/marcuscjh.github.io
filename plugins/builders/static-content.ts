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

/** Human label shown on a timeline card for each data.json category. */
const CATEGORY_LABELS: Record<string, string> = {
  work: 'work',
  education: 'education',
  certification: 'certification',
};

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
      const label = item.platform || item.name || item.url;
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
          <div class="timeline-tag">${escapeHtml(CATEGORY_LABELS[item.category] || item.category)}</div>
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
