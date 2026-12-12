import type { ServerResponse } from 'node:http';
import type { Plugin, Rollup, ViteDevServer } from 'vite';
import { describe, expect, it, vi } from 'vitest';
import { renderManifest } from './builders/manifest.ts';
import { buildSitemap } from './builders/sitemap.ts';
import { renderErrorPage } from './builders/error-page.ts';
import { DEV_CSS_HREF, siteDocuments, siteDocumentsPlugin } from './documents.ts';
import { dataModifiedDate, loadSiteData } from './site-data.ts';
import { hookFunction, runGenerateBundle } from './test-fixtures.ts';

const CSS_BUNDLE = {
  'assets/index-abc.js': { type: 'chunk', fileName: 'assets/index-abc.js' },
  'assets/index-abc.css': { type: 'asset', fileName: 'assets/index-abc.css' },
} as unknown as Rollup.OutputBundle;

const CSS_HREF = '/assets/index-abc.css';

/** The file names the catalogue produces from the real data.json, in order. */
function expectedFileNames(): string[] {
  const data = loadSiteData();
  return [
    'manifest.json',
    'sitemap.xml',
    '404.html',
    'card/index.html',
    'blog/index.html',
    ...data.blog.map(post => `blog/${post.id}/index.html`),
    ...data.showcase.map(project => `projects/${project.id}/index.html`),
  ];
}

describe('siteDocuments', () => {
  it('lists every document the site generates beside index.html', () => {
    const documents = siteDocuments(loadSiteData(), CSS_HREF);
    expect(documents.map(document => document.fileName)).toEqual(expectedFileNames());
  });

  it('renders nothing until asked, so the dev server can match a path cheaply', () => {
    // Construction touches no builder: every entry is a thunk.
    const documents = siteDocuments(loadSiteData(), CSS_HREF);
    for (const document of documents) {
      expect(typeof document.render).toBe('function');
    }
  });

  it('links the hashed stylesheet from every page but the 404', () => {
    const documents = siteDocuments(loadSiteData(), CSS_HREF);
    for (const document of documents) {
      if (!document.fileName.endsWith('.html')) {
        continue;
      }
      const source = document.render();
      expect(source.startsWith('<!doctype html>')).toBe(true);
      if (document.fileName === '404.html') {
        // Deliberately self-contained: it renders where no bundle has loaded.
        expect(source).not.toContain(CSS_HREF);
        expect(source).toContain('@layer tokens');
      } else {
        expect(source).toContain(`<link rel="stylesheet" href="${CSS_HREF}">`);
      }
    }
  });

  it('points every page at its own canonical url', () => {
    const data = loadSiteData();
    const sources = new Map(
      siteDocuments(data, CSS_HREF).map(document => [document.fileName, document.render()] as const)
    );
    expect(sources.get('blog/index.html')).toContain('href="https://marcuscjh.com/blog/"');
    const post = data.blog[0];
    if (post) {
      expect(sources.get(`blog/${post.id}/index.html`)).toContain(
        `<link rel="canonical" href="https://marcuscjh.com/blog/${post.id}/">`
      );
    }
    const project = data.showcase[0];
    if (project) {
      expect(sources.get(`projects/${project.id}/index.html`)).toContain(
        `<link rel="canonical" href="https://marcuscjh.com/projects/${project.id}/">`
      );
    }
  });

  it('builds the data documents from data.json', () => {
    const data = loadSiteData();
    const sources = new Map(
      siteDocuments(data, CSS_HREF).map(document => [document.fileName, document.render()] as const)
    );
    expect(sources.get('manifest.json')).toBe(renderManifest(data));
    expect(sources.get('sitemap.xml')).toBe(buildSitemap(data, dataModifiedDate()));
    expect(sources.get('404.html')).toBe(renderErrorPage(data));
  });
});

