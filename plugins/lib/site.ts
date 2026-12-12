/**
 * The site-wide values and URL shapes every generator resolves out of
 * data.json.
 *
 * Each of these was worked out separately in the schema builders, the
 * prerendered pages and the sitemap, which is how the `@id` bases and the
 * `real_name || name` fallback came to be written five times over. Resolved
 * once here they cannot disagree, and the page URLs stay in one place: a
 * post or project path is a public URL, so changing one is a decision, not
 * an edit in four files.
 */

import { absoluteUrl, normalizeBaseUrl } from './urls.ts';
import type { SiteData } from '../types.ts';

/** Brand colour used when data.json carries no `seo.meta.themeColor`. */
const DEFAULT_THEME_COLOR = '#c6f24e';

/** Open Graph locale used when data.json carries no `seo.openGraph.locale`. */
const DEFAULT_LOCALE = 'en_SG';

/** Twitter card type used when data.json names none. */
const DEFAULT_TWITTER_CARD = 'summary_large_image';

/** Path of the blog index, relative to the site root. */
export const BLOG_PATH = '/blog/';

/** Path the project case studies live under, relative to the site root. */
export const PROJECTS_PATH = '/projects/';

/**
 * Path of the contact card, relative to the site root.
 *
 * A printed name card carries a QR code pointing at this exact URL, so it
 * is the one path on this site that cannot be renamed once it has shipped.
 */
export const CARD_PATH = '/card/';

export interface SiteContext {
  /** The owner's full name, used for bylines and author metadata. */
  authorName: string;
  /** The handle shown as the brand wordmark. */
  brandText: string;
  /** The owner's job title, or '' when data.json has none. */
  jobTitle: string;
  /** Absolute site root with no trailing slash, so `${baseUrl}/x` is safe. */
  baseUrl: string;
  /** `og:site_name`, and the suffix on every generated `<title>`. */
  siteName: string;
  /** Theme colour from data.json, or the brand default. */
  themeColor: string;
  /** Contact address, or '' when data.json has none. */
  email: string;
  /** `og:locale`, e.g. `en_SG`. */
  locale: string;
  /** The same locale as an HTML language tag, e.g. `en-SG`. */
  lang: string;
  /** The `robots` directive every page carries. */
  robots: string;
  /** `twitter:card` type. */
  twitterCard: string;
  /**
   * Absolute URL of the default social image, or '' when there is none.
   *
   * Absolute because a relative `og:image` is not resolved by most scrapers;
   * `absoluteUrl` passes a URL that is already absolute straight through.
   */
  socialImage: string;
}

/**
 * Resolve the shared site values from data.json.
 *
 * The head values below (locale, robots, the Twitter card, the social image)
 * were each written into the page shell as a literal, which made data.json's
 * own copy of them decorative: editing `seo.openGraph.locale` changed the
 * home page and left every prerendered page saying the old thing. The
 * fallbacks are the values data.json currently carries, so a file without
 * them still generates the same site.
 */
export function siteContext(data: SiteData): SiteContext {
  const { config, seo } = data;
  const authorName = config.real_name || config.name;
  const baseUrl = normalizeBaseUrl(seo.defaults?.url || config.website || '');
  const locale = seo.openGraph?.locale || DEFAULT_LOCALE;
  return {
    authorName,
    brandText: config.name,
    jobTitle: config.title || '',
    baseUrl,
    siteName: seo.openGraph?.site_name || `${authorName} | Portfolio`,
    themeColor: seo.meta?.themeColor || DEFAULT_THEME_COLOR,
    email: config.email || '',
    locale,
    lang: locale.replace('_', '-'),
    // Mirrors buildHeadTags, so the home page and the generated pages cannot
    // tell crawlers two different things.
    robots: seo.meta?.robots || seo.defaults?.robots || '',
    twitterCard: seo.twitter?.card || seo.defaults?.twitter?.card || DEFAULT_TWITTER_CARD,
    socialImage: absoluteUrl(seo.defaults?.image || '', baseUrl),
  };
}

/**
 * The site's own document title: the owner's name and their job title.
 *
 * `config.title` is the single job title on the site. This used to be
 * written out again as `seo.defaults.title` and a third time as
 * `seo.meta.title`, so changing the role meant changing it in three places
 * and the two that were missed went on telling search engines the old one.
 * Both overrides still work and keep their own precedence per caller; with
 * neither set this is the answer, and it cannot disagree with the hero, the
 * contact card or the vCard.
 */
export function documentTitle(data: SiteData): string {
  const { config } = data;
  return [config.real_name || config.name, config.title].filter(Boolean).join(' | ');
}

/** Site-root-relative path of one post's page. */
export function postPath(id: string): string {
  return `${BLOG_PATH}${encodeURIComponent(id)}/`;
}

/** Site-root-relative path of one project's case study. */
export function projectPath(id: string): string {
  return `${PROJECTS_PATH}${encodeURIComponent(id)}/`;
}

/** Absolute URL of one post's page. */
export function postUrl(baseUrl: string, id: string): string {
  return `${baseUrl}${postPath(id)}`;
}

/** Absolute URL of one project's case study. */
export function projectUrl(baseUrl: string, id: string): string {
  return `${baseUrl}${projectPath(id)}`;
}
