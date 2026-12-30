#!/usr/bin/env python3
"""Generate and push GitHub profile README from portfolio public/data.json."""

import base64
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from portfolio_data import (
    ROOT,
    job_title,
    load_data,
    location,
    owner_name,
    social_url,
    website,
)

# ---------------------------------------------------------------------------
# Badge config — maps data.json values to shields.io params
# ---------------------------------------------------------------------------

# fmt: off
# Keyed on timeline[].company, which is the only part data.json decides; the
# colour, logo and title prefixes are presentation and live here. `label` is
# the vendor's name as a badge wants it, so it is given only where that is
# shorter than the name data.json carries — otherwise cert_cfg() reuses that
# name rather than restating it.
CERT_CFG = {
    "Anthropic": {
        "color": "D97757", "logo": "claude",
        "strip": ["Claude Certified "],
    },
    "Amazon Web Services": {
        "label": "AWS", "color": "FF9900", "logo": "aws",
        "strip": ["AWS Certified "],
    },
    "Google Cloud": {
        "label": "GCP", "color": "4285F4", "logo": "google-cloud",
    },
    "IBM Professional Certification": {
        "label": "HashiCorp", "color": "7B42BC", "logo": "terraform",
        "strip": ["HashiCorp Certified: "],
    },
    "Databricks": {
        "color": "FF3621", "logo": "databricks",
        "strip": ["Databricks Certified "],
    },
    "NVIDIA": {
        "color": "76B900", "logo": "nvidia",
        "strip": ["NVIDIA-Certified Associate: ", "NVIDIA-Certified "],
    },
    "Scrum Alliance": {
        "color": "009FDA", "logo": "scrumalliance",
    },
    "Alibaba Cloud": {
        "color": "FF6A00", "logo": "alibabacloud",
        "strip": ["Alibaba Cloud "],
    },
    "AXELOS": {
        "color": "6E1C7A",
    },
    "Pegasystems": {
        "label": "Pega", "color": "FF0000",
    },
}

# shields.io dropped some brands over trademark complaints (AWS, LinkedIn, Java)
# and carries no mark for generic concepts (SQL, code review). custom-icon-badges
# is a shields.io fork with the same URL grammar that serves those and falls back
# to simple-icons, so only the logos listed here need the alternate host.
#
# The fork serves both SVG and raster icons. It injects `* { fill: white }` into
# SVGs, so those honour logoColor and match the shields.io glyphs; rasters cannot
# be recoloured and render as coloured tiles. Prefer an SVG slug: `sql` is a black
# PNG, `amplify` a red JPEG, and `bedrock` a Minecraft block, hence the ones below.
SHIELDS_HOST = "https://img.shields.io"
CUSTOM_ICON_HOST = "https://custom-icon-badges.demolab.com"
CUSTOM_ICON_LOGOS = {
    "aws", "aws-lambda", "aws-amplify", "cloudwatch", "amazon-bedrock",
    "java", "database", "code-review", "linkedin-white",
}

# Header links come from data.json social[], so the two never drift. Colour and
# logo per platform; an unlisted platform still renders, just grey and unbranded.
SOCIAL_STYLE = {
    "LinkedIn": ("0077B5", "linkedin-white"),
    "GitHub":   ("181717", "github"),
    "Email":    ("D14836", "gmail"),
    "Telegram": ("2CA5E0", "telegram"),
    "Medium":   ("000000", "medium"),
    "Dev.To":   ("0A0A0A", "devdotto"),
}
# config.website is not in social[], so it is appended separately.
PORTFOLIO_STYLE = ("000000", "about.me")

# Logo per skill name, keyed on the name after strip_detail(). Entries with no
# recognisable brand mark are simply absent.
SKILL_LOGOS = {
    "TypeScript": "typescript", "Python": "python", "SQL": "database", "Java": "java",
    "Next.js": "nextdotjs", "Vite / PWA": "vite", "Django": "django",
    "FastAPI": "fastapi", "GraphQL": "graphql",
    "AWS Serverless": "aws-lambda", "AWS CDK": "aws", "Amplify": "aws-amplify",
    "Event-driven & Observability": "cloudwatch",
    "Alibaba Cloud Data & BI": "alibabacloud",
    "Terraform": "terraform", "Docker": "docker",
    "CI/CD & Automation": "githubactions", "Databricks": "databricks",
    "Amazon Bedrock": "amazon-bedrock", "SageMaker": "aws", "Local LLMs": "ollama",
    "Mentoring & Code Review": "code-review",
    "Agile / Scrum": "scrumalliance", "Jira": "jira",
}

