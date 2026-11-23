import { closeModal, onModalDismiss, openDocumentModal } from '../modal';

/**
 * The reading window: a post's own page, opened over the home page.
 *
 * None of the article is duplicated here. It is fetched from `/blog/<id>/`,
 * the page the build already writes, so that page stays the single source of
 * the text and the single thing a crawler, a shared link, a new tab or a
 * reader without JavaScript is given. The title comes from the same place:
 * whatever opened the window supplies one to show while the page is in
 * flight, and the page's own `<h1>` replaces it on arrival. The window
 * therefore knows nothing about the home page's band, which carries only
 * the newest few posts — a post it does not list opens just as well.
 *
 * The window is allowed to hold a whole article — which a dialog normally is
 * not — because it behaves like the page it borrows. The URL says it is one:
 * opening pushes `/blog/<id>/`, Back closes it, Escape and the close button
 * go through Back, and a reload lands on the real page as though the window
 * had never existed. Moving between posts inside it replaces that one entry
 * rather than stacking more, so Back always means "close the window" and
 * never "the post before this one".
 */

/** Articles already fetched. They are build output; they do not change. */
const articles = new Map<string, HTMLElement>();

/** The post the window is showing, or null when it is closed. */
let showing: string | null = null;

/** What the window records in the one history entry it owns. */
interface ReaderState {
  reader: string;
  title: string;
}

/** Registered once, however many times the feature is initialised. */
let listening = false;

/** The page a post lives on, which is also the URL the window adopts. */
export function postPath(id: string): string {
  return `/blog/${encodeURIComponent(id)}/`;
}

/** The post id in a `/blog/<id>/` path, or null for any other path. */
function postIdIn(path: string): string | null {
  const match = /^\/blog\/([^/]+)\/?$/.exec(path);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

/** The current history entry if the window owns it, otherwise null. */
function readerState(): ReaderState | null {
  const state = history.state as Partial<ReaderState> | null;
  return state?.reader ? { reader: state.reader, title: state.title ?? '' } : null;
}

/** The title a fetched page gives itself, which outranks any guess. */
function titleIn(article: HTMLElement): string {
  return article.querySelector('h1')?.textContent?.trim() ?? '';
}

/**
 * The post title a link offers: the `<strong>` of a prev/next pair, whose
 * other half is the words "Older post", or else the link's own text.
 */
function titleOn(link: HTMLAnchorElement): string {
  return (link.querySelector('strong') ?? link).textContent?.trim() ?? '';
}

/**
 * The `<article>` of a post's page.
 *
 * A copy is handed out each time: the cached node is the original, and the
 * window would otherwise move it out of the cache the first time it is shown.
 */
async function articleFor(id: string): Promise<HTMLElement | null> {
  const cached = articles.get(id);
  if (cached) {
    return cached.cloneNode(true) as HTMLElement;
  }

  const response = await fetch(postPath(id), { headers: { accept: 'text/html' } });
  if (!response.ok) {
    return null;
  }

  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  const article = page.querySelector('article');
  if (!article) {
    return null;
  }

  articles.set(id, article);
  return article.cloneNode(true) as HTMLElement;
}

/**
 * Leaving for the real page, behind one indirection.
 *
 * `window.location.assign` cannot be replaced in jsdom, so this is the seam a
 * test stands in front of to watch the fallback happen.
 */
export const navigation = {
  leave: (path: string): void => window.location.assign(path),
};

/** What the window shows while the page is on its way. */
function pending(): HTMLElement {
  const note = document.createElement('p');
  note.className = 'reader-pending';
  note.textContent = 'Opening…';
  return note;
}

async function show(id: string, title: string): Promise<void> {
  showing = id;
  openDocumentModal(title, pending());

  const article = await articleFor(id);
  // The window may have been closed, or sent to another post, while the page
  // was in flight.
  if (showing !== id) {
    return;
  }

  if (!article) {
    // The window is the convenience; the page is the real thing. If it cannot
    // be borrowed, go and read it.
    navigation.leave(postPath(id));
    return;
  }

  openDocumentModal(titleIn(article) || title, article);
}

/**
 * Open a post in the window, recording it in the URL as a visit to its page.
 *
 * The title is the caller's, taken from whatever was clicked, and is only
 * what the window shows until the page arrives with its own.
 */
export function openReader(id: string, title: string): void {
  if (!title) {
    return;
  }

  const state: ReaderState = { reader: id, title };
  if (showing) {
    history.replaceState(state, '', postPath(id));
  } else {
    history.pushState(state, '', postPath(id));
  }
  void show(id, title);
}

/**
 * The history entry decides, not the path: every entry the window owns was
 * pushed by `openReader`, so one without that mark is the page underneath.
 */
function onPopState(): void {
  const state = readerState();
  if (state) {
    void show(state.reader, state.title);
    return;
  }
  if (showing) {
    showing = null;
    closeModal();
  }
}

/** Closing the window is a navigation, so it is done by navigating. */
function onDismiss(): boolean {
  if (!showing) {
    return false;
  }
  history.back();
  return true;
}

/**
 * A link to another post from inside the window — the prev/next pair at the
 * foot of an article — moves the window rather than the page beneath it.
 * Anything the reader meant as "open the page itself", such as a new tab, is
 * left to the browser.
 */
function onContentClick(event: MouseEvent): void {
  if (!showing || event.defaultPrevented || !opensHere(event)) {
    return;
  }

  const link = (event.target as HTMLElement | null)?.closest('a');
  if (!link?.closest('#modal-content')) {
    return;
  }

  const id = postIdIn(link.getAttribute('href') ?? '');
  const title = titleOn(link);
  if (id && title) {
    event.preventDefault();
    openReader(id, title);
  }
}

/** A plain left click, not the browser's "open this somewhere else". */
export function opensHere(event: MouseEvent): boolean {
  return (
    (event.button ?? 0) === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

export function initReader(): void {
  showing = null;
  articles.clear();

  if (listening) {
    return;
  }
  listening = true;

  window.addEventListener('popstate', onPopState);
  onModalDismiss(onDismiss);
  // Delegated from the document: the dialog's content element is emptied and
  // refilled constantly, and a listener bound to it would not survive that.
  document.addEventListener('click', onContentClick);
}
