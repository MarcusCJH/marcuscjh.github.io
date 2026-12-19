# content/blog

Generated, all of it, by `scripts/sync_blog.py` from the Medium feed:

| | |
|---|---|
| `index.json` | the post list — title, date, tags, reading time, opening paragraphs, the link back |
| `<id>.html` | one article body per entry in it |

Do not edit either by hand; the next sync overwrites anything still in the
feed. Nothing generated goes into `public/data.json` — that file is yours, and
the browser downloads it on every visit.

```
bun run sync:blog               # the live feed
bun run sync:blog --feed <url>  # a saved copy, for working offline
```

The build reads the committed copy, never the network, so a Medium outage
cannot break a deploy and every change arrives as a reviewable diff.
`.github/workflows/sync-blog.yml` runs the sync daily at 03:00 UTC and commits
whatever differs.

## What is in an article file

The body only — no `<html>`, no heading above it, no site chrome. The
page shell adds those. The HTML has been through `nh3` — Ammonia, which
parses the markup the way a browser does — against a small allowlist, Medium's tracking pixel and its sign-off paragraph are
dropped, and `h3`/`h4` are promoted to `h2`/`h3` so each page has one `h1` and
a correct outline beneath it.

## Three things to know

**The sync never deletes.** The feed carries only Medium's most recent posts,
so an older one eventually drops out of it — and its page must not drop off
this site with it, because the URL is public. The sync adds and updates; it
leaves everything else alone. Retiring a post is therefore deliberate: delete
its entry from `index.json` and its `<id>.html` beside it.

**The browser never reads `index.json`.** The build turns it into the band,
`/blog/`, the post pages, the sitemap and the schema, all at build time. The
band ships prerendered and the script only wires it up, so no post data is
fetched at runtime — a post's text reaches the reader from its own page, and
only when they ask for it.

**Images are not mirrored.** They stay on Medium's CDN, which `index.html`
allows under `img-src` for exactly this reason: mirroring costs about 40 MB,
nearly all of it animated GIFs Medium will not re-encode, against about 63 KB
for the text. They carry no `width`/`height` either — measuring them means
asking that CDN for each file's header, which it refuses to anything that is
not a browser — so the article shifts a little as lazy images arrive.

## Adding a post

Publish on Medium and wait for the sync, or run it yourself. Nothing here
needs editing: the slug comes from Medium's own, minus the hex id. Add an
entry to `SLUG_OVERRIDES` in the sync script only to choose a nicer URL, and
only before the post is first published here — changing one afterwards breaks
every link to it.
