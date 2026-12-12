import fs from 'node:fs';
import path from 'node:path';
import { escapeHtml } from '../lib/escape.ts';
import { siteContext } from '../lib/site.ts';
import type { SiteData } from '../types.ts';

/**
 * The design system's own token file, read from disk at build time.
 *
 * This page has to render with no app bundle and no JavaScript: GitHub Pages
 * serves it for every path that does not resolve, including deep ones where a
 * relative asset href would point at a directory that was never there. So the
 * CSS is inlined rather than linked -- but inlined *from the real
 * definitions*. It used to be a hand-copied subset carrying the comment
 * "keep the two in step", which they already were not: the copy had drifted
 * on both font stacks. A plugin runs in Vite's Node context, so it can read
 * the file the rest of the site compiles, which is one definition again.
 */
const TOKENS_PATH = path.resolve(import.meta.dirname, '../../src/styles/tokens.css');

/**
 * The page's own rules: everything that is not a token.
 *
 * Still bespoke, and deliberately not the site's stylesheet. The 404 is one
 * centred screen with a headline, a terminal transcript and two buttons; it
 * shares the ink, the type and the hairline grid with the site and none of
 * its layout, so pulling in the layout and component layers would inline
 * tens of kilobytes of rules for sections this page does not have. Every
 * value below that the design system already names is taken from it -- the
 * type steps, the 8px space scale, the motion duration and easing, the two
 * acid mixes -- so what is left here is only the shape of this one page.
 *
 * Unlayered on purpose: `tokens.css` declares `@layer tokens`, and an
 * unlayered rule outranks any layer, so the `--gutter` override below lands
 * without an `!important` or a second layer statement.
 */
const PAGE_CSS = `/* The 404 is a centred card, not the full-bleed site, so it keeps the page
   inset the layout tokens set to zero. */
:root {
  --gutter: clamp(16px, 4vw, 40px);
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  min-height: 100svh;
  display: grid;
  align-content: center;
  padding: var(--gutter);
  background: var(--ink-900);
  color: var(--fg);
  font-family: var(--font-display);
  font-size: 1rem;
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}

/* Same ambient 12-column hairline grid as the main site. */
.field {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

.field::before {
  content: '';
  position: absolute;
  inset: 0;
  width: min(100%, 1440px);
  margin-inline: auto;
  background-image: repeating-linear-gradient(
    to right,
    var(--line-faint) 0 1px,
    transparent 1px calc(100% / 12)
  );
}

main {
  position: relative;
  z-index: 1;
  width: min(100%, 1440px);
  margin-inline: auto;
}

.eyebrow {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--step--2);
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--fg-faint);
}

.code {
  margin: -0.08em 0 0;
  font-size: clamp(5rem, 22vw, 15rem);
  font-weight: 620;
  font-stretch: 84%;
  letter-spacing: -0.05em;
  line-height: 0.84;
}

.lede {
  max-width: 48ch;
  margin: 0 0 var(--s-6);
  padding-top: var(--s-4);
  border-top: 1px solid var(--line);
  color: var(--fg-muted);
}

.terminal {
  display: inline-block;
  margin-bottom: var(--s-6);
  padding: var(--s-3) var(--s-4);
  background: var(--ink-850);
  border: 1px solid var(--line);
  border-left: 2px solid var(--acid);
  font-family: var(--font-mono);
  font-size: var(--step--1);
  color: var(--fg-muted);
}

.terminal div + div {
  margin-top: var(--s-1);
}

.prompt {
  color: var(--acid);
  margin-right: 0.75ch;
}

.command {
  color: var(--fg);
}

.caret {
  display: inline-block;
  width: 0.55ch;
  height: 1.05em;
  vertical-align: text-bottom;
  background: var(--acid);
  animation: caret 1.05s steps(1, end) infinite;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2);
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 0.7ch;
  min-height: 44px;
  padding-inline: var(--s-4);
  border: 1px solid var(--line-strong);
  font-family: var(--font-mono);
  font-size: var(--step--1);
  letter-spacing: 0.03em;
  color: var(--fg);
  text-decoration: none;
  transition:
    color var(--dur-1) var(--ease-out),
    background-color var(--dur-1) var(--ease-out),
    border-color var(--dur-1) var(--ease-out);
}

.btn-primary {
  background: var(--acid);
  border-color: var(--acid);
  color: var(--on-acid);
}

.btn-primary:hover {
  background: color-mix(in oklab, var(--acid) 86%, white);
}

.btn-ghost:hover {
  color: var(--acid);
  border-color: var(--acid-dim);
  background: var(--acid-wash);
}

:focus-visible {
  outline: 2px solid var(--acid);
  outline-offset: 2px;
  box-shadow: 0 0 0 4px var(--ink-900);
}

@keyframes caret {
  0%,
  49% {
    opacity: 1;
  }
  50%,
  100% {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }

  .caret {
    opacity: 1;
  }
}`;

/** Path inside `dist`. GitHub Pages serves this file for every unresolved URL. */
export const ERROR_PAGE_FILE = '404.html';

/** The tokens and the page's rules, as one stylesheet to inline. */
export function errorPageStyles(): string {
  return `${fs.readFileSync(TOKENS_PATH, 'utf-8').trim()}\n\n${PAGE_CSS}`;
}

/**
 * Render `404.html`: the page GitHub Pages serves for any path that does not
 * resolve.
 *
 * Standalone by necessity -- its own `<style>`, root-absolute asset hrefs and
 * no script -- because the URL it is served for is unknown and may be any
 * depth. What it *says* is not standalone: the brand, the theme colour and
 * the language all come out of data.json like every other generated page, so
 * renaming the handle or the accent cannot leave this one page behind.
 *
 * `noindex, nofollow`: a 404 that is indexed competes with the pages that do
 * resolve, and its outbound links are the site's own nav, already crawled.
 */
export function renderErrorPage(data: SiteData): string {
  const { brandText, themeColor, lang } = siteContext(data);
  const brand = escapeHtml(brandText);

  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="${escapeHtml(themeColor)}">
    <title>404 — Not found | ${brand}</title>
    <meta name="robots" content="noindex, nofollow">
    <link rel="icon" type="image/svg+xml" href="/favicon.svg">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=JetBrains+Mono:wght@300..700&display=swap">
    <style>
${errorPageStyles()}
    </style>
  </head>

  <body>
    <div class="field" aria-hidden="true"></div>

    <main>
      <p class="eyebrow">${brand} / error</p>
      <h1 class="code">404</h1>
      <p class="lede">
        This path does not resolve. It may have moved, or it may never have existed.
      </p>

      <div class="terminal">
        <div><span class="prompt" aria-hidden="true">~</span><span class="command">locate .</span></div>
        <div>no such file or directory</div>
        <div><span class="prompt" aria-hidden="true">~</span><span class="caret" aria-hidden="true"></span></div>
      </div>

      <div class="actions">
        <a class="btn btn-primary" href="/">Back to homepage</a>
        <a class="btn btn-ghost" href="/#showcase-section">Browse projects</a>
      </div>
    </main>
  </body>
</html>`;
}
