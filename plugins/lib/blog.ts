/** Helpers shared by every generator that reads the blog list. */

import { siteContext } from './site.ts';
import type { SiteData, BlogPost } from '../types.ts';

/** Join a short list as prose: `a`, `a and b`, `a, b and c`. */
function formatList(items: string[]): string {
  if (items.length < 2) {
    return items[0] ?? '';
  }
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * The posts, newest first.
 *
 * Every generator orders them through this, so data.json's order never
 * decides what readers, the sitemap and the JSON-LD disagree about.
 */
export function orderedPosts(data: SiteData): BlogPost[] {
  return [...data.blog].sort((a, b) => b.date.localeCompare(a.date));
}

/** `7 posts`, or `1 post`: the size of the archive, said once. */
export function postCount(posts: BlogPost[]): string {
  return `${posts.length} ${posts.length === 1 ? 'post' : 'posts'}`;
}

/**
 * One sentence describing the blog as a whole, shared by the `Blog`
 * JSON-LD, the index page's meta description and its on-page lead.
 *
 * The topics are the most-used tags rather than the newest post's, so the
 * sentence describes the body of work instead of whatever went up last.
 */
export function blogDescription(data: SiteData, topicCount = 3): string {
  const { authorName, jobTitle } = siteContext(data);
  const byline = jobTitle ? `${authorName}, ${jobTitle}` : authorName;

  const frequencies = new Map<string, number>();
  for (const post of orderedPosts(data)) {
    for (const tag of post.tags ?? []) {
      frequencies.set(tag, (frequencies.get(tag) ?? 0) + 1);
    }
  }
  // Insertion order breaks ties, so an equally-used tag keeps the order the
  // posts gave it and the sentence stays stable between builds.
  const topics = [...frequencies.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topicCount)
    .map(([tag]) => tag);

  return topics.length
    ? `Articles and notes on ${formatList(topics)} by ${byline}.`
    : `Articles and notes by ${byline}.`;
}
