import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ERROR_PAGE_FILE, errorPageStyles, renderErrorPage } from './error-page.ts';
import { createSiteData } from '../test-fixtures.ts';

const TOKENS_CSS = fs.readFileSync(
  path.resolve(import.meta.dirname, '../../src/styles/tokens.css'),
  'utf-8'
);

describe('renderErrorPage', () => {
  const html = renderErrorPage(createSiteData());

  it('names the file GitHub Pages serves for an unresolved path', () => {
    expect(ERROR_PAGE_FILE).toBe('404.html');
  });

  it('takes the brand, the theme colour and the language from data.json', () => {
    expect(html).toContain('<html lang="en-SG">');
    expect(html).toContain('<meta name="theme-color" content="#c6f24e">');
    expect(html).toContain('<title>404 — Not found | tester</title>');
    expect(html).toContain('<p class="eyebrow">tester / error</p>');
  });

  it('escapes the brand wherever it appears', () => {
    const data = createSiteData();
    data.config.name = 'a & b';
    const escaped = renderErrorPage(data);
    expect(escaped).toContain('<title>404 — Not found | a &amp; b</title>');
    expect(escaped).toContain('<p class="eyebrow">a &amp; b / error</p>');
  });

  it('stays out of search results', () => {
    expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
  });

  it('renders with no app bundle, no stylesheet asset and no script', () => {
    // GitHub Pages serves this document for any depth of unresolved path, so
    // anything it loaded relatively would 404 in turn.
    expect(html).not.toContain('/assets/');
    expect(html).not.toContain('<script');
    expect(html).not.toMatch(/<link rel="stylesheet" href="(?!https:\/\/fonts\.)/);
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg">');
  });

  it('inlines the real token file rather than a copy of its values', () => {
    // The point of the refactor: the tokens in the page are the bytes of
    // `src/styles/tokens.css`, so they cannot drift from the rest of the site.
    expect(html).toContain(TOKENS_CSS.trim());
    expect(errorPageStyles()).toContain(TOKENS_CSS.trim());
  });

  it('overrides only the page inset the full-bleed layout sets to zero', () => {
    expect(TOKENS_CSS).toContain('--gutter: 0px;');
    // Unlayered, so it outranks `@layer tokens` without an `!important`.
    const pageRules = errorPageStyles().split('--gutter: 0px;')[1] ?? '';
    expect(pageRules).toContain('--gutter: clamp(16px, 4vw, 40px);');
    expect(pageRules).not.toContain('@layer');
  });

  it('keeps the copy and the two ways out', () => {
    expect(html).toContain('<h1 class="code">404</h1>');
    expect(html).toContain(
      'This path does not resolve. It may have moved, or it may never have existed.'
    );
    expect(html).toContain('<span class="command">locate .</span>');
    expect(html).toContain('no such file or directory');
    expect(html).toContain('<a class="btn btn-primary" href="/">Back to homepage</a>');
    expect(html).toContain(
      '<a class="btn btn-ghost" href="/#showcase-section">Browse projects</a>'
    );
  });

  it('leaves no whitespace between the prompt and the caret', () => {
    // A space there would show as a gap before the blinking block.
    expect(html).toContain(
      '<span class="prompt" aria-hidden="true">~</span><span class="caret" aria-hidden="true"></span>'
    );
  });

  it('resolves every token the page rules use', () => {
    const css = errorPageStyles();
    const used = new Set([...css.matchAll(/var\((--[\w-]+)\)/g)].map(match => match[1]));
    expect(used.size).toBeGreaterThan(0);
    for (const token of used) {
      expect(css).toContain(`${token}:`);
    }
  });
});