# fmt: on

# Label and badge colour per data.json skill category (order comes from data.json)
SKILL_CFG = {
    "languages": ("Languages", "3178C6"),
    "fullstack": ("Full Stack", "009485"),
    "cloud": ("Cloud", "FF9900"),
    "platform": ("Platform & DevOps", "844FBA"),
    "ai": ("AI & Data", "D62976"),
    "leadership": ("Leadership", "4A5568"),
}

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def shield_enc(s: str) -> str:
    # Characters that need percent-encoding in a shields.io path segment
    _ENCODE = set("#%?&=+/")
    result = []
    for c in s:
        if c in ("-", "–", "—"):  # noqa: RUF001 — the dashes are the subject
            result.append("--")
        elif c == "_":
            result.append("__")
        elif c == " ":
            result.append("_")
        elif ord(c) > 127 or c in _ENCODE:
            result.append(urllib.parse.quote(c, safe=""))
        else:
            result.append(c)
    return "".join(result)


def make_badge(
    label: str,
    message: str | None = None,
    color: str = "555555",
    logo: str | None = None,
    style: str = "flat-square",
) -> str:
    text = shield_enc(label)
    if message is not None:
        text += f"-{shield_enc(message)}"
    host = CUSTOM_ICON_HOST if logo in CUSTOM_ICON_LOGOS else SHIELDS_HOST
    url = f"{host}/badge/{text}-{color}?style={style}&logoColor=white"
    if logo:
        url += f"&logo={logo}"
    alt = label if message is None else f"{label}: {message}"
    return f"![{alt}]({url})"


def strip_detail(item: str) -> str:
    """Drop parenthetical detail; the portfolio site carries the long form."""
    return re.sub(r"\s*\([^)]*\)", "", item).strip()


def cert_cfg(company: str) -> dict:
    """Badge presentation for a vendor, defaulted for one CERT_CFG omits."""
    return {
        "label": company,
        "color": "555555",
        "logo": None,
        "strip": [],
        **CERT_CFG.get(company, {}),
    }


def cert_message(title: str, cfg: dict) -> str:
    msg = title
    for prefix in cfg.get("strip", []):
        if msg.startswith(prefix):
            msg = msg[len(prefix) :]
            break
    msg = re.sub(r"\s*\(\d+\)$", "", msg)
    m = re.search(r"\(([A-Z®©]+)\)$", msg)
    if m:
        return m.group(1)
    # A badge is terse; "&" reads the same and keeps a name under the cut below.
    msg = msg.replace(" and ", " & ")
    if len(msg) > 30:
        words, acc = msg.split(), []
        for w in words:
            if acc and len(" ".join([*acc, w])) > 25:
                break
            acc.append(w)
        msg = " ".join(acc)
    return msg


def link_icon(text: str) -> str:
    t = text.lower()
    if "live" in t or "demo" in t:
        return "🌐"
    if "source" in t or "code" in t or "repo" in t:
        return "💻"
    if "story" in t or "article" in t or "medium" in t or "blog" in t or "read" in t:
        return "📝"
    return "🔗"


# content/blog is generated by scripts/sync-blog.mjs from the Medium feed and
# carries the absolute Medium URL per post, so these links need no rewriting.
# Medium holds the canonical URL and the claps, which is the point of linking it
# here rather than the site's reader copy.
BLOG_INDEX = ROOT / "content/blog/index.json"
WRITING_COUNT = 3
# How many rows the Featured Projects table gets. A README is a greeting, not
# the portfolio; the site itself carries the rest, behind the link below it.
PROJECT_COUNT = 6
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


def load_posts(path: Path = BLOG_INDEX) -> list[dict]:
    """Synced blog posts, newest first. Missing index is a warning, not fatal."""
    try:
        with open(path, encoding="utf-8") as f:
            posts = json.load(f)
    except FileNotFoundError:
        print(f"warning: {path} not found — Writing section omitted", file=sys.stderr)
        return []
    return sorted(posts, key=lambda p: p.get("date", ""), reverse=True)


def post_url(post: dict) -> str | None:
    """The post's Medium permalink, or None if the entry carries no link."""
    for link in post.get("links", []):
        if "medium.com" in link.get("url", ""):
            return link["url"]
    return None


