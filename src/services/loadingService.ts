// Loading service for managing loading states
import { DOMUtils } from '@/lib/dom';
import { APP_CONFIG, SELECTORS } from '@/lib/constants';

export interface LoadingState {
  progress: number;
  messages: string[];
  currentMessageIndex: number;
  interval?: ReturnType<typeof setInterval>;
}

export class LoadingService {
  private static instance: LoadingService;
  /*
   * The progress copy starts empty: data.json is its only home, so until
   * that has loaded there is nothing to show and nothing in the bundle
   * pretending otherwise. Every write to the DOM below is guarded on having
   * real copy, so an absent label leaves the line as it was rather than
   * blanking it.
   */
  private readyMessage = '';
  private state: LoadingState = {
    progress: 0,
    messages: [],
    currentMessageIndex: 0,
  };

  private constructor() {}

  /** Supply the progress copy once data.json has loaded. */
  public setMessages(messages?: string[], ready?: string): void {
    if (messages?.length) {
      this.state.messages = [...messages];
      /* Paint the rung the ladder is on now. Nothing could have shown it
         earlier — the copy only exists from this call on — and
         `updateLoadingMessage` only ever moves forwards, so without this
         the first message would be skipped entirely. */
      this.paintMessage(this.state.currentMessageIndex);
    }
    if (ready) {
      this.readyMessage = ready;
    }
  }

  public static getInstance(): LoadingService {
    if (!LoadingService.instance) {
      LoadingService.instance = new LoadingService();
    }
    return LoadingService.instance;
  }

  /**
   * Hold the page back until the data-driven sections have been filled in.
   * `completeLoading()` is what reveals it again.
   */
  public hideMainContent(): void {
    const mainContainer = document.querySelector<HTMLElement>(SELECTORS.MAIN_CONTAINER);
    if (mainContainer) {
      mainContainer.style.opacity = '0';
      mainContainer.style.visibility = 'hidden';
      mainContainer.style.transition = 'opacity 0.3s ease, visibility 0.3s ease';
    }
  }

  /**
   * Start loading animation
   */
  public startLoading(): void {
    const progressBar = DOMUtils.getElement('loading-progress') as HTMLElement;
    const loadingText = document.querySelector(SELECTORS.LOADING_TEXT) as HTMLElement;
    const loadingCounter = document.querySelector('.loading-counter') as HTMLElement;

    if (!progressBar) {
      return;
    }

    this.state.progress = 0;
    this.state.currentMessageIndex = 0;

    // Update initial loading text
    this.paintMessage(0);
    if (loadingCounter) {
      loadingCounter.textContent = '00%';
    }

    this.state.interval = setInterval(() => {
      this.updateProgress(progressBar, loadingText, loadingCounter);
    }, APP_CONFIG.LOADING_UPDATE_INTERVAL);
  }

  /**
   * Update loading progress
   */
  private updateProgress(
    progressBar: HTMLElement,
    loadingText: HTMLElement | null,
    loadingCounter: HTMLElement | null
  ): void {
    // More realistic progress increments
    const increment = Math.random() * 14 + 8; // 8-22% increments
    this.state.progress += increment;

    // Update loading message based on progress
    this.updateLoadingMessage(loadingText);

    if (this.state.progress > 95) {
      this.state.progress = 95; // Stop at 95% until everything is ready
      if (this.state.interval) {
        clearInterval(this.state.interval);
      }
    }
    progressBar.style.width = `${this.state.progress}%`;
    progressBar.parentElement?.setAttribute('aria-valuenow', `${Math.round(this.state.progress)}`);
    if (loadingCounter) {
      loadingCounter.textContent = `${Math.round(this.state.progress).toString().padStart(2, '0')}%`;
    }
  }

  /**
   * Show the message at `index`, if there is one.
   *
   * Silent when the ladder has no copy for that rung, which is the state the
   * service boots in — the alternative, writing `''`, would swap the line
   * index.html painted for an empty row in front of first paint.
   */
  private paintMessage(index: number): void {
    const message = this.state.messages[index];
    const loadingText = document.querySelector<HTMLElement>(SELECTORS.LOADING_TEXT);
    if (loadingText && message) {
      loadingText.textContent = message;
    }
  }

