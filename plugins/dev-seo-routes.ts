import type { ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { renderManifest } from './builders/manifest.ts';
import { renderProjectPage } from './builders/project-page.ts';
import { buildSitemap } from './builders/sitemap.ts';
import { renderBlogIndex, renderBlogPost } from './builders/blog-page.ts';
import { renderCardPage } from './builders/card-page.ts';
import { ERROR_PAGE_FILE, renderErrorPage } from './builders/error-page.ts';
import { dataModifiedDate, dataModifiedIso, loadPostBody, loadSiteData } from './site-data.ts';

/** Dev-server source path of the stylesheet the generated pages link. */
const DEV_CSS_HREF = '/src/styles/style.css';

/** Match `/<prefix>/<segment>` with or without a trailing slash. */
function matchChild(pathname: string, prefix: string): string | undefined {
  const match = new RegExp(`^/${prefix}/([^/]+)/?$`).exec(pathname);
  return match ? decodeURIComponent(match[1] ?? '') : undefined;
}

function sendHtml(res: ServerResponse, body: string): void {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(body);
}

/**
 * Serves the build-time generated routes (`/card/`, `/projects/<id>/`,
 * `/blog/`, `/blog/<id>/`, `/404.html`, `/manifest.json`, `/sitemap.xml`)
 * from the dev server so they can be previewed without a build.
 *
 * data.json is re-read per request, so editing content shows up on a reload
 * rather than needing the server restarted.
 */
export function devSeoRoutesPlugin(): Plugin {
  return {
    name: 'site:dev-seo-routes',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '').replace(/[?#].*$/, '');

        // The error page is generated now rather than sitting in publicDir,
        // so the dev server has to serve it like the other generated pages
        // or it would be previewable only after a build. It takes no
        // `cssHref`: the page carries its own inlined styles, because it has
        // to render on a path where no bundle has loaded.
        if (pathname === `/${ERROR_PAGE_FILE}`) {
          sendHtml(res, renderErrorPage(loadSiteData()));
          return;
        }

        if (!/^\/(projects|blog|card)(\/|$)/.test(pathname)) {
          next();
          return;
        }
        const data = loadSiteData();

        // Both spellings, because the QR code's URL has no trailing slash
        // and GitHub Pages is the only thing that redirects one to the other.
        if (pathname === '/card' || pathname === '/card/') {
          sendHtml(res, renderCardPage({ data, cssHref: DEV_CSS_HREF }));
          return;
        }

        if (pathname === '/blog' || pathname === '/blog/') {
          sendHtml(res, renderBlogIndex({ data, cssHref: DEV_CSS_HREF }));
          return;
        }

        const postId = matchChild(pathname, 'blog');
        const post = postId ? data.blog.find(entry => entry.id === postId) : undefined;
        if (post) {
          sendHtml(
            res,
            renderBlogPost({
              data,
              post,
              cssHref: DEV_CSS_HREF,
              dataModifiedIso: dataModifiedIso(),
              body: loadPostBody(post.id),
            })
          );
          return;
        }

        const projectId = matchChild(pathname, 'projects');
        const projectIndex = projectId
          ? data.showcase.findIndex(entry => entry.id === projectId)
          : -1;
        const project = data.showcase[projectIndex];
        if (project) {
          sendHtml(
            res,
            renderProjectPage({
              data,
              project,
              projectIndex,
              cssHref: DEV_CSS_HREF,
              dataModifiedIso: dataModifiedIso(),
            })
          );
          return;
        }

        next();
      });

      server.middlewares.use('/manifest.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(renderManifest(loadSiteData()));
      });

      server.middlewares.use('/sitemap.xml', (_req, res) => {
        res.setHeader('Content-Type', 'application/xml');
        res.end(buildSitemap(loadSiteData(), dataModifiedDate()));
      });
    },
  };
}
