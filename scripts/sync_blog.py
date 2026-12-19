#!/usr/bin/env python3
"""Sync the blog from Medium.

Medium is the source of truth. This pulls the RSS feed and writes two
things into `content/blog`: `<id>.html` per article, and `index.json`
listing each post's title, date, tags, reading time, opening paragraphs and
the link back. The build reads both and turns them into the home page's
blog band, `/blog/` and a page per post.

Nothing generated goes into `public/data.json`. That file is hand-written
and the browser downloads it on every visit; this is machine output, most of
which only the build ever reads.

It adds and updates; it never removes. The feed is a window on the most
recent posts rather than a list of everything published, so a post that
falls off the end of it keeps its entry and its page — those URLs are
public, and the length of Medium's feed is no reason for this site to start
answering 404 to them. Retiring a post is deliberate: delete its entry from
`content/blog/index.json` and its file beside it.

    bun run sync:blog
    bun run sync:blog --feed <url>

The article itself is hosted here so a reader never has to leave to finish
it. Medium still holds the canonical URL, so this copy is not what ranks —
it is what the reader gets. The images stay on Medium's CDN: mirroring them
costs ~40 MB, almost all of it animated GIFs that Medium will not re-encode,
against ~63 KB for the text. `index.html` allows that one host under
`img-src` for this reason.

The result is committed, so the build never touches the network: a Medium
outage cannot break a deploy, and every change arrives as a reviewable diff.
`.github/workflows/sync-blog.yml` runs this daily and commits what changes.

The sanitiser is `nh3`, the only dependency any script here has beyond the
standard library and Pillow. It is a wrapper on Ammonia, which parses the
markup with the same engine a browser uses rather than matching tags with
patterns, so the allowlist below is enforced against what the HTML means and
not what it looks like.
"""

import html
import json
import math
import re
import sys
import urllib.error
import urllib.request
from datetime import UTC
from email.utils import parsedate_to_datetime
from itertools import islice
from pathlib import Path

import nh3

from portfolio_data import ROOT, load_data, social_url

CONTENT_DIR = ROOT / "content/blog"
INDEX_PATH = CONTENT_DIR / "index.json"

# Nicer slugs than Medium's, keyed by the hex id at the end of its URL. A post
# that is not listed here falls back to Medium's own slug with that id
# stripped, so publishing does not require touching this file. These are
# public URLs: changing an existing one breaks every link to it.
SLUG_OVERRIDES = {
    "159677f6b566": "receipt-splitter",
    "2200cf603aca": "bouncerbot-email-validation",
    "f0507e76ae2c": "apple-push-notifications-aws-sns",
    "5b14bbc877aa": "rebuilding-my-portfolio-with-ai",
    "d02c1da6dd53": "building-a-game-with-amazon-q",
    "4465f7bc4c25": "aws-recertification-gamification",
    "bd3c43440662": "amazon-connect-incident-response",
}

# Medium's tag slugs, written the way the industry writes them.
TAG_LABELS = {
    "ai": "AI",
    "amazon-web-services": "AWS",
    "aws": "AWS",
    "aws-cdk": "AWS CDK",
    "aws-certification": "AWS certification",
    "aws-lambda": "AWS Lambda",
    "ios": "iOS",
    "llm": "LLM",
    "push-notification": "Push notifications",
    "vibe-coding": "Vibe coding",
}

# Feed content is untrusted input even though it is the author's own writing:
# it arrives over the network and is spliced into pages. Medium's articles use
# a small, plain set of tags, so the allowlist is deliberately narrow.
# fmt: off
ALLOWED_TAGS = {
    "p", "h2", "h3", "h4", "blockquote", "ul", "ol", "li", "pre", "code",
    "strong", "em", "b", "i", "br", "hr", "figure", "figcaption", "img",
    "table", "thead", "tbody", "tr", "th", "td", "a",
}
# fmt: on
ALLOWED_ATTRIBUTES = {
    "a": {"href", "title"},
    "img": {"src", "alt", "width", "height", "loading", "decoding"},
}
ALLOWED_SCHEMES = {"http", "https", "mailto"}

