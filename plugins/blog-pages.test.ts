import type { Rollup } from 'vite';
type OutputBundle = Rollup.OutputBundle;
import { describe, expect, it } from 'vitest';
import { loadSiteData } from './site-data.ts';
import { runGenerateBundle } from './test-fixtures.ts';
import { blogPagesPlugin } from './blog-pages.ts';

function run(bundle: OutputBundle, errorImpl?: (message: string) => void) {
  return runGenerateBundle(blogPagesPlugin(), bundle, errorImpl);
}

const CSS_BUNDLE = {
  'assets/index-abc.js': { type: 'chunk', fileName: 'assets/index-abc.js' },
  'assets/index-abc.css': { type: 'asset', fileName: 'assets/index-abc.css' },
} as unknown as OutputBundle;

describe('blogPagesPlugin', () => {
  it('is a build-only plugin', () => {
    const plugin = blogPagesPlugin();
    expect(plugin.name).toBe('site:blog-pages');
    expect(plugin.apply).toBe('build');
  });

  it('emits the index plus one page per post, linking the hashed stylesheet', () => {
    const { emitFile, error, files: emitted } = run(CSS_BUNDLE);
    const data = loadSiteData();
    expect(error).not.toHaveBeenCalled();
    expect(emitFile).toHaveBeenCalledTimes(data.blog.length + 1);
    const files = emitted();
    expect(files.map(file => file.fileName)).toEqual([
      'blog/index.html',
      ...data.blog.map(post => `blog/${post.id}/index.html`),
    ]);
    for (const file of files) {
      expect(file.type).toBe('asset');
      expect(file.source.startsWith('<!doctype html>')).toBe(true);
      expect(file.source).toContain('<link rel="stylesheet" href="/assets/index-abc.css">');
    }
  });

  it('points every page at its own canonical url', () => {
    const { files } = run(CSS_BUNDLE);
    const data = loadSiteData();
    const sources = new Map(files().map(file => [file.fileName, file.source] as const));
    expect(sources.get('blog/index.html')).toContain('href="https://marcuscjh.com/blog/"');
    const first = data.blog[0];
    if (first) {
      expect(sources.get(`blog/${first.id}/index.html`)).toContain(
        `<link rel="canonical" href="https://marcuscjh.com/blog/${first.id}/">`
      );
    }
  });

  it('ignores JS chunks when looking for the stylesheet', () => {
    const bundle = { 'a.css': { type: 'chunk', fileName: 'a.css' } } as unknown as OutputBundle;
    const { emitFile, error } = run(bundle);
    expect(error).toHaveBeenCalledTimes(1);
    expect(emitFile).not.toHaveBeenCalled();
  });

  it('reports an error and emits nothing when there is no CSS asset', () => {
    const { emitFile, error } = run({});
    expect(error).toHaveBeenCalledWith(expect.stringContaining('production CSS asset'));
    expect(emitFile).not.toHaveBeenCalled();
  });

  it('propagates the failure when this.error throws, as Rollup does', () => {
    expect(() =>
      run({}, message => {
        throw new Error(message);
      })
    ).toThrow('production CSS asset was not found');
  });
});
