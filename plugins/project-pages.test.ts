import type { Rollup } from 'vite';
type OutputBundle = Rollup.OutputBundle;
import { describe, expect, it } from 'vitest';
import { projectPagesPlugin } from './project-pages.ts';
import { loadSiteData } from './site-data.ts';
import { runGenerateBundle } from './test-fixtures.ts';

function run(bundle: OutputBundle, errorImpl?: (message: string) => void) {
  return runGenerateBundle(projectPagesPlugin(), bundle, errorImpl);
}

describe('projectPagesPlugin', () => {
  it('is a build-only plugin', () => {
    const plugin = projectPagesPlugin();
    expect(plugin.name).toBe('site:project-pages');
    expect(plugin.apply).toBe('build');
  });

  it('emits one prerendered page per project linking the hashed stylesheet', () => {
    const bundle = {
      'assets/index-abc.js': { type: 'chunk', fileName: 'assets/index-abc.js' },
      'assets/index-abc.css': { type: 'asset', fileName: 'assets/index-abc.css' },
    } as unknown as OutputBundle;
    const { emitFile, error, files: emitted } = run(bundle);
    const data = loadSiteData();
    expect(error).not.toHaveBeenCalled();
    expect(emitFile).toHaveBeenCalledTimes(data.showcase.length);
    const files = emitted();
    expect(files.map(file => file.fileName)).toEqual(
      data.showcase.map(project => `projects/${project.id}/index.html`)
    );
    for (const file of files) {
      expect(file.type).toBe('asset');
      expect(file.source.startsWith('<!doctype html>')).toBe(true);
      expect(file.source).toContain('<link rel="stylesheet" href="/assets/index-abc.css">');
    }
  });

  it('ignores JS chunks when looking for the stylesheet', () => {
    const bundle = {
      'a.css': { type: 'chunk', fileName: 'a.css' },
    } as unknown as OutputBundle;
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
