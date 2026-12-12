#!/usr/bin/env python3
"""The identity `public/data.json` owns, resolved once for both Python scripts.

`generate_readme.py` and `sync_card.py` publish the same handful of facts —
the owner's name, the site's one job title, its address, where he is — in two
different skins: a GitHub profile README and a vCard. Each used to resolve
them for itself, which is how the README template ended up with "Marcus Chan"
and "Singapore" spelled out in it and `https://marcuscjh.com` written three
times, while data.json already carried all three. Resolving them here means a
rename, a new title or a move is one edit to data.json.

`scripts/sync-blog.mjs` reads data.json too, for the Medium handle behind the
feed URL. It cannot import this: it is Node, because it needs the HTML
sanitiser. Two loaders in two languages is the cost of that and is left
alone — bridging them would be more machinery than the one field is worth.

Paths resolve against the repository, not the working directory, so either
script runs correctly from anywhere; the workflows run them from the root.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "public/data.json"


def load_data() -> dict:
    with DATA_PATH.open(encoding="utf-8") as handle:
        return json.load(handle)


def owner_name(config: dict) -> str:
    """The name a reader should see: the real one, not the site's handle."""
    return config.get("real_name") or config.get("name") or ""


def job_title(config: dict) -> str:
    """config.title is the site's one job title — every surface reads it, so
    no two of them can drift apart."""
    return config.get("title") or ""


def website(config: dict) -> str:
    """The site's own address, with no trailing slash assumptions."""
    return config.get("website") or ""


def location(config: dict) -> str:
    """The single locality the card carries, which is what a city-state is."""
    return (config.get("card") or {}).get("location") or ""
