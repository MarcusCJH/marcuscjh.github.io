import type { Plugin } from 'vite';
import { ERROR_PAGE_FILE, renderErrorPage } from './builders/error-page.ts';
import { prerenderPlugin } from './prerender.ts';

/**
 * Generates `dist/404.html`, the page GitHub Pages serves for every path that
 * does not resolve.
 *
 * It used to be a hand-maintained file in `public/`, which made it the one
 * page on the site whose brand, theme colour and language were literals --
 * and the only one carrying its own copy of the design tokens. It is built
 * from data.json here instead, like every other page.
 *
 * `prerenderPlugin` because the steps are its steps: read the content once,
 * render, emit into the bundle. The `cssHref` it resolves goes unused -- this
 * page inlines its CSS rather than linking the hashed asset -- but a build
 * that produced no stylesheet is broken whatever this page does, so failing
 * on it costs nothing and keeps the four generators identical.
 */
export function errorPagePlugin(): Plugin {
  return prerenderPlugin({
    name: 'site:error-page',
    label: 'the 404 page',
    pages: ({ data }) => [{ fileName: ERROR_PAGE_FILE, source: renderErrorPage(data) }],
  });
}
