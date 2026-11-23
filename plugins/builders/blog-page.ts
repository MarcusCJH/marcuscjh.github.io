import { escapeHtml } from '../lib/escape.ts';
import { formatPostDate } from '../lib/date.ts';
import { truncateDescription } from '../lib/text.ts';
import { BLOG_PATH, postPath, postUrl, siteContext } from '../lib/site.ts';
import type { SiteContext } from '../lib/site.ts';
import { orderedPosts, blogDescription, postCount } from '../lib/blog.ts';
import { renderStandalonePage } from './page-shell.ts';
import { breadcrumbList, buildBlogSchema, personStub } from './schema.ts';
import { counter, linkList, paginationNav, pillList } from './parts.ts';
import type {
  BlogPostingSchema,
  SiteData,
  BlogIndexPageSchema,
  BlogPost,
  BlogPostPageSchema,
} from '../types.ts';

/** Topics shown per post. See `pillList`. */
const TAG_LIMIT = 3;

/** Alt text for the site's default social card. */
function socialImageAlt(site: SiteContext): string {
  return site.jobTitle ? `${site.authorName} - ${site.jobTitle} Portfolio` : site.authorName;
}

/** Meta description for a post: its opening prose, trimmed to length. */
function postDescription(post: BlogPost): string {
  return truncateDescription(post.intro.join(' '));
}

/** The trail every blog page hangs off: the portfolio, then the index. */
function blogTrail(authorName: string, baseUrl: string): { name: string; item: string }[] {
  return [
    { name: `${authorName} portfolio`, item: `${baseUrl}/` },
    { name: 'Blog', item: `${baseUrl}${BLOG_PATH}` },
  ];
}

/** The post's topics, deduplicated and capped. */
function tagMarkup(post: BlogPost): string {
  return pillList({
    items: post.tags ?? [],
    className: 'blog-tags',
    label: 'Topics',
    limit: TAG_LIMIT,
  });
}

/**
 * The date, and on the post's own page the length with it.
 *
 * Reading time is a Medium artefact: of forty well-regarded writing indexes
 * surveyed, one shows it. It earns its place in the hero of the post the
 * reader has already opened — the commitment they are about to make — and
 * nowhere a post is being chosen.
 */
function metaLine(post: BlogPost, withReading = false): string {
  const reading =
    withReading && post.readingMinutes
      ? ` · <span class="blog-reading">${post.readingMinutes} min read</span>`
      : '';
  return `<time datetime="${escapeHtml(post.date)}">${escapeHtml(formatPostDate(post.date))}</time>${reading}`;
}

/** JSON-LD `@graph` (breadcrumbs + the `BlogPosting`) for one post page. */
export function buildBlogPostSchema(
  data: SiteData,
  post: BlogPost,
  dataModifiedIso: string
): BlogPostPageSchema {
  const { authorName, baseUrl } = siteContext(data);
  const canonicalUrl = postUrl(baseUrl, post.id);
  const entity: BlogPostingSchema = {
    '@type': 'BlogPosting',
    '@id': `${canonicalUrl}#post`,
    headline: post.title,
    description: postDescription(post),
    url: canonicalUrl,
    mainEntityOfPage: canonicalUrl,
    datePublished: post.date,
    dateModified: dataModifiedIso,
    ...(post.tags?.length ? { keywords: post.tags } : {}),
    // The syndicated copies, declared as the same work: this page is the
    // canonical one and Dev.to/Medium carry a republication of it.
    ...(post.links?.length ? { sameAs: post.links.map(link => link.url) } : {}),
    author: personStub(baseUrl, authorName),
    isPartOf: { '@id': `${baseUrl}/#blog` },
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [
      breadcrumbList([...blogTrail(authorName, baseUrl), { name: post.title, item: canonicalUrl }]),
      entity,
    ],
  };
}

/** JSON-LD `@graph` (breadcrumbs + the `Blog`) for the blog index. */
export function buildBlogIndexSchema(data: SiteData): BlogIndexPageSchema {
  const { authorName, baseUrl } = siteContext(data);
  return {
    '@context': 'https://schema.org',
    '@graph': [breadcrumbList(blogTrail(authorName, baseUrl)), buildBlogSchema(data)],
  };
}

export interface BlogPostPageOptions {
  data: SiteData;
  post: BlogPost;
  /** ISO timestamp of the last data.json change. */
  dataModifiedIso: string;
  /** Stylesheet href: the hashed asset in a build, the source file in dev. */
  cssHref: string;
  /**
   * The article, as written to `content/blog/<id>.html` by the sync.
   *
   * Spliced in unescaped: it is sanitised at sync time and committed to the
   * repository, the same trust level as data.json. Without it the page falls
   * back to the post's opening prose and sends the reader to Medium.
   */
  body?: string;
}

