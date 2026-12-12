import type { Config } from '../../types';

/**
 * Writes the labels from `config` into the elements that mark where they go.
 *
 * Each slot names its own label in a `data-copy` attribute holding a dotted
 * path into `config` (`sections.timeline.title`, `dragHint`). The build fills
 * the same attributes from the same file, so this is the hydration half of
 * one contract rather than a second list of selectors: adding a label is an
 * edit to data.json and index.html, and never to this file.
 *
 * It used to name every slot here as a literal selector while index.html
 * carried the words a second time and data.json a third.
 */
export function applyCopy(config: Config): void {
  document.querySelectorAll<HTMLElement>('[data-copy]').forEach(el => {
    const path = el.dataset.copy;
    if (!path) {
      return;
    }
    const value = copyAt(config, path);
    // Only write what data.json actually supplies, so a label it omits
    // leaves the prerendered text standing instead of blanking it.
    if (value) {
      el.textContent = value;
    }
  });

  // Attributes rather than text, so outside the `data-copy` convention.
  const search = document.querySelector('#timeline-search');
  if (search) {
    if (config.searchPlaceholder) {
      search.setAttribute('placeholder', config.searchPlaceholder);
    }
    if (config.searchLabel) {
      search.setAttribute('aria-label', config.searchLabel);
    }
  }
}

/** Resolve a dotted path against `config`; '' when it names nothing. */
function copyAt(config: Config, path: string): string {
  const value = path
    .split('.')
    .reduce<unknown>(
      (node, key) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[key]
          : undefined,
      config as unknown
    );
  return typeof value === 'string' ? value : '';
}
