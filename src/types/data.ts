/**
 * The shape of `public/data.json` — the site's single source of truth.
 *
 * Both halves of the project read that one file, so they share this one
 * description of it: the browser bundle fetches `/data.json` at runtime, and
 * the Vite plugins under `plugins/` read it off disk to prerender pages,
 * JSON-LD, the web manifest and the sitemap. It used to be described twice,
 * once per side, under two sets of names — and the two copies had already
 * drifted apart on which fields were optional.
 *
 * It lives under `src/` rather than in `plugins/` because the dependency runs
 * one way only: the build may know the app's data contract, but the shipped
 * bundle must never reach into build code. `plugins/types.ts` imports from
 * here with a relative `.ts` path and narrows where the build legitimately
 * demands more (see `SiteData` there). The genuinely build-only *output*
 * document shapes — JSON-LD, the web manifest, head tags — stay in
 * `plugins/`, because nothing at runtime produces them.
 *
 * Two rules keep that import working. No `@/` alias imports: Vite's config
 * loader resolves `plugins/` before `resolve.alias` exists, so an aliased
 * path here would break the build. And no DOM or view-model types: those
 * describe the running app, not the file, and belong in `./index.ts`.
 *
 * Optionality below is what data.json and its readers require, not what
 * today's data.json happens to carry.
 */

/* ------------------------------------------------------------------ *
 * config
 * ------------------------------------------------------------------ */

export interface Config {
  name: string;
  real_name?: string;
  title: string;
  subtitle: string;
  summary?: string;
  email?: string;
  website?: string;
  cvDriveId?: string;
  /** Where the full resume lives, linked from the contact card. */
  resumeUrl?: string;
  /**
   * Lines typed out under the hero title. Optional because the hero skips the
   * effect entirely when there are none, so a data.json without them renders.
   */
  typedMessages?: string[];
  /** What the /card page and the vCard behind it show. */
  card?: CardConfig;

  /**
   * User-facing labels: this file is the only place they are written.
   *
   * Every one is optional, and an omitted label is simply not rendered —
   * there is no second copy to fall back to. There used to be two: a
   * byte-identical `DEFAULT_TEXT` in the bundle and the same words again as
   * literals in index.html. The markup now carries only a `data-copy` path
   * naming the label it wants, which the build and `src/features/copy` both
   * resolve against this object.
   *
   * The lone exception is the timeline search field's accessible name, which
   * keeps a generic floor in the build so the input is never unlabelled.
   */
  sections?: Record<string, SectionText>;
  scrollCue?: string;
  searchLabel?: string;
  searchPlaceholder?: string;
  dragHint?: string;
  emptyMessage?: string;
  filters?: TimelineFilter[];
  resumeTitle?: string;
  loadingMessages?: string[];
  loadingReady?: string;
}

/**
 * The contact card's own content: what only the card needs.
 *
 * The role is not here — that is `config.title`, the site's one job title,
 * which the card page and the generated vCard both read.
 */
export interface CardConfig {
  /** Where the owner works, for the vCard's `ADR`. */
  location?: string;
  photo?: CardPhotoConfig;
}

/** The portrait both the card page and the vCard show. */
export interface CardPhotoConfig {
  /** Where the original is fetched from by `scripts/sync_card.py`. */
  source: string;
  /** Its file name under `public/card/`, which is also the page's `src`. */
  file: string;
  /** Its square size in pixels, so the page can reserve the box. */
  size: number;
  /** What the portrait shows, for anyone who cannot see it. */
  alt?: string;
}

export interface SectionText {
  title?: string;
  note?: string;
}

export interface TimelineFilter {
  /** Matches TimelineItem.category, or 'all'. */
  id: string;
  /** Text on the filter button. */
  label: string;
  /** Text on a card's category tag; defaults to `id`. */
  tag?: string;
}

/* ------------------------------------------------------------------ *
 * seo
 * ------------------------------------------------------------------ */

export interface SEOMeta {
  title?: string;
  description?: string;
  keywords?: string;
  author?: string;
  robots?: string;
  themeColor?: string;
  backgroundColor?: string;
  googlebot?: string;
  bingbot?: string;
}

