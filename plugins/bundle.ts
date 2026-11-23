import type { Rollup } from 'vite';

/**
 * Href of the production stylesheet in the current bundle.
 *
 * Every prerendered page links the same hashed CSS asset, so both page
 * generators resolve it through here rather than each hunting through the
 * bundle for the first `.css` file.
 *
 * @returns The root-relative href, or '' when the bundle has no stylesheet.
 */
export function findBundleStylesheet(bundle: Rollup.OutputBundle): string {
  const asset = Object.values(bundle).find(
    item => item.type === 'asset' && item.fileName.endsWith('.css')
  );
  return asset ? `/${asset.fileName}` : '';
}
