import { escapeHtml } from '../lib/escape.ts';
import { renderStandalonePage } from './page-shell.ts';
import { truncateDescription } from '../lib/text.ts';
import { absoluteUrl } from '../lib/urls.ts';
import { CARD_PATH, siteContext } from '../lib/site.ts';
import { pageGraph, personStub, portfolioTrail } from './schema.ts';
import type { CardLink, CardPageSchema, ContactPageEntitySchema, SiteData } from '../types.ts';

/** The directory `scripts/sync_card.py` writes the portrait into. */
const CARD_PHOTO_DIR = '/card/';

/**
 * The portrait, as the page needs it: a src, an alt and the box to reserve.
 *
 * Returns null when data.json names no photo, in which case the page simply
 * opens on the name — better than an <img> pointing at a file that the sync
 * script was never told to produce.
 */
function cardPhoto(data: SiteData, authorName: string) {
  const photo = data.config.card?.photo;
  if (!photo?.file || !photo.size) {
    return null;
  }
  return {
    src: `${CARD_PHOTO_DIR}${photo.file}`,
    size: photo.size,
    alt: photo.alt || `${authorName}, photographed for this contact card`,
  };
}

export interface CardPageOptions {
  /** Full site data: every link on the card is resolved out of it. */
  data: SiteData;
  /** Href of the stylesheet to link (hashed asset in build, source file in dev). */
  cssHref: string;
}

/** One social entry by platform or name, case-insensitively. */
function socialUrl(data: SiteData, platform: string): string {
  const match = data.social.find(
    entry => (entry.platform || '').toLowerCase() === platform.toLowerCase()
  );
  return match?.url ?? '';
}

/**
 * The card's secondary links, in the order a visitor would want them.
 *
 * Every URL comes out of data.json — the socials, the site's own root and
 * `config.resumeUrl` — so the printed card can never point somewhere the
 * rest of the site has stopped pointing. An entry data.json does not carry
 * is dropped rather than guessed at: the resume link only appears because
 * `config.resumeUrl` is there to appear.
 *
 * No phone number is listed, and there is none in data.json to list.
 */
export function cardLinks(data: SiteData, baseUrl: string): CardLink[] {
  const email =
    socialUrl(data, 'Email') || (data.config.email ? `mailto:${data.config.email}` : '');
  const candidates = [
    { text: 'email', url: email },
    { text: 'LinkedIn', url: socialUrl(data, 'LinkedIn') },
    { text: 'GitHub', url: socialUrl(data, 'GitHub') },
    { text: 'portfolio', url: baseUrl ? `${baseUrl}/` : '/' },
    { text: 'resume', url: data.config.resumeUrl ?? '' },
  ];
  return candidates
    .filter(link => link.url !== '')
    .map(link => ({ ...link, value: linkValue(link.url, ownHost(baseUrl)) }));
}

/**
 * What a link's destination is called on the face of the card.
 *
 * A row saying only `LinkedIn` makes the reader tap to find out where they
 * are going; a row saying `linkedin.com/in/marcuschanjh` has already told
 * them, and is what a paper card would have printed. An address, a handle
 * and a domain are all just the URL with the parts nobody reads taken off:
 * the scheme, a `www.`, a trailing slash.
 *
 * Somewhere on this site is named by its path alone. Both of the rows that
 * point here would otherwise open with the same domain, and the second one
 * only repeats what the first has established — at the width of a phone
 * that repetition is what pushes the row onto two lines.
 *
 * A URL that will not parse is shown verbatim rather than dropped — it is
 * still a destination, and hiding it would hide the mistake with it.
 */
export function linkValue(url: string, ownHost = ''): string {
  if (url.startsWith('mailto:')) {
    return url.slice('mailto:'.length);
  }
  // Site-relative: the path is the whole of what there is to show. Asked the
  // way `lib/urls.ts` and `parts.ts` ask it, rather than by parsing against a
  // sentinel base and then reading the sentinel back out of the result.
  if (!/^https?:\/\//i.test(url)) {
    return url.replace(/(.)\/$/, '$1');
  }
  try {
    const { host, pathname } = new URL(url);
    const bare = bareHost(host);
    const path = pathname.replace(/\/$/, '');
    return bare === ownHost && path ? path : `${bare}${path}`;
  } catch {
    return url;
  }
}

/** A hostname without the `www.` nobody reads. */
function bareHost(host: string): string {
  return host.replace(/^www\./, '');
}

/** This site's own bare hostname, or '' when data.json names no site. */
function ownHost(baseUrl: string): string {
  try {
    return baseUrl ? bareHost(new URL(baseUrl).host) : '';
  } catch {
    return '';
  }
}