export interface OpenGraph {
  type?: string;
  url?: string;
  title?: string;
  description?: string;
  image?: string;
  site_name?: string;
  locale?: string;
  imageWidth?: string;
  imageHeight?: string;
  imageType?: string;
}

export interface TwitterCard {
  card?: string;
  url?: string;
  title?: string;
  description?: string;
  image?: string;
  creator?: string;
  site?: string;
}

/**
 * Fallbacks each page may override. `openGraph` and `twitter` are the same
 * shapes as above rather than one-field subsets, so adding a default never
 * means editing a type: data.json carries only `type` and `card` today.
 */
export interface SEODefaults {
  url?: string;
  title?: string;
  description?: string;
  image?: string;
  author?: string;
  robots?: string;
  openGraph?: Partial<OpenGraph>;
  twitter?: Partial<TwitterCard>;
}

export interface AlternateUrl {
  href: string;
  hreflang: string;
}

export interface SEOConfig {
  defaults?: SEODefaults;
  meta?: SEOMeta;
  openGraph?: OpenGraph;
  twitter?: TwitterCard;
  canonical?: string;
  googleSiteVerification?: string;
  alternateUrls?: AlternateUrl[];
}

/* ------------------------------------------------------------------ *
 * social, navigation, timeline, showcase
 * ------------------------------------------------------------------ */

export interface SocialLink {
  /**
   * The link's label. Optional only so a link can fall back to showing its
   * own URL; there is no second spelling of this field. A `name` alias used
   * to sit beside it, which existed solely for a hardcoded fallback list in
   * `DataService` that has since been deleted — data.json has always said
   * `platform` — so the three readers that had to try both now read one.
   */
  platform?: string;
  url: string;
  /**
   * Font Awesome class. Optional: nothing renders it any more — the links are
   * named text, not brand circles — so a link without one is still valid.
   */
  icon?: string;
}

export interface NavigationItem {
  id: string;
  title: string;
  enabled: boolean;
  /** Optional for the same reason as `SocialLink.icon`: nav rows show a CSS counter. */
  icon?: string;
}

export interface TimelineItem {
  company: string;
  title: string;
  startDate: string;
  endDate?: string;
  /**
   * `work`, `education` or `certification` today, but deliberately not a
   * union: data.json is hand-written and both renderers fall back to the raw
   * value when they have no label for it, so a new category is a data edit
   * rather than a code change.
   */
  category: string;
  order: number;
  modalContent?: ModalContent;
}

export interface ShowcaseProject {
  id: string;
  title: string;
  /** Card artwork. Optional: a talk or article has none, and both renderers guard for it. */
  backgroundImage?: string;
  technologies?: string[];
  modalContent?: ModalContent;
}

/** Free-form groups of tools, keyed by domain (`cloud`, `platform`, ...). */
export type SkillGroups = Record<string, string[]>;

/* ------------------------------------------------------------------ *
 * modal content
 * ------------------------------------------------------------------ */

export interface ModalContentAward {
  title: string;
  date?: string;
  issuer?: string;
  description?: string;
}

/**
 * The long-form half of a timeline entry or a project.
 *
 * One shape for both: the project pages read `title`, `description`, `image`,
 * `video` and `links`, the dialog reads all of it, and every field is
 * optional, so neither side needs its own narrower copy.
 */
export interface ModalContent {
  title?: string;
  subtitle?: string;
  location?: string;
  image?: string;
  video?: {
    src: string;
    type: string;
  };
  iframe?: string;
  description?: string;
  details?: string[];
  awards?: ModalContentAward[];
  links?: {
    text: string;
    url: string;
  }[];
}

/* ------------------------------------------------------------------ *
 * the file itself
 * ------------------------------------------------------------------ */

/**
 * `public/data.json` as parsed.
 *
 * `seo` and `skills` are optional because the runtime treats them that way:
 * the fetch can fail and fall back to a hard-coded minimum, and every reader
 * guards for them. The build needs both and gets them by narrowing this —
 * see `SiteData` in `plugins/types.ts`.
 */
export interface PortfolioData {
  config: Config;
  seo?: SEOConfig;
  social: SocialLink[];
  navigation: NavigationItem[];
  timeline: TimelineItem[];
  showcase: ShowcaseProject[];
  skills?: SkillGroups;
}
