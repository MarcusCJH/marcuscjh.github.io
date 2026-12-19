#!/usr/bin/env python3
"""Rebuild everything the /card contact page hands out, from data.json.

The printed name card points at /card. That page and the vCard behind its
button say the same things — a name, a role, an address, a few links and a
portrait — and until now they said them in three places: data.json, a
hand-made public/contact.vcf, and a hand-made crop of the photo. Changing a
role meant editing all three and noticing that you had to.

So data.json is the source and this script is the derivation. It reads
`config.title`, `config.card` and the name, address, website and socials that
were already there — through `scripts/portfolio_data.py`, so the profile
README resolves the same fields the same way — fetches the portrait named by
`config.card.photo.source`, and writes both artifacts:

    public/card/<photo.file>   the page's portrait, WebP
    public/contact.vcf         the vCard, with the same crop embedded as JPEG

Both stay committed, so the build never reaches the network and every change
to the card arrives as a reviewable diff. Nothing here hard-codes a name, a
URL or a job title; the only constants are encoder settings, which have one
consumer each and are not content.

    bun run sync:card

`.github/workflows/sync-card.yml` runs this and commits what changes.
"""

import base64
import io
import sys
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image

from portfolio_data import ROOT, job_title, load_data, location, owner_name, website

VCARD_PATH = ROOT / "public/contact.vcf"
PHOTO_DIR = ROOT / "public/card"

# --- Encoder settings. One consumer each; none of them are content. --------

# Taken off each edge of the centred square. The source is framed for a
# resume header, which leaves more room around the head than an avatar wants.
INSET = 0.07

# WebP's slowest search, for the copy the page loads. It buys ~7% over the
# default on a build step nobody waits on.
WEBP_QUALITY = 86
WEBP_METHOD = 6

# The vCard's copy has to be JPEG: it is what Contacts apps on both phones
# read, where WebP is still a coin toss.
JPEG_QUALITY = 82

# The page loads the portrait eagerly, above the fold, often on mobile data.
WEBP_BUDGET = 20 * 1024

# A vCard is read over AirDrop, QR and email, and some gateways still balk
# past a few hundred KB. The embedded JPEG is the only part that can grow.
VCARD_BUDGET = 256 * 1024

# RFC 2426 folds at 75 octets, continuing with a single leading space.
FOLD_WIDTH = 75


def fail(message: str) -> None:
    print(message, file=sys.stderr)
    sys.exit(1)


def fetch(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "card-sync-bot"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.read()
    except urllib.error.HTTPError as e:
        fail(f"Portrait fetch failed: HTTP {e.code} {e.reason}\n  {url}")
    except urllib.error.URLError as e:
        fail(f"Portrait fetch failed: {e.reason}\n  {url}")
    raise AssertionError("unreachable")


def crop_square(source: bytes, size: int) -> Image.Image:
    """The centred square, inset, at the size the page reserves for it."""
    try:
        image = Image.open(io.BytesIO(source))
        image.load()
    except OSError as e:
        fail(f"Portrait is not a readable image: {e}")

    width, height = image.size
    side = min(width, height)
    left = (width - side) // 2
    top = (height - side) // 2
    inset = int(side * INSET)
    box = (left + inset, top + inset, left + side - inset, top + side - inset)
    print(f"  source {width}x{height} {image.format} · crop {box} · output {size}x{size}")
    return image.crop(box).convert("RGB").resize((size, size), Image.LANCZOS)


def encode(image: Image.Image, image_format: str, **options: object) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, image_format, **options)
    return buffer.getvalue()


# --- vCard ------------------------------------------------------------------


def escape(value: str) -> str:
    """RFC 2426 text escaping: backslash, comma, semicolon, newline."""
    out = value.replace("\\", "\\\\")
    for char in (",", ";"):
        out = out.replace(char, "\\" + char)
    return out.replace("\n", "\\n")


def fold(line: str) -> list[str]:
    """One logical line as folded physical lines, counted in octets."""
    raw = line.encode("utf-8")
    if len(raw) <= FOLD_WIDTH:
        return [line]
    chunks = [raw[:FOLD_WIDTH]]
    rest = raw[FOLD_WIDTH:]
    while rest:
        # A continuation spends one octet on its leading space.
        chunks.append(rest[: FOLD_WIDTH - 1])
        rest = rest[FOLD_WIDTH - 1 :]
    return [chunks[0].decode("utf-8")] + [" " + c.decode("utf-8") for c in chunks[1:]]


def name_parts(full_name: str) -> tuple[str, str]:
    """`N`'s family and given names, from the one name data.json carries."""
    words = full_name.split()
    if len(words) < 2:
        return full_name, ""
    return words[-1], " ".join(words[:-1])


