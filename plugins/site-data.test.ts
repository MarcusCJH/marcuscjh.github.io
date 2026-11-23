import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BLOG_CONTENT_DIR,
  DATA_PATH,
  dataModifiedDate,
  dataModifiedIso,
  loadPostBody,
  loadSiteData,
} from './site-data.ts';

describe('site-data', () => {
  it('points at the real public/data.json', () => {
    expect(DATA_PATH.split(path.sep).join('/')).toMatch(/\/public\/data\.json$/);
    expect(fs.existsSync(DATA_PATH)).toBe(true);
  });

  it('loads and parses the content file', () => {
    const data = loadSiteData();
    expect(data.config.name).toBeTruthy();
    expect(Array.isArray(data.showcase)).toBe(true);
    expect(data.showcase.length).toBeGreaterThan(0);
    expect(data.showcase.every(project => project.id.length > 0)).toBe(true);
  });

  it('keeps the generated blog out of the hand-written file', () => {
    const raw = JSON.parse(fs.readFileSync(DATA_PATH, 'utf-8')) as Record<string, unknown>;

    // data.json is the author's; nothing generated is written into it, and the
    // browser downloads it on every visit.
    expect(raw.blog).toBeUndefined();
  });

  it('joins the generated post list on, so one SiteData reaches every generator', () => {
    const index = path.join(BLOG_CONTENT_DIR, 'index.json');
    expect(fs.existsSync(index)).toBe(true);

    const data = loadSiteData();
    expect(data.blog).toEqual(JSON.parse(fs.readFileSync(index, 'utf-8')));
    expect(data.blog?.length).toBeGreaterThan(0);

    // Every listed post has the body the page is built from.
    for (const post of data.blog ?? []) {
      expect(loadPostBody(post.id).length).toBeGreaterThan(0);
    }
  });

  it('re-reads the file on every call', () => {
    expect(loadSiteData()).not.toBe(loadSiteData());
    expect(loadSiteData()).toEqual(loadSiteData());
  });

  it('reports the modification time as an ISO timestamp matching the file mtime', () => {
    const iso = dataModifiedIso();
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(iso).toBe(fs.statSync(DATA_PATH).mtime.toISOString());
  });

  it('reports the modification date as the YYYY-MM-DD prefix of the ISO timestamp', () => {
    expect(dataModifiedDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dataModifiedIso().startsWith(dataModifiedDate())).toBe(true);
  });
});
