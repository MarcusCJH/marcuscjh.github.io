/**
 * The app's types: the data.json contract, plus the few shapes that only
 * exist while the page is running.
 *
 * The contract itself lives in `./data.ts` so the Vite plugins can import it
 * too — see the docblock there. Everything is re-exported from here, so
 * `@/types` stays the one import path for app code.
 */

export type {
  AlternateUrl,
  CardConfig,
  CardPhotoConfig,
  Config,
  ModalContent,
  ModalContentAward,
  NavigationItem,
  OpenGraph,
  PortfolioData,
  SectionText,
  SEOConfig,
  SEODefaults,
  SEOMeta,
  ShowcaseProject,
  SkillGroups,
  SocialLink,
  TimelineFilter,
  TimelineItem,
  TwitterCard,
} from './data';

import type { ModalContent, TimelineItem } from './data';

/**
 * Anything the dialog can show. Timeline entries and projects carry their
 * own `modalContent`; a post is shown its own page instead, fetched by the
 * reading window, so it needs no shape here.
 */
export interface ModalSource {
  modalContent?: ModalContent;
}

/** What the timeline is currently showing. Lives only in the browser. */
export interface TimelineState {
  currentFilter: string;
  currentSearch: string;
  filteredItems: TimelineItem[];
}
