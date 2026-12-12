import type { Plugin } from 'vite';
import { renderCardPage } from './builders/card-page.ts';
import { prerenderPlugin } from './prerender.ts';

/**
 * Prerenders `dist/card/index.html`, the page the QR code on the printed
 * name card resolves to, linking the hashed production stylesheet.
 *
 * Its own plugin rather than a page inside another one: `/card/` is a fixed
 * single path carrying a different contract from the content pages — one
 * URL that can never move, and `noindex` instead of the site's robots rule.
 */
export function cardPagePlugin(): Plugin {
  return prerenderPlugin({
    name: 'site:card-page',
    label: 'contact card page',
    pages: ({ data, cssHref }) => [
      { fileName: 'card/index.html', source: renderCardPage({ data, cssHref }) },
    ],
  });
}
