#!/usr/bin/env python3
"""Builds _careers/interview/index.html: the careers page itself, with the interview link's own card and icon.

Interview links texted from Command Center → Hiring are https://dovetail-f863c.web.app/interview/#iv=<application>.<secret>.
Messages builds the link's preview by loading that address (and running its scripts), so the page there must be the real
scheduling page with the interview card in its own head, never a redirect to the careers page and its "Now hiring" card.
This copies _careers/index.html and swaps only the head's title, description, link-card tags and icons, plus a <base> so
its fonts and links resolve from the site root. Run it after changing _careers/index.html; --check fails if it's stale.
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "_careers" / "index.html", ROOT / "_careers" / "interview" / "index.html"
SITE = "https://dovetail-f863c.web.app/"
TITLE = "Pick a time for your intro call"
DESC = "Choose the day and time that works for you. It takes a few seconds."
HEAD = f'''<meta name="description" content="{DESC}">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#0b1f4b">
<!-- Built by tools/careers_interview.py from ../index.html. The card a text message shows for an interview link. -->
<meta property="og:type" content="website">
<meta property="og:site_name" content="Dovetail Investment Group">
<meta property="og:title" content="{TITLE}">
<meta property="og:description" content="{DESC}">
<meta property="og:url" content="{SITE}interview/">
<meta property="og:image" content="{SITE}interview-card.jpg">
<meta property="og:image:secure_url" content="{SITE}interview-card.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A calendar with a day checked and a phone: pick a time for your intro call">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{TITLE}">
<meta name="twitter:description" content="{DESC}">
<meta name="twitter:image" content="{SITE}interview-card.jpg">
<link rel="icon" type="image/png" sizes="64x64" href="interview-icon-64.png">
<link rel="icon" type="image/png" sizes="512x512" href="interview-icon-512.png">
<link rel="apple-touch-icon" href="interview-icon-180.png">'''


def build():
    """<base> goes first in <head> (so the page's fonts and relative links resolve from the site root even when its styles
    come before the title), the title is swapped, and the block from the description to the apple-touch-icon is replaced."""
    src = SRC.read_text(encoding="utf-8")
    head = re.compile(r"<head>", re.I)
    title = re.compile(r"<title>.*?</title>", re.S)
    meta = re.compile(r"<meta name=\"description\".*?<link rel=\"apple-touch-icon\" href=\"[^\"]*icon-180\.png\">", re.S)
    if len(head.findall(src)) != 1 or len(title.findall(src)) != 1 or len(meta.findall(src)) != 1:
        sys.exit("careers_interview: couldn't find <head>, the <title> or the head block (description … apple-touch-icon) in _careers/index.html")
    out = head.sub(lambda m: m.group(0) + '<base href="../">', src, count=1)
    out = title.sub(lambda m: "<title>" + TITLE + "</title>", out, count=1)
    return meta.sub(lambda m: HEAD, out, count=1)

if __name__ == "__main__":
    out = build()
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != out:
            sys.exit("_careers/interview/index.html is out of date: run python3 tools/careers_interview.py")
        print("careers interview page up to date")
    else:
        OUT.parent.mkdir(exist_ok=True)
        OUT.write_text(out, encoding="utf-8")
        print("wrote", OUT.relative_to(ROOT))
