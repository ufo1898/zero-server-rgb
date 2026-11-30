import io
import os
import re

W = r"C:\Users\Administrator\WorkBuddy\2026-08-17-21-24-06\_tw\zero-server-rgb\archive-src"
SIBLINGS = ["index", "docs", "founders", "fund", "gallery", "market"]
FILES = ["docs.html", "founders.html", "fund.html", "gallery.html", "market.html"]

report = []

for fn in FILES:
    p = os.path.join(W, fn)
    t = io.open(p, encoding="utf-8").read()
    before = t

    # 1. Absolute self-references to sibling pages -> archive-relative.
    #    These 301 today; following them is a wasted round trip and hides
    #    the fact that the page moved.
    abs_fixed = 0
    for s in SIBLINGS:
        for pat in ("https://pixelox.top/%s.html" % s,
                    "http://pixelox.top/%s.html" % s):
            if pat in t:
                abs_fixed += t.count(pat)
                t = t.replace(pat, "/archive/%s.html" % s)

    # 2. Bare relative links -> explicit /archive/ prefix.
    #    They resolve correctly under /archive/ today, but only because the
    #    directory layout happens to match. Explicit is better.
    bare_fixed = 0
    for s in SIBLINGS:
        for q in ('"', "'"):
            bare = q + s + ".html" + q
            good = q + "/archive/" + s + ".html" + q
            c = t.count(bare)
            if c:
                t = t.replace(bare, good)
                bare_fixed += c

    io.open(p, "w", encoding="utf-8", newline="\n").write(t)
    changed = t != before
    report.append((fn, abs_fixed, bare_fixed, changed, len(t.encode("utf-8"))))

print("%-16s %8s %8s %8s %10s" % ("file", "abs", "bare", "changed", "bytes"))
for fn, a, b, ch, sz in report:
    print("%-16s %8d %8d %8s %10d" % (fn, a, b, "yes" if ch else "no", sz))

# ── verify nothing bare or absolute-rooted remains ──
print("\nremaining problems:")
bad = 0
for fn in FILES + ["index.html"]:
    t = io.open(os.path.join(W, fn), encoding="utf-8").read()
    abs_self = re.findall(r'(?:href|src)="https?://pixelox\.top/([^"]*\.html)"', t)
    bare = re.findall(r'(?:href|src)="((?:index|docs|founders|fund|gallery|market)\.html)"', t)
    if abs_self or bare:
        bad += 1
        print("  %s: abs=%s bare=%s" % (fn, abs_self, bare))
if bad == 0:
    print("  none — every sibling link is /archive/*.html and absolute self-refs are gone")

# ── tag balance gate ──
print("\ntag balance:")
PAIRS = [(r"<div[\s>]", "</div>"), (r"<section[\s>]", "</section>"), (r"<a[\s>]", "</a>"),
         (r"<p[\s>]", "</p>"), (r"<span[\s>]", "</span>"), (r"<header[\s>]", "</header>"),
         (r"<nav[\s>]", "</nav>"), (r"<footer[\s>]", "</footer>")]
for fn in FILES + ["index.html"]:
    t = io.open(os.path.join(W, fn), encoding="utf-8").read()
    parts = []
    ok = True
    for o, c in PAIRS:
        no = len(re.findall(o, t))
        nc = t.count(c)
        if no != nc:
            ok = False
            parts.append("%s %d/%d" % (c.strip("</>"), no, nc))
    print("  %-16s %s" % (fn, "ok" if ok else "MISMATCH: " + ", ".join(parts)))
