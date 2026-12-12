// Application constants

export const APP_CONFIG = {
  /**
   * Floor on how long the loading screen stays up. Kept short on purpose: an
   * artificial wait in front of a static page is pure added latency and it
   * pushes Largest Contentful Paint out by however long it runs.
   */
  MIN_LOADING_TIME: 400,
  /**
   * How long the loading screen holds a failure notice before handing the
   * page over. Long enough to read one line, and no longer: what is behind
   * the screen is the build-time prerender of the real content, so keeping
   * the reader in front of the notice buys nothing. Only reached when
   * data.json could not be fetched.
   */
  FAILURE_NOTICE_TIME: 1600,
  LOADING_UPDATE_INTERVAL: 60,
  ANIMATION_DELAY: 90,
  DEBOUNCE_DELAY: 10,
  THROTTLE_DELAY: 16,
  TYPED_TEXT_SPEEDS: {
    DELETE: 50,
    TYPE: 100,
    PAUSE: 2000,
    NEXT_MESSAGE: 500,
  },
  /** Feel of the timeline rail's pointer drag. Tuning, not content. */
  DRAG: {
    /** Per-frame velocity decay while coasting. */
    FRICTION: 0.88,
    /** Below this the coast stops and scroll snap is handed back. */
    MIN_VELOCITY: 0.3,
    /** Caps a fast flick so it cannot fly the length of the rail. */
    MAX_VELOCITY: 40,
    /** Weight of the newest sample in the velocity average; raw deltas are too noisy. */
    SMOOTHING: 0.4,
    /** Converts px-per-ms into px-per-frame at ~60fps. */
    VELOCITY_SCALE: 16,
    /** Grace period before scroll snap resumes, so it does not snap on every wheel tick. */
    SNAP_DELAY: 150,
  },
} as const;

/*
 * There is no DEFAULT_TEXT here any more.
 *
 * It held `emptyMessage`, `resumeTitle`, `loadingMessages`, `loadingReady`
 * and `filters`, every one of them byte-identical to the same field under
 * `config` in data.json. A fallback that equals its source is not a
 * fallback, it is a copy with a second place to edit: the next change to
 * data.json would have left the bundle disagreeing with it and nothing
 * would have failed. data.json is the one home for user-facing copy; a
 * label that is absent there is simply not rendered, and the DOM keeps
 * whatever index.html painted rather than being blanked.
 */

export const CSS_CLASSES = {
  ACTIVE: 'active',
  VISIBLE: 'visible',
  SCROLLED: 'scrolled',
} as const;

export const SELECTORS = {
  MAIN_CONTAINER: '.main-container',
  LOADING_TEXT: '.loading-text',
  NAV_CONTAINER: '.nav-container',
  SOCIAL_LINKS: '.social-links',
} as const;

export const BREAKPOINTS = {
  MOBILE: 768,
} as const;
