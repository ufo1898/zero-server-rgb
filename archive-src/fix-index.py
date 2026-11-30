import io
import os
import re

W = r"C:\Users\Administrator\WorkBuddy\2026-08-17-21-24-06\_tw\zero-server-rgb\archive-src"
SRC = os.path.join(W, "orig-index.html")
DST = os.path.join(W, "index.html")

t = io.open(SRC, encoding="utf-8").read()
orig_len = len(t.encode("utf-8"))
log = []

# ── 1. relative asset paths → absolute (/assets/ already exists at site root) ──
before_count = len(re.findall(r'["\']assets/', t))
t = re.sub(r'(["\'])assets/', r'\1/assets/', t)
after_count = len(re.findall(r'["\'](?!/|https?:|//)assets/', t))
log.append("assets/ -> /assets/ : %d rewritten, %d relative left" % (before_count, after_count))

# ── 2. self-referencing root links point at the archive, not the new homepage ──
n = t.count('href="/"')
t = t.replace('href="/"', 'href="/archive/"')
log.append('href="/" -> /archive/ : %d' % n)

# ── 3. sibling pages need the /archive/ prefix ──
sibs = ["docs.html", "founders.html", "fund.html", "gallery.html", "market.html"]
total_sib = 0
for s in sibs:
    for q in ('"', "'"):
        pad = q + s + q
        rep = q + "/archive/" + s + q
        c = t.count(pad)
        if c:
            t = t.replace(pad, rep)
            total_sib += c
log.append("sibling .html -> /archive/*.html : %d" % total_sib)

# ── 4. drop the site-wide archive banner right after <body> ──
BANNER = (
    '<div style="background:#1a1206;border-bottom:1px solid #7a5a12;padding:14px 20px;'
    'font:14px/1.6 -apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;color:#e8d9b0;text-align:center">'
    '<strong style="color:#ffd166">Archived project.</strong> '
    'Pixelox Agent Pass 666 launched in November 2026. All 200 free Founder slots were claimed; '
    'none of the 466 paid slots sold, and the contract holds 0 BNB. '
    'The domain now hosts a different project &mdash; '
    '<a href="/" style="color:#ffd166;text-decoration:underline">see the current one</a>, '
    'or <a href="/archive/docs.html" style="color:#ffd166;text-decoration:underline">read the archived rules</a>.'
    '</div>\n'
)
if "Archived project." not in t:
    m = re.search(r'<body[^>]*>', t)
    if m:
        t = t[:m.end()] + "\n" + BANNER + t[m.end():]
        log.append("archive banner injected")
    else:
        log.append("WARNING: no <body> tag found, banner NOT injected")
else:
    log.append("archive banner already present")

# ── 5. verify no stale absolute root links to the live homepage remain ──
stale = re.findall(r'href="/(?:#|)"', t)
log.append("stale href=\"/\" remaining: %d" % len(stale))

io.open(DST, "w", encoding="utf-8", newline="\n").write(t)

print("\n".join(log))
print()
print("orig %d B -> out %d B" % (orig_len, len(t.encode("utf-8"))))
print()
print("--- all internal hrefs in output ---")
for h in sorted(set(re.findall(r'href="(/[^"]*)"', t))):
    print("  " + h)
print()
print("--- title ---")
mm = re.search(r"<title>(.*?)</title>", t, re.S)
print("  " + (mm.group(1).strip() if mm else "NONE"))