# Medium starts its sections at h3; the page supplies the h1, so promoting
# each level gives the document a correct outline. Ammonia has no hook for
# renaming a tag, so this happens before the markup is cleaned, in one pass:
# h3 and h4 are rewritten together, or h4 would be promoted twice.
PROMOTED_HEADINGS = {"3": "2", "4": "3"}

# The words-per-minute a reading estimate assumes.
WORDS_PER_MINUTE = 200

# An opening paragraph shorter than this is a caption, a lead-in or an aside,
# not the start of the article.
INTRO_MIN_CHARS = 40
INTRO_PARAGRAPHS = 2


def fail(message: str) -> None:
    print(message, file=sys.stderr)
    sys.exit(1)


def resolve_feed_url(args: list[str]) -> str:
    """The feed to pull: `--feed <url>`, or the Medium profile data.json
    already links to, with `/feed` on the end.

    Derived rather than written here so the handle lives in one place — the
    same entry that puts the Medium link in the site's footer.
    """
    if "--feed" in args:
        index = args.index("--feed") + 1
        if index >= len(args):
            fail("--feed needs a URL.")
        return args[index]

    profile = social_url(load_data(), "Medium")
    if not profile:
        fail(
            'No Medium profile in public/data.json (social[].platform == "Medium"); '
            "pass --feed <url>."
        )
    return f"{profile.rstrip('/')}/feed"


def fetch(url: str) -> str:
    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/rss+xml, text/xml",
            "User-Agent": "blog-sync-bot",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        fail(f"Feed request failed: HTTP {e.code} {e.reason}\n  {url}")
    except urllib.error.URLError as e:
        fail(f"Feed request failed: {e.reason}\n  {url}")
    raise AssertionError("unreachable")


# --- Feed fields ------------------------------------------------------------


def cdata(value: str) -> str:
    match = re.fullmatch(r"<!\[CDATA\[(.*)\]\]>", value, re.DOTALL)
    return (match.group(1) if match else value).strip()


def field(item: str, name: str) -> str:
    match = re.search(f"<{name}>(.*?)</{name}>", item, re.DOTALL)
    return cdata(match.group(1)) if match else ""


def pretty_tag(slug: str) -> str:
    return TAG_LABELS.get(slug) or slug[:1].upper() + slug[1:].replace("-", " ")


def iso_date(pub_date: str) -> str:
    """The day Medium published the post, in UTC, as the index records it."""
    return parsedate_to_datetime(pub_date).astimezone(UTC).date().isoformat()


# --- Article body -----------------------------------------------------------


def text(markup: str) -> str:
    """The markup as plain prose, for counting and excerpting.

    The references are resolved, not left as `&amp;` and `&nbsp;`: this is
    text, and the page escapes it again when it renders `intro`, so an entity
    surviving here is one a reader sees spelled out. Resolving it also puts a
    non-breaking space back under the whitespace collapse below, which is
    what keeps it out of a reading estimate's word count.
    """
    return re.sub(r"\s+", " ", html.unescape(nh3.clean(markup, tags=set()))).strip()


def excerpt(content: str) -> list[str]:
    """The opening prose: the first couple of real paragraphs, as plain text."""
    paragraphs = (
        text(match.group(2))
        for match in re.finditer(r"<(p|blockquote)>(.*?)</\1>", content, re.DOTALL)
    )
    kept = (p for p in paragraphs if len(p) > INTRO_MIN_CHARS)
    return list(islice(kept, INTRO_PARAGRAPHS))


def reading_minutes(body: str) -> int:
    words = len(text(body).split())
    return max(1, math.floor(words / WORDS_PER_MINUTE + 0.5))


def drop_medium_furniture(markup: str) -> str:
    """Medium's own additions, which have no place on this site."""
    # The read-tracking pixel appended to every full-text RSS item.
    markup = re.sub(r"<img[^>]*medium\.com/_/stat[^>]*>", "", markup)
    # The sign-off, whose links are the site footer here.
    markup = re.sub(
        r"<p>\s*Connect with me on.*?</p>\s*$", "", markup, flags=re.DOTALL | re.IGNORECASE
    )
    return markup.strip()


def promote_headings(markup: str) -> str:
    return re.sub(
        r"<(/?)h([34])\b",
        lambda m: f"<{m.group(1)}h{PROMOTED_HEADINGS[m.group(2)]}",
        markup,
    )


