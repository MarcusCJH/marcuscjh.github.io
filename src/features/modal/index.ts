import { CSS_CLASSES } from '../../lib/constants';
import { DOMUtils } from '../../lib/dom';
import { markup, setHtml } from '../../lib/html';
import type { Config, ModalContent, ModalSource } from '../../types';
import { renderModalContent } from './content';

/** Where focus goes back to when the dialog closes. */
let lastFocusedElement: HTMLElement | null = null;

/** The shapes the dialog takes beyond the default content card. */
const VARIANTS = ['resume-modal', 'reader-modal'];

/**
 * Anything that wants a say in how the dialog is dismissed.
 *
 * The reading window registers one: it is a history entry as much as a
 * dialog, so its close button has to unwind the URL rather than merely hide
 * the thing. A handler that returns true has taken the dismissal over.
 */
const dismissHandlers = new Set<() => boolean>();

export function onModalDismiss(handler: () => boolean): void {
  dismissHandlers.add(handler);
}

function dismissModal(): void {
  for (const handler of dismissHandlers) {
    if (handler()) {
      return;
    }
  }
  closeModal();
}

/* The document-level keydown listener below is anonymous and never removed,
   so a second initModal() would run the focus trap twice per Tab: the second
   pass undoes the first and the trap silently stops holding focus. The app
   boots once, so this guard is belt and braces rather than a live fix. */
let initialised = false;

/**
 * Wire the dialog's dismissal paths: the close button, a click on the
 * backdrop, Escape, and Tab (which is kept inside the dialog).
 */
export function initModal(): void {
  if (initialised) {
    return;
  }
  initialised = true;

  const modalClose = DOMUtils.getElement('modal-close');
  const modalOverlay = DOMUtils.getElement('modal-overlay');

  modalClose?.addEventListener('click', () => dismissModal());

  modalOverlay?.addEventListener('click', e => {
    if (e.target === modalOverlay) {
      dismissModal();
    }
  });

  // Modal keyboard handling: Escape closes, Tab is trapped inside the dialog
  document.addEventListener('keydown', e => {
    const modal = DOMUtils.getElement('modal-overlay');
    if (!modal?.classList.contains(CSS_CLASSES.ACTIVE)) {
      return;
    }

    if (e.key === 'Escape') {
      dismissModal();
      return;
    }

    if (e.key === 'Tab') {
      trapModalFocus(e);
    }
  });
}

/**
 * Everything the dialog does around whatever is being shown inside it: the
 * variant, the title, the backdrop, the body scroll lock and focus.
 */
function present(
  title: string,
  variant: string | null,
  fill: (content: HTMLElement) => void
): void {
  const modal = DOMUtils.getElement('modal-overlay');
  const modalContainer = DOMUtils.getElement('modal-container');
  const modalTitle = DOMUtils.getElement('modal-title');
  const modalContent = DOMUtils.getElement('modal-content');

  if (!modal || !modalContainer || !modalTitle || !modalContent) {
    return;
  }

  const wasOpen = modal.classList.contains(CSS_CLASSES.ACTIVE);

  modalContainer.classList.remove(...VARIANTS);
  if (variant) {
    modalContainer.classList.add(variant);
  }
  modalTitle.textContent = title;
  fill(modalContent);
  modalContent.scrollTop = 0;

  // Swapping what an already-open dialog shows must not record a focus target
  // inside the dialog: closing would then hand focus back to nothing.
  if (!wasOpen) {
    lastFocusedElement = document.activeElement as HTMLElement | null;
  }
  modal.classList.add(CSS_CLASSES.ACTIVE);
  document.body.style.overflow = 'hidden';

  if (wasOpen) {
    // Whatever was clicked has just been replaced, so focus has to land
    // somewhere; there is no open transition to wait for this time.
    DOMUtils.getElement('modal-close')?.focus();
  } else {
    focusModalClose(modal);
  }
}

/** Renders whatever `data.json` has for a timeline entry, project or the CV. */
function fillFrom(data: ModalSource): (content: HTMLElement) => void {
  return content =>
    setHtml(
      content,
      data.modalContent
        ? renderModalContent(data.modalContent)
        : markup`<p class="modal-description">No additional information available.</p>`
    );
}

export function openModal(title: string, data: ModalSource): void {
  present(title, null, fillFrom(data));
}

/** The `resume` nav item: the CV, embedded as a full-width document. */
export function openResumeModal(config: Config): void {
  const resumeUrl =
    config.resumeUrl ||
    (config.cvDriveId ? `https://drive.google.com/file/d/${config.cvDriveId}/preview` : '');
  if (!resumeUrl) {
    return;
  }
  // The dialog's accessible name and the iframe's title, both from
  // data.json's `resumeTitle` — the only place that copy exists.
  const title = config.resumeTitle ?? '';
  const resume: ModalSource = {
    modalContent: { title, iframe: resumeUrl } satisfies ModalContent,
  };

  present(title, 'resume-modal', fillFrom(resume));
}

/**
 * A document this site has already built, shown as a window onto it.
 *
 * The body arrives as a node rather than a string because it was parsed from
 * one of this site's own pages — there is no markup to escape here, and
 * nothing to re-trust.
 */
export function openDocumentModal(title: string, body: Node): void {
  present(title, 'reader-modal', content => content.replaceChildren(body));
}

export function closeModal(): void {
  DOMUtils.getElement('modal-overlay')?.classList.remove(CSS_CLASSES.ACTIVE);
  DOMUtils.getElement('modal-container')?.classList.remove(...VARIANTS);
  document.body.style.overflow = 'auto';
  lastFocusedElement?.focus();
  lastFocusedElement = null;
}

/**
 * Move focus to the modal's close button once the open transition finishes.
 * The overlay delays its `visibility` change until the fade-out completes,
 * so until the open transition fires the button can still compute as hidden
 * and be unfocusable. The timeout is the fallback if no transition runs.
 */
function focusModalClose(modal: HTMLElement): void {
  const closeButton = DOMUtils.getElement('modal-close');
  if (!closeButton) {
    return;
  }

  let focused = false;
  const tryFocus = () => {
    if (focused || !modal.classList.contains(CSS_CLASSES.ACTIVE)) {
      return;
    }
    focused = true;
    closeButton.focus();
  };

  modal.addEventListener('transitionend', tryFocus, { once: true });
  window.setTimeout(tryFocus, 400);
}

function trapModalFocus(e: KeyboardEvent): void {
  const container = DOMUtils.getElement('modal-container');
  if (!container) {
    return;
  }

  const focusable = container.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), iframe, video, input, [tabindex]:not([tabindex="-1"])'
  );
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) {
    return;
  }

  const active = document.activeElement;

  if (e.shiftKey && (active === first || !container.contains(active))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (active === last || !container.contains(active))) {
    e.preventDefault();
    first.focus();
  }
}
