import type { Plugin } from 'vite';
import { renderProjectPage } from './builders/project-page.ts';
import { prerenderPlugin } from './prerender.ts';

/**
 * Prerenders `dist/projects/<id>/index.html` for every showcase project,
 * linking the hashed production stylesheet from the current bundle.
 */
export function projectPagesPlugin(): Plugin {
  return prerenderPlugin({
    name: 'site:project-pages',
    label: 'project pages',
    pages: ({ data, cssHref, dataModifiedIso }) =>
      data.showcase.map((project, projectIndex) => ({
        fileName: `projects/${project.id}/index.html`,
        source: renderProjectPage({ data, project, projectIndex, cssHref, dataModifiedIso }),
      })),
  });
}