describe('siteDocumentsPlugin on build', () => {
  it('runs in both modes under one name, so build and dev cannot drift', () => {
    const plugin = siteDocumentsPlugin();
    expect(plugin.name).toBe('site:documents');
    expect(plugin.apply).toBeUndefined();
  });

  it('emits one asset per document in the catalogue', () => {
    const { emitFile, error, files } = runGenerateBundle(siteDocumentsPlugin(), CSS_BUNDLE);
    expect(error).not.toHaveBeenCalled();
    const emitted = files();
    expect(emitted.map(file => file.fileName)).toEqual(expectedFileNames());
    for (const file of emitted) {
      expect(file.type).toBe('asset');
      expect(file.source.length).toBeGreaterThan(0);
    }
    expect(emitFile).toHaveBeenCalledTimes(emitted.length);
  });

  it('ignores JS chunks when looking for the stylesheet', () => {
    const bundle = {
      'a.css': { type: 'chunk', fileName: 'a.css' },
    } as unknown as Rollup.OutputBundle;
    const { emitFile, error } = runGenerateBundle(siteDocumentsPlugin(), bundle);
    expect(error).toHaveBeenCalledTimes(1);
    expect(emitFile).not.toHaveBeenCalled();
  });

  it('reports an error and emits nothing when there is no CSS asset', () => {
    const { emitFile, error } = runGenerateBundle(siteDocumentsPlugin(), {});
    expect(error).toHaveBeenCalledWith(
      'Unable to generate the site pages: the production CSS asset was not found.'
    );
    expect(emitFile).not.toHaveBeenCalled();
  });

  it('propagates the failure when this.error throws, as Rollup does', () => {
    expect(() =>
      runGenerateBundle(siteDocumentsPlugin(), {}, message => {
        throw new Error(message);
      })
    ).toThrow('production CSS asset was not found');
  });
});

type Middleware = (req: { url?: string }, res: ServerResponse, next: () => void) => void;

/** Install the plugin's dev middleware against a fake connect stack. */
function middleware(plugin: Plugin = siteDocumentsPlugin()): Middleware {
  const mounted: Middleware[] = [];
  const server = {
    middlewares: { use: (fn: Middleware) => mounted.push(fn) },
  } as unknown as ViteDevServer;
  void hookFunction(plugin.configureServer).call({} as never, server);
  expect(mounted).toHaveLength(1);
  return mounted[0]!;
}

function request(url: string | undefined) {
  const res = {
    setHeader: vi.fn<(name: string, value: string) => void>(),
    end: vi.fn<(body: string) => void>(),
  };
  const next = vi.fn();
  middleware()({ url }, res as unknown as ServerResponse, next);
  return {
    next,
    type: res.setHeader.mock.calls[0]?.[1],
    body: String(res.end.mock.calls[0]?.[0]),
    served: res.end.mock.calls.length === 1,
  };
}

describe('siteDocumentsPlugin on the dev server', () => {
  const data = loadSiteData();
  const post = data.blog[0]!;
  const project = data.showcase[0]!;

  it.each([
    ['/card/', 'text/html; charset=utf-8'],
    ['/blog/', 'text/html; charset=utf-8'],
    [`/blog/${post.id}/`, 'text/html; charset=utf-8'],
    [`/projects/${project.id}/`, 'text/html; charset=utf-8'],
    ['/404.html', 'text/html; charset=utf-8'],
    ['/manifest.json', 'application/json'],
    ['/sitemap.xml', 'application/xml'],
  ])('serves %s as %s', (url, type) => {
    const { next, body, type: served } = request(url);
    expect(next).not.toHaveBeenCalled();
    expect(served).toBe(type);
    expect(body.length).toBeGreaterThan(0);
  });

  it('serves the dev stylesheet rather than a hashed asset', () => {
    expect(request('/card/').body).toContain(`<link rel="stylesheet" href="${DEV_CSS_HREF}">`);
  });

  // The QR code on the printed card has no trailing slash, so the unslashed
  // spelling has to work here as it does on GitHub Pages.
  it.each(['/card', '/card/', '/card/?utm=print', '/card#top'])('serves %s', url => {
    expect(request(url).next).not.toHaveBeenCalled();
  });

  it.each([`/projects/${project.id}`, `/blog/${post.id}?x=1`, '/blog'])(
    'accepts %s without its trailing slash',
    url => {
      expect(request(url).next).not.toHaveBeenCalled();
    }
  );

  it('decodes percent-encoded ids', () => {
    const encoded = [...project.id].map(c => `%${c.charCodeAt(0).toString(16)}`).join('');
    expect(request(`/projects/${encoded}/`).served).toBe(true);
  });

  it.each([
    undefined,
    '/',
    '/projects/',
    '/projects/does-not-exist/',
    '/projects/a/b/',
    '/card/extra/',
    '/blog/nope/',
    '/not-404.html',
    '/other/alpha/',
    '/src/main.ts',
    '/contact.vcf',
    '/assets/index-abc.css',
    '/bad/%zz/',
  ])('passes %s through to the next middleware', url => {
    const { next, served } = request(url);
    expect(next).toHaveBeenCalledTimes(1);
    expect(served).toBe(false);
  });
});
