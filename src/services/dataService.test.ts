import { describe, it, expect, beforeEach, afterEach, vi, type MockedFunction } from 'vitest';
import { DataService } from './dataService';

global.fetch = vi.fn();

const mockData = {
  config: {
    name: 'Test User',
    title: 'Test Title',
    subtitle: 'Test Subtitle',
    typedMessages: ['Test Message'],
    cvDriveId: 'test-drive-id',
  },
  social: [{ platform: 'GitHub', url: 'https://github.com/test', icon: 'fab fa-github' }],
  navigation: [{ id: 'home', title: 'Home', icon: 'fas fa-home', enabled: true }],
  timeline: [
    { company: 'Acme', title: 'Engineer', startDate: '2020', category: 'work' as const, order: 1 },
  ],
  showcase: [{ id: 'p1', title: 'Project One', backgroundImage: './img.png' }],
};

describe('DataService', () => {
  let dataService: DataService;

  beforeEach(() => {
    dataService = DataService.getInstance();
    vi.clearAllMocks();
  });

  afterEach(() => {
    // Reset singleton data state to prevent test pollution across specs
    (dataService as unknown as { data: null }).data = null;
  });

  it('should return singleton instance', () => {
    const instance1 = DataService.getInstance();
    const instance2 = DataService.getInstance();
    expect(instance1).toBe(instance2);
  });

  it('should load data successfully', async () => {
    (fetch as MockedFunction<typeof fetch>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(mockData),
    } as unknown as Response);

    const result = await dataService.loadData();
    expect(result).toEqual(mockData);
    expect(fetch).toHaveBeenCalledWith('./data.json', { cache: 'no-cache' });
  });

  /* data.json ships in the same deployment as this bundle, so a failed fetch
     means the deployment is broken. There is deliberately no hardcoded mirror
     of the file to serve instead: it would be a second source of truth that
     drifts, and the copy it replaced had already drifted. The service says
     what went wrong and lets main.ts decide what a broken deployment looks
     like. */
  it('propagates a network failure instead of serving a baked-in copy', async () => {
    const failure = new Error('Network error');
    (fetch as MockedFunction<typeof fetch>).mockRejectedValueOnce(failure);

    await expect(dataService.loadData()).rejects.toBe(failure);
  });

  it('throws with the status on a non-ok response', async () => {
    (fetch as MockedFunction<typeof fetch>).mockResolvedValueOnce({
      ok: false,
      status: 404,
    } as unknown as Response);

    await expect(dataService.loadData()).rejects.toThrow('HTTP 404');
  });

  describe('getters with loaded data', () => {
    beforeEach(async () => {
      (fetch as MockedFunction<typeof fetch>).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockData),
      } as unknown as Response);
      await dataService.loadData();
    });

    it('should return config data', () => {
      const config = dataService.getConfig();
      expect(config.name).toBe('Test User');
      expect(config.title).toBe('Test Title');
      expect(config.subtitle).toBe('Test Subtitle');
      expect(config.cvDriveId).toBe('test-drive-id');
    });

    it('should return social links', () => {
      const links = dataService.getSocialLinks();
      expect(links).toHaveLength(1);
      expect(links[0]!.platform).toBe('GitHub');
      expect(links[0]!.url).toBe('https://github.com/test');
    });

    it('should return navigation items', () => {
      const nav = dataService.getNavigation();
      expect(nav).toHaveLength(1);
      expect(nav[0]!.id).toBe('home');
      expect(nav[0]!.enabled).toBe(true);
    });

    it('should return timeline items', () => {
      const timeline = dataService.getTimeline();
      expect(timeline).toHaveLength(1);
      expect(timeline[0]!.company).toBe('Acme');
      expect(timeline[0]!.category).toBe('work');
    });

    it('should return showcase projects', () => {
      const showcase = dataService.getShowcase();
      expect(showcase).toHaveLength(1);
      expect(showcase[0]!.id).toBe('p1');
      expect(showcase[0]!.title).toBe('Project One');
    });
  });

  /* The getters used to answer from the baked-in copy before (and instead of)
     a successful load, which is how a stale subtitle could reach the page
     without anything failing. Now each one names the real problem. */
  describe('getters before the data has loaded', () => {
    it.each([
      ['getConfig', () => dataService.getConfig()],
      ['getSocialLinks', () => dataService.getSocialLinks()],
      ['getNavigation', () => dataService.getNavigation()],
      ['getTimeline', () => dataService.getTimeline()],
      ['getShowcase', () => dataService.getShowcase()],
    ])('%s throws rather than inventing content', (_name, read) => {
      expect(read).toThrow('loadData() has not resolved yet');
    });
  });
});
