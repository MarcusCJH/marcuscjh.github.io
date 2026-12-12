import type { Rollup } from 'vite';
type OutputBundle = Rollup.OutputBundle;
import { describe, expect, it } from 'vitest';
import { cardPagePlugin } from './card-page.ts';
import { runGenerateBundle } from './test-fixtures.ts';

/**
 * Only what this plugin adds. Being build-only, resolving the hashed
 * stylesheet and failing without one are `prerenderPlugin`'s behaviour and
 * are asserted once in `prerender.test.ts`.
 */
describe('cardPagePlugin', () => {
  it('emits card/index.html linking the hashed stylesheet', () => {
    const bundle = {
      'assets/index-abc.css': { type: 'asset', fileName: 'assets/index-abc.css' },
    } as unknown as OutputBundle;
    const { emitFile, error, files } = runGenerateBundle(cardPagePlugin(), bundle);
    expect(error).not.toHaveBeenCalled();
    expect(emitFile).toHaveBeenCalledTimes(1);
    const [file] = files();
    expect(file!.type).toBe('asset');
    expect(file!.fileName).toBe('card/index.html');
    expect(file!.source.startsWith('<!doctype html>')).toBe(true);
    expect(file!.source).toContain('<link rel="stylesheet" href="/assets/index-abc.css">');
    expect(file!.source).toContain('href="/contact.vcf"');
  });
});