/** Render the standalone page for one post. */
export function renderBlogPost(options: BlogPostPageOptions): string {
  const { data, post, cssHref, dataModifiedIso } = options;
  const site = siteContext(data);
  const posts = orderedPosts(data);
  const postIndex = posts.findIndex(entry => entry.id === post.id);
  const body = options.body?.trim() ?? '';
  // With the article here the reader finishes on this site and Medium becomes
  // a footnote; without it the page stands on the opening prose and links on.
  const prose = body
    ? body
    : post.intro.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('\n          ');
  const linksHeading = body ? 'Also published on' : 'Read the full article';
  // Chronological, so the newest post has nothing newer and the oldest has
  // nothing older. These deliberately do not wrap the way the project pages
  // do: wrapping would label the oldest post as the newer one.
  const neighbours = [
    { offset: -1, label: 'Newer post' },
    { offset: 1, label: 'Older post' },
  ].flatMap(({ offset, label }) => {
    const target = posts[postIndex + offset];
    return target ? [{ href: postPath(target.id), label, title: target.title }] : [];
  });

  return renderStandalonePage({
    ...site,
    bodyClass: 'blog-page',
    pageTitle: `${post.title} | ${site.authorName}`,
    description: postDescription(post),
    canonicalUrl: postUrl(site.baseUrl, post.id),
    ogType: 'article',
    cssHref,
    // A post has no image of its own, so a shared link carries the site's
    // default card rather than nothing at all.
    imageUrl: site.socialImage,
    imageAlt: socialImageAlt(site),
    jsonLd: buildBlogPostSchema(data, post, dataModifiedIso),
    skipLinkText: 'Skip to article',
    brandLabel: `${site.authorName} portfolio home`,
    backHref: BLOG_PATH,
    backText: 'All posts',
    main: `<article>
        <header class="blog-hero shell">
          <p class="blog-eyebrow">Post <span>${counter(postIndex, posts.length)}</span></p>
          <h1>${escapeHtml(post.title)}</h1>
          <p class="blog-meta">${metaLine(post, true)}</p>
          ${tagMarkup(post)}
        </header>
        <div class="blog-body shell">
          ${prose}
        </div>
        <section class="blog-links shell" aria-labelledby="blog-links-title">
          <h2 id="blog-links-title">${escapeHtml(linksHeading)}</h2>
          <div class="blog-link-list">${linkList({
            links: post.links ?? [],
            className: 'blog-link',
            baseUrl: site.baseUrl,
            empty: 'This post is only published here.',
          })}</div>
        </section>
        ${paginationNav({
          className: 'blog-pagination',
          label: 'Adjacent posts',
          links: neighbours,
        })}
      </article>`,
  });
}

export interface BlogIndexPageOptions {
  data: SiteData;
  cssHref: string;
}

/** Render `/blog/`: every post, newest first. */
export function renderBlogIndex(options: BlogIndexPageOptions): string {
  const { data, cssHref } = options;
  const site = siteContext(data);
  const description = blogDescription(data);
  const posts = orderedPosts(data);

  const cards = posts
    .map(
      post => `<li>
            <article class="blog-card">
              <p class="blog-card-meta">${metaLine(post)}</p>
              <h2 class="blog-card-title"><a href="${escapeHtml(postPath(post.id))}">${escapeHtml(post.title)}</a></h2>
              ${tagMarkup(post)}
            </article>
          </li>`
    )
    .join('\n          ');

  return renderStandalonePage({
    ...site,
    bodyClass: 'blog-index-page',
    pageTitle: `Blog | ${site.authorName}`,
    description: truncateDescription(description),
    canonicalUrl: `${site.baseUrl}${BLOG_PATH}`,
    ogType: 'website',
    cssHref,
    imageUrl: site.socialImage,
    imageAlt: socialImageAlt(site),
    jsonLd: buildBlogIndexSchema(data),
    skipLinkText: 'Skip to the posts',
    brandLabel: `${site.authorName} portfolio home`,
    backHref: '/#blog-section',
    backText: 'Back to portfolio',
    main: `<header class="blog-index-hero shell">
        <p class="blog-eyebrow">Index <span>${escapeHtml(postCount(posts))}</span></p>
        <h1>Blog</h1>
        <p class="blog-index-lead">${escapeHtml(description)}</p>
      </header>
      <ol class="blog-list shell">
          ${cards}
      </ol>`,
  });
}
