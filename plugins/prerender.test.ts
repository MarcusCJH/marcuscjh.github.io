import type { Rollup } from 'vite';
type OutputBundle = Rollup.OutputBundle;
import { describe, expect, it, vi } from 'vitest';
import { prerenderPlugin } from './prerender.ts';
import type { PrerenderContext } from './prerender.ts';
import { loadSiteData } from './site-data.ts';
import { runGenerateBundle } from './test-fixtures.ts';

/**
 * The contract every prerendering plugin inherits.
 *
 * `projectPagesPlugin`, `blogPagesPlugin` and `cardPagePlugin` are each a
 * name, a label and a list of pages handed to `prerenderPlugin`; everything
 * else — being build-only, finding the hashed stylesheet, failing when there
 * is none, emitting one asset per page — happens here. Asserting it here
 * once is what lets each of those three test only the pages it contributes.
 */
const CSS_BUNDLE = {
  'assets/index-abc.js': { type: 'chunk', fileName: 'assets/index-abc.js' },
  'assets/index-abc.css': { type: 'asset', fileName: 'assets/index-abc.css' },
} as unknown as OutputBundle;

function stub(pages: (context: PrerenderContext) => { fileName: string; source: string }[]) {
  return prerenderPlugin({ name: 'site:test-pages', label: 'test pages', pages });
}

describe('prerenderPlugin', () => {
  it('names itself and runs only on a build', () => {
    const plugin = stub(() => []);
    expect(plugin.name).toBe('site:test-pages');
    expect(plugin.apply).toBe('build');
  });

  it('emits one asset per page the caller lists', () => {
    const { emitFile, error, files } = runGenerateBundle(
      stub(() => [
        { fileName: 'one/index.html', source: '<!doctype html>one' },
        { fileName: 'two/index.html', source: '<!doctype html>two' },
      ]),
      CSS_BUNDLE
    );
    expect(error).not.toHaveBeenCalled();
    expect(emitFile).toHaveBeenCalledTimes(2);
    expect(files()).toEqual([
      { type: 'asset', fileName: 'one/index.html', source: '<!doctype html>one' },
      { type: 'asset', fileName: 'two/index.html', source: '<!doctype html>two' },
    ]);
  });

  it('hands the caller the site data, the hashed stylesheet and the data stamp', () => {
    const pages = vi.fn<(context: PrerenderContext) => []>(() => []);
    runGenerateBundle(stub(pages), CSS_BUNDLE);
    const context = pages.mock.calls[0]![0];
    expect(context.cssHref).toBe('/assets/index-abc.css');
    expect(context.data).toEqual(loadSiteData());
    expect(context.dataModifiedIso).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('ignores JS chunks when looking for the stylesheet', () => {
    const bundle = { 'a.css': { type: 'chunk', fileName: 'a.css' } } as unknown as OutputBundle;
    const { emitFile, error } = runGenerateBundle(
      stub(() => []),
      bundle
    );
    expect(error).toHaveBeenCalledTimes(1);
    expect(emitFile).not.toHaveBeenCalled();
  });

  it('names the pages it could not build when there is no CSS asset', () => {
    const { emitFile, error } = runGenerateBundle(
      stub(() => []),
      {}
    );
    expect(error).toHaveBeenCalledWith(
      'Unable to generate test pages: the production CSS asset was not found.'
    );
    expect(emitFile).not.toHaveBeenCalled();
  });

  it('never renders a page when the stylesheet is missing', () => {
    const pages = vi.fn<(context: PrerenderContext) => []>(() => []);
    runGenerateBundle(stub(pages), {});
    expect(pages).not.toHaveBeenCalled();
  });

  it('propagates the failure when this.error throws, as Rollup does', () => {
    expect(() =>
      runGenerateBundle(
        stub(() => []),
        {},
        message => {
          throw new Error(message);
        }
      )
    ).toThrow('production CSS asset was not found');
  });
});
