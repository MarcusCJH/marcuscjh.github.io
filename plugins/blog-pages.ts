import type { Plugin } from 'vite';
import { renderBlogIndex, renderBlogPost } from './builders/blog-page.ts';
import { prerenderPlugin } from './prerender.ts';
import { loadPostBody } from './site-data.ts';

/**
 * Prerenders `dist/blog/index.html` and `dist/blog/<id>/index.html` for
 * every post in the synced index, linking the hashed production stylesheet.
 */
export function blogPagesPlugin(): Plugin {
  return prerenderPlugin({
    name: 'site:blog-pages',
    label: 'blog pages',
    pages: ({ data, cssHref, dataModifiedIso }) => [
      { fileName: 'blog/index.html', source: renderBlogIndex({ data, cssHref }) },
      ...data.blog.map(post => ({
        fileName: `blog/${post.id}/index.html`,
        source: renderBlogPost({
          data,
          post,
          cssHref,
          dataModifiedIso,
          body: loadPostBody(post.id),
        }),
      })),
    ],
  });
}
