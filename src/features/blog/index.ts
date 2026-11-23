import { DOMUtils } from '../../lib/dom';
import { opensHere } from '../reader';

/**
 * Make the prerendered blog band interactive.
 *
 * There is nothing to render here. The band is written at build time and is
 * the same markup on every visit, so the browser's only job is to intercept
 * it: the title is a real link to the post's own page, and this turns a
 * plain click on it into the reading window instead of a navigation.
 *
 * The link is the control, and CSS stretches it over the whole row, so the
 * row needs no role, no tab stop and no key handling of its own. It had all
 * three once: that made every post two tab stops, and because a button's
 * children are presentational it took the titles out of the heading list.
 *
 * The title travels with the id. The band holds the newest few posts, not
 * all of them, so it is in no position to be asked afterwards what a post
 * is called; the row that was clicked already knows.
 */
export function initBlog(openPost: (id: string, title: string) => void): void {
  const band = DOMUtils.getElement('blog-grid');

  band?.querySelectorAll<HTMLElement>('[data-blog-item]').forEach(row => {
    const id = row.dataset.postId;
    const link = row.querySelector('a');
    const title = row.querySelector('.blog-row-title a')?.textContent?.trim();
    if (!id || !title || !link) {
      return;
    }

    link.addEventListener('click', event => {
      // A plain click opens the window over the home page. Anything the
      // reader meant as "open the page itself" — a new tab, a new window —
      // is left to the browser, and the href is what it acts on.
      if (opensHere(event)) {
        event.preventDefault();
        openPost(id, title);
      }
    });
  });
}