  /**
   * Update loading message based on progress
   */
  private updateLoadingMessage(loadingText: HTMLElement | null): void {
    if (!loadingText) {
      return;
    }

    const { progress, currentMessageIndex, messages } = this.state;

    if (messages.length === 0) {
      return;
    }

    /* Messages are spread evenly over 0-100% rather than pinned to a
       hardcoded 1/2/3/4 ladder, which silently assumed exactly five of them:
       a shorter list indexed past the end, and since `textContent = undefined`
       coerces to '' the message simply blanked out mid-load. For five
       messages this is identical to the old thresholds (20/40/60/80). */
    const step = 100 / messages.length;
    const nextIndex = Math.min(messages.length - 1, Math.max(0, Math.ceil(progress / step) - 1));

    if (nextIndex > currentMessageIndex) {
      this.state.currentMessageIndex = nextIndex;
      loadingText.textContent = messages[nextIndex] ?? '';
    }
  }

  /**
   * Complete loading and hide loading screen
   */
  public completeLoading(): void {
    const progressBar = DOMUtils.getElement('loading-progress') as HTMLElement;
    const loadingText = document.querySelector(SELECTORS.LOADING_TEXT) as HTMLElement;
    const loadingCounter = document.querySelector('.loading-counter') as HTMLElement;

    // Update internal state to 100%
    this.state.progress = 100;

    // Complete the progress bar to 100%
    if (progressBar) {
      progressBar.style.width = '100%';
      progressBar.parentElement?.setAttribute('aria-valuenow', '100');
    }
    if (loadingCounter) {
      loadingCounter.textContent = '100%';
    }

    // Show final message, if data.json supplied one.
    if (loadingText && this.readyMessage) {
      loadingText.textContent = this.readyMessage;
    }

    // Brief beat so the bar is seen reaching 100%, then hand over.
    this.handOverToPage(180);
  }

  /**
   * Give up on the load and hand the page over anyway.
   *
   * Reached when data.json could not be fetched. Nothing can be rendered
   * from it, but the document still carries the build-time prerender of the
   * real content, so the reader is far better off with that page than with
   * this screen sitting over it forever.
   *
   * The notice goes into the progress line because that is a `role="status"`
   * live region, so it is announced as well as shown — and because the
   * production bundle is built with `drop_console`, which means a logged
   * error would not survive the build and the DOM is the only place a
   * diagnostic can live.
   */
  public failLoading(message: string): void {
    if (this.state.interval) {
      clearInterval(this.state.interval);
    }

    const loadingText = document.querySelector<HTMLElement>(SELECTORS.LOADING_TEXT);
    if (loadingText) {
      loadingText.textContent = message;
    }

    this.handOverToPage(APP_CONFIG.FAILURE_NOTICE_TIME);
  }

  /**
   * Hide the loading screen after `delay`, then fade the page in.
   *
   * The second delay is deliberately short — it sits directly in front of
   * first meaningful paint. The first is the caller's: a beat on success, long
   * enough to read a line on failure.
   */
  private handOverToPage(delay: number): void {
    const loadingScreen = DOMUtils.getElement('loading-screen');
    const mainContainer = document.querySelector<HTMLElement>(SELECTORS.MAIN_CONTAINER);

    setTimeout(() => {
      if (loadingScreen) {
        loadingScreen.classList.add('hidden');
      }

      setTimeout(() => {
        if (mainContainer) {
          mainContainer.style.opacity = '1';
          mainContainer.style.visibility = 'visible';
        }
      }, 160);
    }, delay);
  }

  /**
   * Get current loading state
   */
  public getState(): LoadingState {
    // messages is copied too: a shallow spread would hand out a live
    // reference to the service's own array.
    return { ...this.state, messages: [...this.state.messages] };
  }
}
