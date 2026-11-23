import { describe, expect, it } from 'vitest';
import { createSiteData } from '../test-fixtures.ts';
import { postPath, postUrl, projectPath, projectUrl, siteContext } from './site.ts';

describe('siteContext', () => {
  it('resolves the shared values from data.json', () => {
    const site = siteContext(createSiteData());
    expect(site).toEqual({
      authorName: 'Ada "A&B" O\'Hara',
      brandText: 'tester',
      jobTitle: 'Engineer & Architect',
      baseUrl: 'https://example.com',
      siteName: 'Ada | Portfolio',
      themeColor: '#c6f24e',
      email: 'ada@example.com',
      locale: 'en_SG',
      lang: 'en-SG',
      robots: 'index, follow',
      twitterCard: 'summary_large_image',
      socialImage: 'https://example.com/showcase/hero&main.png',
    });
  });

  it('falls back to the handle, the website and the brand colour', () => {
    const data = createSiteData();
    delete data.config.real_name;
    delete data.config.email;
    delete data.seo.defaults!.url;
    delete data.seo.meta!.themeColor;
    expect(siteContext(data)).toMatchObject({
      authorName: 'tester',
      baseUrl: 'https://fallback.example.com',
      themeColor: '#c6f24e',
      email: '',
    });
  });

  it('prefers the site name data.json gives over the derived one', () => {
    expect(siteContext(createSiteData()).siteName).toBe('Ada | Portfolio');
    const data = createSiteData();
    delete data.seo.openGraph!.site_name;
    expect(siteContext(data).siteName).toBe(String.raw`Ada "A&B" O'Hara | Portfolio`);
  });

  it('falls back to the standard head values when data.json names none', () => {
    const data = createSiteData();
    delete data.seo.openGraph!.locale;
    delete data.seo.defaults!.robots;
    delete data.seo.defaults!.twitter;
    delete data.seo.meta!.robots;
    delete data.seo.twitter;
    delete data.seo.defaults!.image;
    expect(siteContext(data)).toMatchObject({
      locale: 'en_SG',
      lang: 'en-SG',
      robots: '',
      twitterCard: 'summary_large_image',
      socialImage: '',
    });
  });
});

describe('page paths', () => {
  it('encodes the id and keeps the trailing slash', () => {
    expect(postPath('a b/c')).toBe('/blog/a%20b%2Fc/');
    expect(projectPath('a b/c')).toBe('/projects/a%20b%2Fc/');
  });

  it('hangs the absolute urls off the base url', () => {
    expect(postUrl('https://example.com', 'first-post')).toBe(
      'https://example.com/blog/first-post/'
    );
    expect(projectUrl('https://example.com', 'alpha')).toBe('https://example.com/projects/alpha/');
  });
});
