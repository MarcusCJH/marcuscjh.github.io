import type { ServerResponse } from 'node:http';
import type { Plugin, Rollup } from 'vite';
import { renderBlogIndex, renderBlogPost } from './builders/blog-page.ts';
import { renderCardPage } from './builders/card-page.ts';
import { ERROR_PAGE_FILE, renderErrorPage } from './builders/error-page.ts';
import { renderManifest } from './builders/manifest.ts';
import { renderProjectPage } from './builders/project-page.ts';
import { buildSitemap } from './builders/sitemap.ts';
import { dataModifiedDate, dataModifiedIso, loadPostBody, loadSiteData } from './site-data.ts';
import type { SiteData } from './types.ts';

/**
 * Every document the site generates beside `index.html`, listed once, and the
 * one plugin that delivers them.
 *
 * The list used to exist twice: once as a plugin per group of pages that
 * emitted them into the bundle, and again as a dev-server middleware that
 * re-derived the same routes with its own regexes so they could be previewed
 * without a build. Nothing made the two agree — a page added to the build was
 * a 404 in dev until someone remembered the other file, and the dev routes
 * had already grown spellings (`/card` without the slash) that the build knew
 * nothing about. One catalogue, two deliveries: `generateBundle` writes all of
 * it, `configureServer` serves whichever document the request asks for.
 */

/** One generated document: where it lands, and how to produce it. */
export interface GeneratedDocument {
  /** Path inside `dist`, e.g. `blog/index.html`. */
  fileName: string;
  /**
   * The finished document. A function rather than a string so the dev server
   * can match a request against the catalogue without rendering the site.
   */
  render: () => string;
}

/** Dev-server source path of the stylesheet the generated pages link. */
export const DEV_CSS_HREF = '/src/styles/style.css';

/** Content type per generated extension; nothing else is one of ours. */
const CONTENT_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  json: 'application/json',
  xml: 'application/xml',
};

/**
 * The catalogue, for a build that produced `cssHref`.
 *
 * `404.html` is in here with the rest even though it ignores `cssHref` and
 * inlines its own styles: it has to render on a path where no bundle has
 * loaded. A build with no stylesheet is broken whatever that page does, so
 * gating it on one too costs nothing and keeps one list.
 */
export function siteDocuments(data: SiteData, cssHref: string): GeneratedDocument[] {
  const modifiedIso = dataModifiedIso();
  const modifiedDate = dataModifiedDate();
  return [
    { fileName: 'manifest.json', render: () => renderManifest(data) },
    { fileName: 'sitemap.xml', render: () => buildSitemap(data, modifiedDate) },
    { fileName: ERROR_PAGE_FILE, render: () => renderErrorPage(data) },
    { fileName: 'card/index.html', render: () => renderCardPage({ data, cssHref }) },
    { fileName: 'blog/index.html', render: () => renderBlogIndex({ data, cssHref }) },
    ...data.blog.map(post => ({
      fileName: `blog/${post.id}/index.html`,
      render: () =>
        renderBlogPost({
          data,
          post,
          cssHref,
          dataModifiedIso: modifiedIso,
          body: loadPostBody(post.id),
        }),
    })),
    ...data.showcase.map((project, projectIndex) => ({
      fileName: `projects/${project.id}/index.html`,
      render: () =>
        renderProjectPage({ data, project, projectIndex, cssHref, dataModifiedIso: modifiedIso }),
    })),
  ];
}

/**
 * Href of the production stylesheet in the current bundle. Every generated
 * page links the same hashed asset, so it is resolved once per build.
 *
 * @returns The root-relative href, or '' when the bundle has no stylesheet.
 */
function bundleStylesheet(bundle: Rollup.OutputBundle): string {
  const asset = Object.values(bundle).find(
    item => item.type === 'asset' && item.fileName.endsWith('.css')
  );
  return asset ? `/${asset.fileName}` : '';
}

/** The request path a generated file answers to: `blog/index.html` → `/blog/`. */
function urlPath(fileName: string): string {
  return `/${fileName.replace(/index\.html$/, '')}`;
}

/** The file extension of a path, or '' when it has none. */
function extensionOf(pathname: string): string {
  return /\.([^./]+)$/.exec(pathname)?.[1] ?? '';
}

/**
 * Normalise a request url for comparison against `urlPath`: query and
 * fragment off, percent-escapes decoded, and a trailing slash on anything
 * that is not a file name — so `/card` and `/card/` are the same path, which
 * matters because the QR code on the printed card omits the slash and only
 * GitHub Pages redirects one spelling to the other.
 *
 * @returns The path, or undefined when the url is not one we could generate.
 */
function requestPath(url: string): string | undefined {
  const pathname = url.replace(/[?#].*$/, '');
  let decoded: string;
  try {
    decoded = pathname.split('/').map(decodeURIComponent).join('/');
  } catch {
    return undefined; // A malformed escape is nothing we generate.
  }
  const extension = extensionOf(decoded);
  if (extension) {
    // Everything generated is html, json or xml. Bailing here keeps the
    // middleware off the dev server's hot path: module and asset requests
    // are the bulk of the traffic and never reach the catalogue.
    return extension in CONTENT_TYPES ? decoded : undefined;
  }
  return decoded.endsWith('/') ? decoded : `${decoded}/`;
}

function send(res: ServerResponse, document: GeneratedDocument): void {
  const type = CONTENT_TYPES[extensionOf(document.fileName)];
  if (type) {
    res.setHeader('Content-Type', type);
  }
  res.end(document.render());
}

/**
 * Emits the generated documents into the bundle on build, and serves them
 * from the dev server on `vite dev`.
 *
 * The stylesheet is resolved before anything is rendered: a page linking a
 * stylesheet that is not there is worse than no page. In dev, data.json is
 * re-read per request, so editing content shows up on a reload rather than
 * needing the server restarted.
 */
export function siteDocumentsPlugin(): Plugin {
  return {
    name: 'site:documents',

    generateBundle(_options, bundle) {
      const cssHref = bundleStylesheet(bundle);
      if (!cssHref) {
        this.error('Unable to generate the site pages: the production CSS asset was not found.');
        return;
      }
      for (const document of siteDocuments(loadSiteData(), cssHref)) {
        this.emitFile({ type: 'asset', fileName: document.fileName, source: document.render() });
      }
    },

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = requestPath(req.url ?? '');
        const document = path
          ? siteDocuments(loadSiteData(), DEV_CSS_HREF).find(
              entry => urlPath(entry.fileName) === path
            )
          : undefined;
        if (!document) {
          next();
          return;
        }
        send(res, document);
      });
    },
  };
}
