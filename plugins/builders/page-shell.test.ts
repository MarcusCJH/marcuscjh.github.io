import { describe, expect, it } from 'vitest';
import { renderStandalonePage } from './page-shell.ts';
import type { StandalonePageOptions } from './page-shell.ts';

function options(overrides: Partial<StandalonePageOptions> = {}): StandalonePageOptions {
  return {
    bodyClass: 'blog-page',
    pageTitle: 'Title & "quoted"',
    description: 'A description with <angle> brackets.',
    authorName: "Ada O'Hara",
    jobTitle: 'Engineer',
    baseUrl: 'https://example.com',
    locale: 'en_SG',
    lang: 'en-SG',
    robots: 'index, follow',
    twitterCard: 'summary_large_image',
    socialImage: '',
    canonicalUrl: 'https://example.com/blog/post/',
    ogType: 'article',
    themeColor: '#c6f24e',
    cssHref: '/assets/index-abc.css',
    siteName: 'Ada | Portfolio',
    imageUrl: '',
    imageAlt: '',
    jsonLd: { '@type': 'BlogPosting', headline: 'Title & </script>' },
    skipLinkText: 'Skip to article',
    brandText: 'ada.dev',
    brandLabel: 'Ada portfolio home',
    backHref: '/blog/',
    backText: 'All posts',
    email: 'ada@example.com',
    main: '<article><h1>Heading</h1></article>',
    ...overrides,
  };
}

describe('renderStandalonePage', () => {
  const html = renderStandalonePage(options());

  it('renders a complete HTML document', () => {
    expect(html.startsWith('<!doctype html>\n<html lang="en-SG">')).toBe(true);
    expect(html.trimEnd().endsWith('</html>')).toBe(true);
    expect(html).toContain('<body class="blog-page">');
  });

  it('escapes every interpolated value, in text and in attributes', () => {
    expect(html).toContain('<title>Title &amp; &quot;quoted&quot;</title>');
    expect(html).toContain('<meta name="author" content="Ada O&#39;Hara">');
    expect(html).toContain(
      '<meta name="description" content="A description with &lt;angle&gt; brackets.">'
    );
  });

  it('splices main in as given', () => {
    expect(html).toContain('<article><h1>Heading</h1></article>');
  });

  it('sets the canonical, the stylesheet and the declared og:type', () => {
    expect(html).toContain('<link rel="canonical" href="https://example.com/blog/post/">');
    expect(html).toContain('<link rel="stylesheet" href="/assets/index-abc.css">');
    expect(html).toContain('<meta property="og:type" content="article">');
    expect(html).toContain('<meta property="og:url" content="https://example.com/blog/post/">');
  });

  it('reuses the page title for the Open Graph and Twitter titles', () => {
    const titles = html.match(/content="Title &amp; &quot;quoted&quot;"/g);
    expect(titles).toHaveLength(2);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
  });

  it('escapes the JSON-LD so the payload cannot close the script element', () => {
    expect(html).toContain('"headline":"Title & \\u003c/script>"');
    expect(html).not.toContain('</script>"}');
  });

  it('omits every image tag when there is no image', () => {
    expect(html).not.toContain('og:image');
    expect(html).not.toContain('twitter:image');
  });

  it('emits both image tags when there is one', () => {
    const withImage = renderStandalonePage(
      options({ imageUrl: 'https://example.com/a&b.png', imageAlt: 'A & B' })
    );
    expect(withImage).toContain(
      '<meta property="og:image" content="https://example.com/a&amp;b.png"><meta property="og:image:alt" content="A &amp; B">'
    );
    expect(withImage).toContain(
      '<meta name="twitter:image" content="https://example.com/a&amp;b.png"><meta name="twitter:image:alt" content="A &amp; B">'
    );
  });

  it('renders the chrome: skip link, brand, back link and footer', () => {
    expect(html).toContain('<a class="skip-link" href="#main">Skip to article</a>');
    expect(html).toContain(
      '<a class="doc-brand" href="/" aria-label="Ada portfolio home"><span aria-hidden="true"></span>ada.dev</a>'
    );
    expect(html).toContain('<a class="doc-back" href="/blog/">All posts</a>');
    expect(html).toContain('<a href="mailto:ada@example.com">ada@example.com</a>');
  });

  it('leaves the footer without a dead mailto link when there is no address', () => {
    const noEmail = renderStandalonePage(options({ email: '' }));
    expect(noEmail).not.toContain('mailto:');
    expect(noEmail).toContain(
      '<footer class="doc-footer shell"><span>Ada O&#39;Hara</span></footer>'
    );
  });

  // The contact card closes on its own, so the shell leaves the footer out
  // rather than emitting it for a stylesheet to hide.
  it('omits the footer entirely when a page asks for none', () => {
    const html = renderStandalonePage(options({ footer: false }));
    expect(html).not.toContain('doc-footer');
    expect(html).not.toContain('mailto:');
    expect(html).toContain('</main>');
  });
});
