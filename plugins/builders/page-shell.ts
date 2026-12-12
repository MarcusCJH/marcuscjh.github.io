import { escapeHtml, safeJsonLd } from '../lib/escape.ts';
import type { SiteContext } from '../lib/site.ts';

/**
 * What one page adds to the site-wide values.
 *
 * The shared half — the author's name, the site name, the theme colour, the
 * brand wordmark and the contact address — is `SiteContext`, so a caller
 * spreads the context in and names only what is particular to its page.
 */
export interface StandalonePageOptions extends SiteContext {
  /** Class on `<body>` — the per-page-type CSS hook. */
  bodyClass: string;
  /** `<title>`, reused as the Open Graph and Twitter title. */
  pageTitle: string;
  /** Meta description. Callers truncate it before passing it in. */
  description: string;
  /** Absolute canonical URL of this page. */
  canonicalUrl: string;
  /** `og:type` for this page (`article` for a case study or a post). */
  ogType: string;
  /** Stylesheet href: the hashed asset in a build, the source file in dev. */
  cssHref: string;
  /** Absolute social image URL. Empty omits every image tag. */
  imageUrl: string;
  /** Alt text for the social image. */
  imageAlt: string;
  /** JSON-LD document embedded in the head. */
  jsonLd: object;
  /** Label on the skip link, e.g. `Skip to article`. */
  skipLinkText: string;
  /** Accessible name for the brand link. */
  brandLabel: string;
  /** Target of the "back to the index" link in the chrome. */
  backHref: string;
  /** Label of that link. */
  backText: string;
  /** Pre-rendered inner HTML of `<main>`. */
  main: string;
  /**
   * Whether to close the page with the name-and-address footer. Default true.
   *
   * The contact card turns it off: there the name is the heading and the
   * address is the first row, so the footer is the page saying both twice.
   * Declared here rather than hidden in CSS so one file decides what the
   * document contains.
   */
  footer?: boolean;
}

/**
 * Render one standalone prerendered page.
 *
 * Every generated page outside `index.html` — the project case studies, the
 * blog index and each post — is this document with a different `main`.
 * Keeping the shell here means the head contract (canonical, Open Graph,
 * Twitter, JSON-LD, theme colour) is declared once and cannot drift between
 * page types, which is exactly what went wrong when only one of them existed.
 *
 * `main` is spliced in as-is: callers build it from escaped values, the same
 * contract the builders already follow for the home page.
 */
export function renderStandalonePage(options: StandalonePageOptions): string {
  const title = escapeHtml(options.pageTitle);
  const description = escapeHtml(options.description);
  const canonicalUrl = escapeHtml(options.canonicalUrl);
  const imageTags = options.imageUrl
    ? {
        openGraph: `<meta property="og:image" content="${escapeHtml(options.imageUrl)}"><meta property="og:image:alt" content="${escapeHtml(options.imageAlt)}">`,
        twitter: `<meta name="twitter:image" content="${escapeHtml(options.imageUrl)}"><meta name="twitter:image:alt" content="${escapeHtml(options.imageAlt)}">`,
      }
    : { openGraph: '', twitter: '' };
  const robotsTag = options.robots
    ? `    <meta name="robots" content="${escapeHtml(options.robots)}">`
    : '';
  const footerEmail = options.email
    ? `<a href="mailto:${escapeHtml(options.email)}">${escapeHtml(options.email)}</a>`
    : '';
  const footerMarkup =
    options.footer === false
      ? ''
      : `    <footer class="doc-footer shell"><span>${escapeHtml(options.authorName)}</span>${footerEmail}</footer>`;

  return `<!doctype html>
<html lang="${escapeHtml(options.lang)}">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title}</title>
    <meta name="description" content="${description}">
    <meta name="author" content="${escapeHtml(options.authorName)}">
${robotsTag}
    <meta name="theme-color" content="${escapeHtml(options.themeColor)}">
    <link rel="canonical" href="${canonicalUrl}">
    <link rel="icon" type="image/svg+xml" href="/favicon.svg">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=JetBrains+Mono:wght@300..700&display=swap">
    <link rel="stylesheet" href="${escapeHtml(options.cssHref)}">
    <meta property="og:type" content="${escapeHtml(options.ogType)}">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:site_name" content="${escapeHtml(options.siteName)}">
    <meta property="og:locale" content="${escapeHtml(options.locale)}">
    ${imageTags.openGraph}
    <meta name="twitter:card" content="${escapeHtml(options.twitterCard)}">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    ${imageTags.twitter}
    <script type="application/ld+json">${safeJsonLd(options.jsonLd)}</script>
  </head>
  <body class="${escapeHtml(options.bodyClass)}">
    <div class="field" aria-hidden="true"></div>
    <a class="skip-link" href="#main">${escapeHtml(options.skipLinkText)}</a>
    <header class="doc-nav">
      <a class="doc-brand" href="/" aria-label="${escapeHtml(options.brandLabel)}"><span aria-hidden="true"></span>${escapeHtml(options.brandText)}</a>
      <a class="doc-back" href="${escapeHtml(options.backHref)}">${escapeHtml(options.backText)}</a>
    </header>
    <main id="main" class="doc-main">
      ${options.main}
    </main>
${footerMarkup}
  </body>
</html>`;
}
