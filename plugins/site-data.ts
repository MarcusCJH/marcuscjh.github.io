import fs from 'node:fs';
import path from 'node:path';
import type { SiteData } from './types.ts';

/** Absolute path to the content file every generator reads from. */
export const DATA_PATH = path.resolve(import.meta.dirname, '../public/data.json');

/**
 * Directory holding everything the blog sync generates: `index.json` listing
 * the posts, and one `<id>.html` body per entry in it.
 *
 * All of it is kept out of `public/data.json` deliberately. That file is
 * hand-written, and the browser downloads it on every visit to the home page;
 * generated content there would mean a bot committing into a file the author
 * edits, and every visitor downloading prose only the build reads.
 */
export const BLOG_CONTENT_DIR = path.resolve(import.meta.dirname, '../content/blog');

const BLOG_INDEX_PATH = path.join(BLOG_CONTENT_DIR, 'index.json');

/**
 * Read and parse the site's content (re-read per call so dev picks up edits).
 *
 * The hand-written half comes from `public/data.json` and the generated post
 * list from `content/blog/index.json`; they are joined here, once, so every
 * generator downstream still sees one `SiteData` with a `blog` list on it.
 */
export function loadSiteData(): SiteData {
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf-8')) as SiteData;
  return { ...data, blog: loadBlogIndex() };
}

/** The post list, or none when the sync has never run. */
function loadBlogIndex(): SiteData['blog'] {
  return fs.existsSync(BLOG_INDEX_PATH)
    ? (JSON.parse(fs.readFileSync(BLOG_INDEX_PATH, 'utf-8')) as SiteData['blog'])
    : [];
}

/** The article body for a post, or '' when the sync has not written one. */
export function loadPostBody(id: string): string {
  const file = path.join(BLOG_CONTENT_DIR, `${id}.html`);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf-8').trim() : '';
}

/** Last modification time of data.json as an ISO timestamp. */
export function dataModifiedIso(): string {
  return fs.statSync(DATA_PATH).mtime.toISOString();
}

/** Last modification date of data.json as `YYYY-MM-DD`. */
export function dataModifiedDate(): string {
  return dataModifiedIso().split('T')[0] ?? '';
}
