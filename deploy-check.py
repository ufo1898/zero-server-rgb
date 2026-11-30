#!/usr/bin/env python3
"""Deploy gate for pixelox.top static files.

Refuses to let a file through if it is not strict UTF-8, if it contains
replacement characters, or if its HTML tag nesting is visibly broken.

The failure this exists to prevent actually happened: PowerShell 5.1 decoded a
UTF-8 file as GBK, re-encoded it as UTF-8, and the resulting file had mojibake
in the text *and* lost '<' characters off closing tags. The page still returned
HTTP 200 and still parsed as HTML, so nothing caught it. Only comparing `<div`
count against `</div>` count does.

Usage:
    python deploy-check.py FILE [FILE ...]
Exit code 0 = all clear, 1 = at least one file rejected.
"""
import re
import sys

PAIRS = [(r"<div[\s>]", "</div>"), (r"<section[\s>]", "</section>"),
         (r"<a[\s>]", "</a>"), (r"<p[\s>]", "</p>"), (r"<span[\s>]", "</span>"),
         (r"<table[\s>]", "</table>"), (r"<tr[\s>]", "</tr>"), (r"<td[\s>]", "</td>"),
         (r"<h1[\s>]", "</h1>"), (r"<h2[\s>]", "</h2>"), (r"<pre[\s>]", "</pre>")]


def check(path):
    problems = []

    raw = open(path, "rb").read()

    # 1. Strict UTF-8. A GBK-mangled file usually still decodes as UTF-8,
    #    but the double-encode produces U+FFFD, so both checks matter.
    try:
        text = raw.decode("utf-8", errors="strict")
    except UnicodeDecodeError as e:
        return ["not valid UTF-8: %s" % e]

    # 2. Replacement characters.
    n_fffd = text.count("\ufffd")
    if n_fffd:
        bad = [i for i, l in enumerate(text.split("\n"), 1) if "\ufffd" in l][:5]
        problems.append("%d replacement char(s) on line(s) %s" % (n_fffd, bad))

    # 3. BOM. Harmless but usually a sign of a Windows tool having touched it.
    if raw.startswith(b"\xef\xbb\xbf"):
        problems.append("starts with a UTF-8 BOM")

    # 4. Tag balance. Only meaningful for HTML.
    if path.endswith((".html", ".htm")):
        for open_re, close_tag in PAIRS:
            o = len(re.findall(open_re, text))
            c = text.count(close_tag)
            if o != c:
                label = open_re.replace("[\\s>]", "…>")
                problems.append("tag imbalance: %s=%d vs %s=%d" % (label, o, close_tag, c))
        if "</body>" not in text or "</html>" not in text:
            problems.append("missing </body> or </html>")
        # A closing tag with its '<' eaten is the exact corruption signature.
        orphan = len(re.findall(r"(?<![<\w])/[a-z]+>", text))
        if orphan > 3:
            problems.append("%d orphan closing tags (missing '<')" % orphan)

    return problems


def main(paths):
    failed = 0
    for p in paths:
        try:
            problems = check(p)
        except OSError as e:
            print("REJECT  %s — %s" % (p, e))
            failed += 1
            continue

        if problems:
            failed += 1
            print("REJECT  %s" % p)
            for prob in problems:
                print("          - %s" % prob)
        else:
            size = len(open(p, "rb").read())
            print("ok      %-52s %7d B" % (p, size))

    print()
    if failed:
        print("%d file(s) rejected — deploy aborted." % failed)
        return 1
    print("all %d file(s) passed — safe to deploy." % len(paths))
    return 0


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("usage: python deploy-check.py FILE [FILE ...]")
        sys.exit(2)
    sys.exit(main(sys.argv[1:]))