def post_line(post: dict) -> str | None:
    url = post_url(post)
    if not url:
        return None
    meta = []
    m = re.match(r"(\d{4})-(\d{2})", post.get("date", ""))
    if m and 1 <= int(m.group(2)) <= 12:
        meta.append(f"{MONTHS[int(m.group(2)) - 1]} {m.group(1)}")
    if post.get("readingMinutes"):
        meta.append(f"{post['readingMinutes']} min read")
    suffix = f" <sub>{' · '.join(meta)}</sub>" if meta else ""
    return f"- **[{post.get('title', '').strip()}]({url})**{suffix}"


def abs_url(url: str, site: str) -> str:
    """Resolve a data.json link against the site root.

    data.json stores blog links as SPA-relative paths ("/blog/x/"), which are
    what the portfolio router wants. GitHub resolves a relative markdown link
    against the repo the README renders in, so "/blog/x/" would resolve to
    github.com/<user>/<repo>/blob/main/blog/x — a 404. A README needs every
    link absolute.
    """
    if url.startswith(("http://", "https://", "mailto:")):
        return url
    if not url.startswith("/"):
        raise ValueError(f"link is neither absolute nor site-relative: {url!r}")
    return urllib.parse.urljoin(site.rstrip("/") + "/", url.lstrip("/"))


def github_api(method: str, path: str, token: str, body: dict | None = None) -> dict:
    url = f"https://api.github.com{path}"
    headers = {
        "Authorization": f"token {token}",
        "Accept": "application/vnd.github.v3+json",
        "Content-Type": "application/json",
        "User-Agent": "readme-sync-bot",
    }
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read())
    except urllib.error.HTTPError as e:
        print(f"GitHub API {e.code}: {e.read().decode()}", file=sys.stderr)
        sys.exit(1)


# ---------------------------------------------------------------------------
# README generation
# ---------------------------------------------------------------------------


