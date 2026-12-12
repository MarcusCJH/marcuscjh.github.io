// Data service for handling portfolio data
import type { PortfolioData } from '@/types';

/**
 * The one reader of `public/data.json`.
 *
 * There is deliberately no copy of that file in here. data.json is deployed
 * alongside this bundle and fetched from the same origin, so the only way the
 * fetch fails is a broken deployment — and a mirror of the content baked into
 * the bundle is not a recovery from that, it is a second source of truth that
 * drifts. The one this replaced had already drifted: a stale `subtitle`, a
 * `name` key on the social links that data.json had renamed to `platform`,
 * and no `email`, `website` or `summary` at all. It was also worse than
 * nothing on the page, because its empty `navigation`, `timeline` and
 * `showcase` arrays were rendered over the build-time prerender of the real
 * content — the fallback emptied the very page it was supposed to rescue.
 *
 * So `loadData()` throws and the caller decides what a broken deployment
 * looks like. `src/main.ts` catches it, leaves the prerendered page standing
 * and says so on the loading screen.
 */
export class DataService {
  private static instance: DataService;
  private data: PortfolioData | null = null;

  private constructor() {}

  public static getInstance(): DataService {
    if (!DataService.instance) {
      DataService.instance = new DataService();
    }
    return DataService.instance;
  }

  public async loadData(): Promise<PortfolioData> {
    const response = await fetch('./data.json', { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`Could not load data.json: HTTP ${response.status}`);
    }
    this.data = (await response.json()) as PortfolioData;
    return this.data;
  }

  /**
   * The loaded payload, or an error naming the real problem.
   *
   * Every getter reads through here, so one called before `loadData()` has
   * resolved fails loudly rather than handing back plausible-looking
   * placeholder content that would be rendered as if it were the site.
   */
  private loaded(): PortfolioData {
    if (!this.data) {
      throw new Error('DataService: loadData() has not resolved yet.');
    }
    return this.data;
  }

  public getConfig() {
    return this.loaded().config;
  }

  public getSocialLinks() {
    return this.loaded().social;
  }

  public getNavigation() {
    return this.loaded().navigation;
  }

  public getTimeline() {
    return this.loaded().timeline;
  }

  public getShowcase() {
    return this.loaded().showcase;
  }
}