def annotate_images(markup: str) -> str:
    """Give every image its loading hints.

    No width or height: those would have to be measured by asking Medium's CDN
    for each file's header, and it declines to serve anything that is not a
    browser. Images therefore render at their natural size, capped at the
    measure, at the cost of some layout shift as lazy images arrive.

    Each tag is rewritten from its attributes rather than matched whole: the
    sanitiser reorders attributes and drops the feed's self-closing slash, so
    the shape it emits is not the shape the feed supplied.
    """
    return re.sub(
        r"<img([^>]*)>",
        lambda m: f'<img loading="lazy" decoding="async"{m.group(1).rstrip("/").rstrip()}>',
        markup,
    )


def sanitize(markup: str) -> str:
    return nh3.clean(
        promote_headings(markup),
        tags=ALLOWED_TAGS,
        attributes=ALLOWED_ATTRIBUTES,
        url_schemes=ALLOWED_SCHEMES,
        # sanitize-html, which this replaced, added no `rel`; Ammonia adds one
        # by default, which would rewrite every link in the committed copy.
        link_rel=None,
    )


def parse_post(item: str) -> tuple[dict, str]:
    """One `<item>` as the index entry it becomes and the article body."""
    link = field(item, "link").split("?")[0]
    medium_slug = link.rstrip("/").split("/")[-1]
    trailing_id = re.search(r"-([0-9a-f]{12})$", medium_slug)
    medium_id = trailing_id.group(1) if trailing_id else medium_slug
    body = annotate_images(sanitize(drop_medium_furniture(field(item, "content:encoded"))))

    entry = {
        "id": SLUG_OVERRIDES.get(medium_id) or re.sub(r"-[0-9a-f]{12}$", "", medium_slug),
        "title": field(item, "title"),
        "date": iso_date(field(item, "pubDate")),
        "readingMinutes": reading_minutes(body),
        "tags": [
            pretty_tag(cdata(match.group(1)))
            for match in re.finditer(r"<category>(.*?)</category>", item, re.DOTALL)
        ],
        "intro": excerpt(body),
        "links": [{"text": "Read on Medium", "url": link}],
    }
    return entry, body


# --- Entry point ------------------------------------------------------------


def write_text(path: Path, payload: str) -> None:
    # Newline pinned: these are committed, and Git would otherwise see every
    # line of every article rewritten when the sync runs on Windows.
    path.write_text(payload, encoding="utf-8", newline="\n")


def main() -> None:
    feed_url = resolve_feed_url(sys.argv[1:])
    print(f"Fetching {feed_url}")

    items = [chunk.split("</item>")[0] for chunk in fetch(feed_url).split("<item>")[1:]]
    posts = [parse_post(item) for item in items]
    posts = [(entry, body) for entry, body in posts if entry["title"] and entry["id"]]

    if not posts:
        fail("Feed parsed to zero posts; refusing to treat that as a sync.")

    CONTENT_DIR.mkdir(parents=True, exist_ok=True)
    for entry, body in posts:
        write_text(CONTENT_DIR / f"{entry['id']}.html", body + "\n")
        images = body.count("<img")
        print(f"  {entry['date']}  {entry['id']:<34} {len(body) / 1024:>5.1f} KB · {images} images")

    # Keyed by id so the feed updates what it carries and leaves the rest alone.
    existing = json.loads(INDEX_PATH.read_text(encoding="utf-8")) if INDEX_PATH.exists() else []
    entries = {entry["id"]: entry for entry in existing}
    for entry, _ in posts:
        entries[entry["id"]] = entry
    index = sorted(entries.values(), key=lambda entry: entry["date"], reverse=True)
    write_text(INDEX_PATH, json.dumps(index, indent=2, ensure_ascii=False) + "\n")

    total = sum(len(body) for _, body in posts)
    kept = len(index) - len(posts)
    print(
        f"\nFeed carried {len(posts)} posts · {total / 1024:.0f} KB of article text"
        + (
            f"\n{kept} older {'post is' if kept == 1 else 'posts are'} kept from earlier runs"
            if kept > 0
            else ""
        )
    )


if __name__ == "__main__":
    main()
