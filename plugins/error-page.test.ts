import type { Rollup } from 'vite';
type OutputBundle = Rollup.OutputBundle;
import { describe, expect, it } from 'vitest';
import { errorPagePlugin } from './error-page.ts';
import { runGenerateBundle } from './test-fixtures.ts';

/**
 * Only what this plugin adds. Being build-only and failing without a
 * stylesheet asset are `prerenderPlugin`'s behaviour, asserted once in
 * `prerender.test.ts`; what the document says is asserted in the builder's
 * own test.
 */
describe('errorPagePlugin', () => {
  it('emits a self-contained 404.html at the root of the bundle', () => {
    const bundle = {
      'assets/index-abc.css': { type: 'asset', fileName: 'assets/index-abc.css' },
    } as unknown as OutputBundle;
    const { emitFile, error, files } = runGenerateBundle(errorPagePlugin(), bundle);
    expect(error).not.toHaveBeenCalled();
    expect(emitFile).toHaveBeenCalledTimes(1);
    const [file] = files();
    expect(file!.type).toBe('asset');
    // Root, not a directory: GitHub Pages only looks for `/404.html`.
    expect(file!.fileName).toBe('404.html');
    expect(file!.source.startsWith('<!doctype html>')).toBe(true);
    // The hashed stylesheet is deliberately not linked — the CSS is inlined.
    expect(file!.source).not.toContain('assets/index-abc.css');
    expect(file!.source).toContain('@layer tokens');
  });
});