def generate_readme(data: dict) -> str:
    config = data["config"]
    timeline = data["timeline"]
    showcase = data["showcase"]
    skills = data.get("skills", {})

    # ── Identity ────────────────────────────────────────────────────────────
    # The heading, the line under it and every link back to the site used to
    # be literals in the template at the bottom of this function, so a
    # rename, a new title or a move had to be made here as well as in
    # data.json. They are resolved from it instead.
    name = owner_name(config)
    role = job_title(config)
    place = location(config)
    site = website(config)
    if not site:
        # Every README link has to be absolute (see abs_url), and the site is
        # what the relative ones are resolved against. Without it there is no
        # README to generate.
        sys.exit("refusing to generate: config.website is empty")
    # The footer links the site by name rather than by URL.
    site_label = urllib.parse.urlsplit(site).netloc

    # ── Current role ────────────────────────────────────────────────────────
    work = sorted(
        [t for t in timeline if t.get("category") == "work"],
        key=lambda x: x.get("order", 0),
        reverse=True,
    )
    current_role = ""
    if work and work[0].get("endDate", "").lower() in ("present", ""):
        company = work[0]["company"]
        current_role = f"{role} @ {company}"

    # ── About Me ─────────────────────────────────────────────────────────────
    summary = config.get("summary", "")
    about_block = f"> {summary}"
    if current_role:
        about_block += f"\n>\n> **Currently:** {current_role}"

    # ── Focus areas from skills section ─────────────────────────────────────
    # Two trailing spaces = markdown line break, matching the cert rows below
    focus_rows = []
    for cat, items in skills.items():
        if not items:
            continue
        label, color = SKILL_CFG.get(cat, (cat.title(), "555555"))
        badges = " ".join(
            make_badge(n, color=color, logo=SKILL_LOGOS.get(n))
            for n in (strip_detail(i) for i in items)
        )
        focus_rows.append(f"**{label}** &nbsp; {badges}")

    focus_section = "  \n".join(focus_rows)

    # ── Header links ────────────────────────────────────────────────────────
    socials = [
        (s["platform"], *SOCIAL_STYLE.get(s["platform"], ("555555", None)), s["url"])
        for s in data.get("social", [])
        if s.get("platform") and s.get("url")
    ]
    socials.append(("Portfolio", *PORTFOLIO_STYLE, site))

    unstyled = [p for p, *_ in socials if p not in SOCIAL_STYLE and p != "Portfolio"]
    if unstyled:
        print(f"note: no SOCIAL_STYLE for {', '.join(unstyled)} — grey, no logo", file=sys.stderr)

    social_links = "\n".join(
        f"[{make_badge(label, color=color, logo=logo, style='for-the-badge')}]({url})"
        for label, color, logo, url in socials
    )

    # ── Certifications grouped by vendor ────────────────────────────────────
    certs = sorted(
        [t for t in timeline if t.get("category") == "certification"],
        key=lambda x: x.get("order", 0),
        reverse=True,
    )

    groups: dict[str, list[str]] = {}
    for cert in certs:
        company = cert.get("company", "Other")
        cfg = cert_cfg(company)
        msg = cert_message(cert.get("title", ""), cfg)
        groups.setdefault(company, []).append(
            make_badge(cfg["label"], msg, cfg["color"], cfg.get("logo"))
        )

    # CERT_CFG order drives display order; any unlisted vendor goes last
    ordered = list(CERT_CFG) + [c for c in groups if c not in CERT_CFG]
    cert_rows = [f"**{c}** &nbsp; {' '.join(groups[c])}" for c in ordered if c in groups]

    cert_section = "  \n".join(cert_rows)

    # ── Projects table ────────────────────────────────────────────────────────
    table_rows, skipped = [], []
    for proj in showcase:
        if len(table_rows) == PROJECT_COUNT:
            break
        modal = proj.get("modalContent", {})
        links = modal.get("links", [])
        # A linkless project renders an empty cell and a title pointing at the
        # site root, so it does not earn one of the table's slots.
        if not links:
            skipped.append(proj.get("title", "?"))
            continue
        title = proj.get("title", modal.get("title", "")).replace("|", "\\|")
        techs = " · ".join(proj.get("technologies", [])).replace("|", "\\|")
        links = [dict(link, url=abs_url(link["url"], site)) for link in links]
        link_parts = [
            f"[{link_icon(link['text'])} {link['text']}]({link['url']})" for link in links
        ]
        table_rows.append(
            f"| **[{title}]({links[0]['url']})** | `{techs}` | {'&nbsp;&nbsp;'.join(link_parts)} |"
        )

    if skipped:
        print(f"note: skipped linkless showcase entries: {', '.join(skipped)}", file=sys.stderr)

    projects_table = "\n".join(table_rows)

    # A relative link renders as a 404 on github.com; never emit one.
    if re.search(r"\]\((?!https?://|mailto:)", projects_table):
        sys.exit("refusing to generate: relative link in projects table")

    # ── Writing ───────────────────────────────────────────────────────────────
    posts = load_posts()
    post_lines = [line for line in (post_line(p) for p in posts[:WRITING_COUNT]) if line]
    writing_section = ""
    if post_lines:
        # Medium holds the full archive; the site is the fallback if the
        # profile link ever leaves data.json.
        profile = social_url(data, "Medium") or site
        more = (
            f'\n\n<div align="right"><a href="{profile}">All {len(posts)} posts →</a></div>'
            if len(posts) > len(post_lines)
            else ""
        )
        writing_section = "---\n\n## Writing\n\n" + "\n".join(post_lines) + more + "\n\n"

    # ── Assemble ──────────────────────────────────────────────────────────────
    return f"""\
<div align="center">

# {name}

### {role} · {place}

{social_links}

</div>

---

## About Me

{about_block}

---

## Focus Areas

{focus_section}

<sub>What I'm working with right now, not a ceiling. Picking up new stacks is the part of the job I enjoy most.</sub>

---

## Certifications · {len(certs)}

{cert_section}

---

## Featured Projects

| Project | Stack | Links |
|---------|-------|-------|
{projects_table}

<div align="right"><a href="{site}">View all projects →</a></div>

{writing_section}---

<div align="center">
<sub>Updated automatically from <a href="{site}">{site_label}</a></sub>
</div>
"""


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

# The profile repo, which is a different repo from this one: GitHub renders
# <user>/<user>'s README on the profile page. data.json describes the site, not
# where this output is pushed, so this is the script's own to know.
PROFILE_README_API = "/repos/MarcusCJH/marcuscjh/contents/README.md"


def main() -> None:
    token = os.environ.get("PROFILE_README_TOKEN")
    if not token:
        print("PROFILE_README_TOKEN is not set.", file=sys.stderr)
        sys.exit(1)

    data = load_data()

    content = generate_readme(data)
    encoded = base64.b64encode(content.encode()).decode()

    current = github_api("GET", PROFILE_README_API, token)

    github_api(
        "PUT",
        PROFILE_README_API,
        token,
        {
            "message": "chore: sync profile README from portfolio data.json [skip ci]",
            "content": encoded,
            "sha": current["sha"],
        },
    )

    print("Profile README updated successfully.")


if __name__ == "__main__":
    main()
