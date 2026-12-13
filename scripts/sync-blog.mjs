#!/usr/bin/env node
/**
 * Sync the blog from Medium.
 *
 * Medium is the source of truth. This pulls the RSS feed and writes two
 * things into `content/blog`: `<id>.html` per article, and `index.json`
 * listing each post's title, date, tags, reading time, opening paragraphs and
 * the link back. The build reads both and turns them into the home page's
 * blog band, `/blog/` and a page per post.
 *
 * Nothing generated goes into `public/data.json`. That file is hand-written
 * and the browser downloads it on every visit; this is machine output, most of
 * which only the build ever reads.
 *
 * It adds and updates; it never removes. The feed is a window on the most
 * recent posts rather than a list of everything published, so a post that
 * falls off the end of it keeps its entry and its page — those URLs are
 * public, and the length of Medium's feed is no reason for this site to start
 * answering 404 to them. Retiring a post is deliberate: delete its entry from
 * `content/blog/index.json` and its file beside it.
 *
 *   pnpm run sync:blog
 *   pnpm run sync:blog -- --feed <url>
 *
 * The article itself is hosted here so a reader never has to leave to finish
 * it. Medium still holds the canonical URL, so this copy is not what ranks —
 * it is what the reader gets. The images stay on Medium's CDN: mirroring them
 * costs ~40 MB, almost all of it animated GIFs that Medium will not re-encode,
 * against ~63 KB for the text. `index.html` allows that one host under
 * `img-src` for this reason.
 *
 * The result is committed, so the build never touches the network: a Medium
 * outage cannot break a deploy, and every change arrives as a reviewable diff.
 * `.github/workflows/sync-blog.yml` runs this daily and commits what changes.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import sanitizeHtml from 'sanitize-html';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONTENT_DIR = path.join(ROOT, 'content/blog');
const INDEX_PATH = path.join(CONTENT_DIR, 'index.json');
const DATA_PATH = path.join(ROOT, 'public/data.json');

/**
 * The feed to pull: `--feed <url>`, or the Medium profile data.json already
 * links to, with `/feed` on the end.
 *
 * Derived rather than written here so the handle lives in one place — the
 * same entry that puts the Medium link in the site's footer.
 */
function resolveFeedUrl(args) {
  if (args.includes('--feed')) {
    const given = args[args.indexOf('--feed') + 1];
    if (!given) {
      throw new Error('--feed needs a URL.');
    }
    return given;
  }

  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf-8'));
  const profile = (data.social ?? []).find(item => (item.platform ?? item.name) === 'Medium');
  if (!profile?.url) {
    throw new Error(
      'No Medium profile in public/data.json (social[].platform === "Medium"); pass --feed <url>.'
    );
  }
  return `${profile.url.replace(/\/$/, '')}/feed`;
}

/**
 * Nicer slugs than Medium's, keyed by the hex id at the end of its URL. A post
 * that is not listed here falls back to Medium's own slug with that id
 * stripped, so publishing does not require touching this file. These are
 * public URLs: changing an existing one breaks every link to it.
 */
const SLUG_OVERRIDES = {
  '159677f6b566': 'receipt-splitter',
  '2200cf603aca': 'bouncerbot-email-validation',
  f0507e76ae2c: 'apple-push-notifications-aws-sns',
  '5b14bbc877aa': 'rebuilding-my-portfolio-with-ai',
  d02c1da6dd53: 'building-a-game-with-amazon-q',
  '4465f7bc4c25': 'aws-recertification-gamification',
  bd3c43440662: 'amazon-connect-incident-response',
};

/** Medium's tag slugs, written the way the industry writes them. */
const TAG_LABELS = {
  ai: 'AI',
  'amazon-web-services': 'AWS',
  aws: 'AWS',
  'aws-cdk': 'AWS CDK',
  'aws-certification': 'AWS certification',
  'aws-lambda': 'AWS Lambda',
  ios: 'iOS',
  llm: 'LLM',
  'push-notification': 'Push notifications',
  'vibe-coding': 'Vibe coding',
};

/**
 * Feed content is untrusted input even though it is the author's own writing:
 * it arrives over the network and is spliced into pages. Medium's articles use
 * a small, plain set of tags, so the allowlist is deliberately narrow.
 */
