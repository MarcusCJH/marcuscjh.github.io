import './styles/style.css';

import { DataService } from './services/dataService';
import { LoadingService } from './services/loadingService';
import { SEOService } from './services/seoService';

import { APP_CONFIG } from './lib/constants';

import type { PortfolioData } from './types';

import { applyCopy } from './features/copy';
import { initStaticIcons } from './features/static-icons';
import { initHero, initTypedIntro } from './features/hero';
import { initNav } from './features/nav';
import { initSocials } from './features/socials';
import { initTimeline } from './features/timeline';
import { initShowcase } from './features/showcase';
import { initBlog } from './features/blog';
import { initReader, openReader } from './features/reader';
import { initFooter } from './features/footer';
import { initScrollAnimations, startEntranceAnimations } from './features/scroll-animations';
import { initModal, openModal, openResumeModal } from './features/modal';

async function bootstrap(): Promise<void> {
  const dataService = DataService.getInstance();
  const loadingService = LoadingService.getInstance();

  // The main container stays hidden until every section has been filled in.
  loadingService.hideMainContent();
  loadingService.startLoading();

  const startTime = Date.now();
  let data: PortfolioData;
  try {
    data = await dataService.loadData();
  } catch {
    /*
     * data.json is deployed with this bundle and fetched from the same
     * origin, so a failed fetch means the deployment is broken, not that the
     * reader is offline: there is nothing to retry and nothing in here worth
     * rendering in its place. What the document does still hold is the
     * build-time prerender of the real content
     * (plugins/builders/static-content.ts), so the honest recovery is to say
     * so and then get out of the way of it.
     *
     * The notice is written here rather than read from config on purpose: it
     * is the one user-facing string on the site that cannot live in
     * data.json, because data.json is what failed.
     */
    loadingService.failLoading('Site data unavailable — showing the published page.');
    return;
  }

  // Static meta tags are injected at build time (vite.config.ts);
  // only the data-driven structured data schemas are applied at runtime.
  SEOService.applyStructuredData(data);

  const config = dataService.getConfig();
  loadingService.setMessages(config.loadingMessages, config.loadingReady);

  initTypedIntro(config.typedMessages);
  applyCopy(config);
  initStaticIcons();
  initHero(config);
  initNav({
    navigation: dataService.getNavigation(),
    onResume: () => openResumeModal(config),
  });
  initSocials(dataService.getSocialLinks());
  initTimeline({
    items: dataService.getTimeline(),
    // data.json is the only home for these labels. There is no second copy
    // in the bundle to fall back to, so a label it does not supply is simply
    // not rendered — no filter row, no empty-state line — rather than being
    // served from a constant that would drift from the file it mirrors.
    filters: config.filters ?? [],
    emptyMessage: config.emptyMessage ?? '',
    onOpenItem: item => openModal(item.company, item),
  });
  // The band is prerendered; these only make it work. Neither needs the post
  // list — the band on the page is the list.
  initBlog(openReader);
  initReader();
  initShowcase({
    projects: dataService.getShowcase(),
    onOpenProject: project => openModal(project.title, project),
  });
  initFooter(config);
  initScrollAnimations();
  initModal();
  startEntranceAnimations();

  const elapsedTime = Date.now() - startTime;
  const remainingTime = Math.max(0, APP_CONFIG.MIN_LOADING_TIME - elapsedTime);
  if (remainingTime > 0) {
    await new Promise(resolve => setTimeout(resolve, remainingTime));
  }

  loadingService.completeLoading();
}

document.addEventListener('DOMContentLoaded', () => {
  void bootstrap();
});