def vcard_lines(data: dict, photo_jpeg: bytes) -> list[str]:
    config = data.get("config", {})
    full_name = owner_name(config)
    family, given = name_parts(full_name)

    lines = ["BEGIN:VCARD", "VERSION:3.0"]

    # Says what the file is, to whoever opens it in an editor. Nothing else in
    # public/ marks a generated file, so a hand edit here looks like any other
    # until the next sync silently reverts it. An X- property is RFC 2426's
    # own extension point and `X-ABLabel` below is already one, so this fits
    # the template; readers skip the X- names they do not know, which keeps a
    # note meant for this repository out of a stranger's address book, where a
    # `NOTE:` would land in the visible notes field.
    lines.append("X-GENERATED-BY:scripts/sync_card.py - do not edit by hand")

    lines.append(f"N:{escape(family)};{escape(given)};;;")
    lines.append(f"FN:{escape(full_name)}")

    # The card page's role line reads the same field, so the two cannot drift
    # apart; so does the profile README's subtitle.
    role = job_title(config)
    if role:
        lines.append(f"TITLE:{escape(role)}")

    email = config.get("email") or ""
    if email:
        lines.append(f"EMAIL;TYPE=INTERNET,PREF:{escape(email)}")

    # Every address data.json carries, labelled as data.json labels it. The
    # site itself leads, then the socials in their configured order; the
    # mailto entry is skipped because EMAIL above already is it.
    urls: list[tuple[str, str]] = []
    site = website(config)
    if site:
        urls.append(("Website", site))
    for entry in data.get("social", []):
        url = entry.get("url") or ""
        if not url or url.startswith("mailto:"):
            continue
        urls.append((entry.get("platform") or entry.get("name") or "Link", url))

    for index, (label, url) in enumerate(urls, start=1):
        lines.append(f"item{index}.URL:{escape(url)}")
        lines.append(f"item{index}.X-ABLabel:{escape(label)}")

    # A single locality, which is what data.json carries and what a
    # city-state is: ADR is structured ;;street;locality;region;post;country.
    place = location(config)
    if place:
        locality = escape(place)
        lines.append(f"ADR;TYPE=WORK:;;;{locality};;;{locality}")

    if photo_jpeg:
        encoded = base64.b64encode(photo_jpeg).decode("ascii")
        lines.append(f"PHOTO;ENCODING=b;TYPE=JPEG:{encoded}")

    lines.append("END:VCARD")
    return lines


def render_vcard(data: dict, photo_jpeg: bytes) -> bytes:
    folded: list[str] = []
    for line in vcard_lines(data, photo_jpeg):
        folded.extend(fold(line))
    # CRLF per RFC 2426, including after the last line. `.gitattributes`
    # marks *.vcf binary so Git never rewrites these.
    return ("\r\n".join(folded) + "\r\n").encode("utf-8")


# --- Entry point ------------------------------------------------------------


def write_if_changed(path: Path, payload: bytes, label: str) -> bool:
    current = path.read_bytes() if path.exists() else None
    if current == payload:
        print(f"  {label} unchanged ({len(payload):,} bytes)")
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(payload)
    was = f", was {len(current):,}" if current is not None else ""
    print(f"  {label} written ({len(payload):,} bytes{was})")
    return True


def main() -> None:
    data = load_data()
    card = data.get("config", {}).get("card")
    if not card:
        fail("data.json has no config.card; nothing to build. See _instructions.")

    photo = card.get("photo") or {}
    source_url = photo.get("source")
    file_name = photo.get("file")
    size = photo.get("size")
    if not (source_url and file_name and size):
        fail("config.card.photo needs `source`, `file` and `size`.")

    cropped = crop_square(fetch(source_url), int(size))
    webp = encode(cropped, "WEBP", quality=WEBP_QUALITY, method=WEBP_METHOD)
    jpeg = encode(cropped, "JPEG", quality=JPEG_QUALITY, optimize=True)
    vcard = render_vcard(data, jpeg)

    # A portrait that will not encode small enough is a judgement call for a
    # person, not something to quietly commit and slow the card page with.
    if len(webp) > WEBP_BUDGET:
        fail(
            f"Portrait is {len(webp):,} bytes, over the {WEBP_BUDGET:,}-byte budget.\n"
            "Lower WEBP_QUALITY in this script, or crop the source tighter."
        )
    if len(vcard) > VCARD_BUDGET:
        fail(
            f"vCard is {len(vcard):,} bytes, over the {VCARD_BUDGET:,}-byte budget.\n"
            "Lower JPEG_QUALITY in this script."
        )

    changed = write_if_changed(PHOTO_DIR / file_name, webp, file_name)
    changed |= write_if_changed(VCARD_PATH, vcard, VCARD_PATH.name)
    print("\nCard is up to date." if not changed else "\nCard rebuilt.")


if __name__ == "__main__":
    main()