const SANITIZE = {
  allowedTags: [
    'p',
    'h2',
    'h3',
    'h4',
    'blockquote',
    'ul',
    'ol',
    'li',
    'pre',
    'code',
    'strong',
    'em',
    'b',
    'i',
    'br',
    'hr',
    'figure',
    'figcaption',
    'img',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'a',
  ],
  allowedAttributes: {
    a: ['href', 'title'],
    img: ['src', 'alt', 'width', 'height', 'loading', 'decoding'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  // Medium starts its sections at h3; the page supplies the h1, so promoting
  // each level gives the document a correct outline.
  transformTags: { h3: 'h2', h4: 'h3' },
};

const cdata = value => value.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1').trim();

const field = (item, name) => {
  const match = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(item);
  return match ? cdata(match[1]) : '';
};

const text = html => sanitizeHtml(html, { allowedTags: [] }).replace(/\s+/g, ' ').trim();

/** The opening prose: the first couple of real paragraphs, as plain text. */
const excerpt = content =>
  [...content.matchAll(/<(p|blockquote)>([\s\S]*?)<\/\1>/g)]
    .map(match => text(match[2]))
    .filter(paragraph => paragraph.length > 40)
    .slice(0, 2);

const prettyTag = slug =>
  TAG_LABELS[slug] ?? slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, ' ');

/** Medium's own additions, which have no place on this site. */
const dropMediumFurniture = html =>
  html
    // The read-tracking pixel appended to every full-text RSS item.
    .replace(/<img[^>]*medium\.com\/_\/stat[^>]*>/g, '')
    // The sign-off, whose links are the site footer here.
    .replace(/<p>\s*Connect with me on[\s\S]*?<\/p>\s*$/i, '')
    .trim();

/**
 * Give every image its loading hints.
 *
 * No width or height: those would have to be measured by asking Medium's CDN
 * for each file's header, and it declines to serve anything that is not a
 * browser. Images therefore render at their natural size, capped at the
 * measure, at the cost of some layout shift as lazy images arrive.
 *
 * Each tag is rewritten from its attributes rather than matched whole: the
 * sanitiser reorders attributes and self-closes the element, so the shape it
 * emits is not the shape the feed supplied.
 */
function annotateImages(html) {
  return html.replace(/<img([^>]*)>/g, (tag, rawAttrs) => {
    const attrs = rawAttrs.replace(/\s*\/$/, '');
    return `<img loading="lazy" decoding="async"${attrs}>`;
  });
}

function parsePost(item) {
  const link = (field(item, 'link') || '').split('?')[0];
  const mediumSlug = link.split('/').pop() ?? '';
  const mediumId = /-([0-9a-f]{12})$/.exec(mediumSlug)?.[1] ?? mediumSlug;
  const raw = field(item, 'content:encoded');
  const body = annotateImages(sanitizeHtml(dropMediumFurniture(raw), SANITIZE));

  return {
    body,
    entry: {
      id: SLUG_OVERRIDES[mediumId] ?? mediumSlug.replace(/-[0-9a-f]{12}$/, ''),
      title: field(item, 'title'),
      date: new Date(field(item, 'pubDate')).toISOString().slice(0, 10),
      readingMinutes: Math.max(1, Math.round(text(body).split(/\s+/).length / 200)),
      tags: [...item.matchAll(/<category>([\s\S]*?)<\/category>/g)].map(match =>
        prettyTag(cdata(match[1]))
      ),
      intro: excerpt(body),
      links: [{ text: 'Read on Medium', url: link }],
    },
  };
}

const feedUrl = resolveFeedUrl(process.argv.slice(2));

console.log(`Fetching ${feedUrl}`);
const response = await fetch(feedUrl, { headers: { accept: 'application/rss+xml, text/xml' } });
if (!response.ok) {
  throw new Error(`Feed request failed: ${response.status} ${response.statusText}`);
}

const items = (await response.text())
  .split('<item>')
  .slice(1)
  .map(chunk => chunk.split('</item>')[0] ?? '');
const posts = items.map(parsePost).filter(post => post.entry.title && post.entry.id);

if (posts.length === 0) {
  throw new Error('Feed parsed to zero posts; refusing to treat that as a sync.');
}

fs.mkdirSync(CONTENT_DIR, { recursive: true });
for (const { entry, body } of posts) {
  fs.writeFileSync(path.join(CONTENT_DIR, `${entry.id}.html`), body + '\n');
  const images = [...body.matchAll(/<img/g)].length;
  console.log(
    `  ${entry.date}  ${entry.id.padEnd(34)} ${(body.length / 1024).toFixed(1).padStart(5)} KB · ${images} images`
  );
}

// Keyed by id so the feed updates what it carries and leaves the rest alone.
const existing = fs.existsSync(INDEX_PATH) ? JSON.parse(fs.readFileSync(INDEX_PATH, 'utf-8')) : [];
const entries = new Map(existing.map(entry => [entry.id, entry]));
for (const { entry } of posts) {
  entries.set(entry.id, entry);
}
const index = [...entries.values()].sort((a, b) => b.date.localeCompare(a.date));
fs.writeFileSync(INDEX_PATH, JSON.stringify(index, null, 2) + '\n');

const total = posts.reduce((sum, post) => sum + post.body.length, 0);
const kept = index.length - posts.length;
console.log(
  `\nFeed carried ${posts.length} posts · ${(total / 1024).toFixed(0)} KB of article text` +
    (kept > 0
      ? `\n${kept} older ${kept === 1 ? 'post is' : 'posts are'} kept from earlier runs`
      : '')
);