/**
 * The card's secondary links as rows: what it is, and where it goes.
 *
 * Every row stays in the same tab. The visitor arrived here from a camera,
 * so the back button is the whole of their navigation, and `target="_blank"`
 * takes it away exactly where it is least replaceable — a new tab is hardest
 * to notice, and hardest to get out of, on a phone. Keeping the browser's
 * default also leaves nothing to warn anyone about, which is how the row got
 * its destination back: the space that used to say `EXTERNAL` now says
 * `linkedin.com/in/marcuschanjh`.
 */
export function cardLinkList(links: CardLink[]): string {
  return links
    .map(
      link =>
        `<a class="card-link" href="${escapeHtml(link.url)}"><span class="card-link-label">${escapeHtml(link.text)}</span><span class="card-link-value">${escapeHtml(link.value)}</span></a>`
    )
    .join('');
}

/**
 * JSON-LD `@graph` (breadcrumbs + the contact page entity) for the card.
 *
 * Takes the data rather than a bag of values pulled out of it: the author,
 * the site root and the canonical URL are all one `siteContext` call away,
 * and passing them in only created a second place for them to be wrong.
 */
export function buildCardPageSchema(
  data: SiteData,
  pageTitle: string,
  description: string
): CardPageSchema {
  const { authorName, baseUrl } = siteContext(data);
  const canonicalUrl = `${baseUrl}${CARD_PATH}`;
  const entity: ContactPageEntitySchema = {
    '@type': 'ContactPage',
    '@id': `${canonicalUrl}#card`,
    name: pageTitle,
    description,
    url: canonicalUrl,
    mainEntityOfPage: canonicalUrl,
    about: personStub(baseUrl, authorName),
  };

  return pageGraph(
    [...portfolioTrail(authorName, baseUrl), { name: 'Contact card', item: canonicalUrl }],
    entity
  );
}

/**
 * Render `/card/`: the page the QR code on the printed name card resolves to.
 *
 * Mobile-first and script-free by necessity. Whoever lands here has just
 * pointed a phone camera at a piece of paper and wants one thing, so the
 * page is a photo, a name, a role and one full-width button; everything
 * else is below it.
 *
 * The button is a plain `<a href="/contact.vcf">` with no `download`
 * attribute, and that is load-bearing rather than an omission: iOS Safari
 * previews a navigated-to vCard and offers "Add to Contacts", where a
 * `download` turns it into a file in Downloads that Safari will not open.
 * Android downloads the file either way and hands it to Contacts when it is
 * opened, which is the platform's own behaviour and not something the page
 * has to narrate.
 *
 * The page is `noindex` and absent from the sitemap: it is a utility for
 * people holding the card, not something the site publishes.
 */
export function renderCardPage(options: CardPageOptions): string {
  const { data, cssHref } = options;
  const site = siteContext(data);
  const canonicalUrl = `${site.baseUrl}${CARD_PATH}`;
  const pageTitle = `${site.authorName} | Contact card`;
  // config.title is the site's one job title: the hero, this line, the
  // vCard's TITLE and the JSON-LD all read it, so they cannot disagree.
  const role = data.config.title || '';
  const photo = cardPhoto(data, site.authorName);
  const description = `Contact card for ${site.authorName}${role ? `, ${role}` : ''}. Save the vCard, or reach out by email, LinkedIn or GitHub.`;

  return renderStandalonePage({
    ...site,
    // The printed card carries this URL, so the page must stay out of search
    // results no matter what `seo.meta.robots` says for the rest of the site.
    robots: 'noindex',
    bodyClass: 'card-page',
    pageTitle,
    description: truncateDescription(description),
    canonicalUrl,
    ogType: 'profile',
    cssHref,
    imageUrl: photo ? absoluteUrl(photo.src, site.baseUrl) : '',
    imageAlt: photo?.alt ?? '',
    jsonLd: buildCardPageSchema(data, pageTitle, description),
    skipLinkText: 'Skip to contact card',
    brandLabel: `${site.authorName} portfolio home`,
    backHref: '/',
    backText: 'Portfolio',
    footer: false,
    main: `<article class="contact-card">
        <header class="card-head">
          ${photo ? `<img class="card-avatar" src="${photo.src}" width="${photo.size}" height="${photo.size}" alt="${escapeHtml(photo.alt)}" decoding="async" fetchpriority="high">` : ''}
          <h1>${escapeHtml(site.authorName)}</h1>
          ${role ? `<p class="card-role">${escapeHtml(role)}</p>` : ''}
        </header>
        <a class="card-save" href="/contact.vcf">Save contact</a>
        <nav class="card-links" aria-label="Other ways to reach ${escapeHtml(site.authorName)}">${cardLinkList(cardLinks(data, site.baseUrl))}</nav>
      </article>`,
  });
}
