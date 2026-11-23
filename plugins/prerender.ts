import type { Plugin } from 'vite';
import { findBundleStylesheet } from './bundle.ts';
import { dataModifiedIso, loadSiteData } from './site-data.ts';
import type { SiteData } from './types.ts';

/** What every prerendered page is built from. */
export interface PrerenderContext {
  /** data.json plus the synced post list, read once per build. */
  data: SiteData;
  /** The hashed stylesheet this build produced. */
  cssHref: string;
  /** ISO timestamp of the last data.json change. */
  dataModifiedIso: string;
}

export interface PrerenderedPage {
  /** Path inside `dist`, e.g. `blog/index.html`. */
  fileName: string;
  /** The finished document. */
  source: string;
}

export interface PrerenderPluginOptions {
  /** Vite plugin name, e.g. `site:blog-pages`. */
  name: string;
  /** What these pages are called in the build error, e.g. `blog pages`. */
  label: string;
  /** The pages to write, listed from the resolved build context. */
  pages: (context: PrerenderContext) => PrerenderedPage[];
}

/**
 * A build-only plugin that writes extra HTML documents into the bundle.
 *
 * The projects and the blog each need the same four steps — read the content,
 * find the hashed stylesheet, fail the build if it is missing, emit one asset
 * per page — so only the list of pages differs between them and that list is
 * the argument. The stylesheet is looked up before anything is rendered: a
 * page linking a stylesheet that is not there is worse than no page.
 */
export function prerenderPlugin(options: PrerenderPluginOptions): Plugin {
  return {
    name: options.name,
    apply: 'build',
    generateBundle(_options, bundle) {
      const cssHref = findBundleStylesheet(bundle);
      if (!cssHref) {
        this.error(`Unable to generate ${options.label}: the production CSS asset was not found.`);
        return;
      }

      const pages = options.pages({
        data: loadSiteData(),
        cssHref,
        dataModifiedIso: dataModifiedIso(),
      });
      for (const page of pages) {
        this.emitFile({ type: 'asset', fileName: page.fileName, source: page.source });
      }
    },
  };
}
