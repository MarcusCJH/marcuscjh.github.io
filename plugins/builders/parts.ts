/**
 * The markup fragments the prerendered pages share.
 *
 * A case study and a post are different documents, but they are built out of
 * the same four pieces: a counter in the eyebrow, a row of labels, a list of
 * links, and the pair of links to the neighbouring entry. Each was written
 * twice with a different class name on it; here they are written once and
 * the class name is the argument.
 *
 * Every value is escaped on the way in, so the result is safe to splice into
 * a page shell.
 */

import { escapeHtml } from '../lib/escape.ts';

/** `03 / 07`: an item's place in its set, for a page's eyebrow. */
export function counter(index: number, total: number): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${pad(index + 1)} / ${pad(total)}`;
}

export interface PillListOptions {
  /** The labels, in order. Duplicates are dropped. */
  items: string[];
  /** Class on the `<ul>`. */
  className: string;
  /** Accessible name for the list, e.g. `Topics`. */
  label: string;
  /** Most labels to show; the rest are cut. */
  limit?: number;
}

/**
 * A row of short labels — a post's topics, a project's technologies.
 *
 * Deduplicated because the Medium sync repeats itself (one post carries
 * `AWS` twice), and capped because a row of boxes competing with the title
 * stops reading as a label and starts reading as a cloud.
 */
export function pillList(options: PillListOptions): string {
  const items = [...new Set(options.items)].slice(0, options.limit ?? Infinity);
  if (!items.length) {
    return '';
  }
  return `<ul class="${escapeHtml(options.className)}" aria-label="${escapeHtml(options.label)}">${items
    .map(item => `<li>${escapeHtml(item)}</li>`)
    .join('')}</ul>`;
}

export interface LinkListOptions {
  links: { text: string; url: string }[];
  /** Class on each link. The empty-state note uses `<className>-note`. */
  className: string;
  /** Site root, so a link back to this site is not labelled as external. */
  baseUrl: string;
  /** Prefix on each link's visible text, e.g. the project's title. */
  prefix?: string;
  /** Sentence shown instead when there are no links. */
  empty: string;
}

/**
 * The page's outbound links, or a note saying there are none.
 *
 * Anything off this site opens in a new tab and says so; a link back into
 * the site stays in the tab, because leaving is what the marker warns about.
 */
export function linkList(options: LinkListOptions): string {
  if (!options.links.length) {
    return `<p class="${escapeHtml(options.className)}-note">${escapeHtml(options.empty)}</p>`;
  }
  const prefix = options.prefix ? `${escapeHtml(options.prefix)}: ` : '';
  return options.links
    .map(link => {
      const external =
        /^https?:\/\//i.test(link.url) &&
        !(options.baseUrl && link.url.startsWith(options.baseUrl));
      const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a class="${escapeHtml(options.className)}" href="${escapeHtml(link.url)}"${attrs}><span>${prefix}${escapeHtml(link.text)}</span><span aria-hidden="true">${external ? 'External' : 'Open'}</span></a>`;
    })
    .join('');
}

export interface PaginationOptions {
  /** Class on the `<nav>`. */
  className: string;
  /** Accessible name for the nav, e.g. `Adjacent posts`. */
  label: string;
  /** The neighbours, in reading order. Entries without a target are skipped. */
  links: { href: string; label: string; title: string }[];
}

/**
 * The links to the entries either side of this one.
 *
 * Nothing is rendered when there are no neighbours: the blog's ends really
 * have none (the newest post has nothing newer), where the project pages
 * wrap around and always do.
 */
export function paginationNav(options: PaginationOptions): string {
  const links = options.links
    .map(
      link =>
        `<a href="${escapeHtml(link.href)}"><span>${escapeHtml(link.label)}</span><strong>${escapeHtml(link.title)}</strong></a>`
    )
    .join('');
  if (!links) {
    return '';
  }
  return `<nav class="${escapeHtml(options.className)} shell" aria-label="${escapeHtml(options.label)}">${links}</nav>`;
}
