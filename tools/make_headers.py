#!/usr/bin/env python3
"""Regenerates _headers (Netlify / Cloudflare Pages) and prints an nginx snippet.
Run after every change to index.html:  python3 tools/make_headers.py
The Content-Security-Policy allows only this app's own inline script, identified by its hash."""
import re, hashlib, base64, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
html = open(os.path.join(root, "index.html"), encoding="utf-8").read()
js = re.search(r"<script>(.*?)</script>", html, re.S).group(1)
h = "sha256-" + base64.b64encode(hashlib.sha256(js.encode("utf-8")).digest()).decode()
csp = ("default-src 'self'; script-src 'self' '%s'; script-src-attr 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; media-src 'none'; object-src 'none'; "
       "base-uri 'none'; form-action 'none'; frame-ancestors 'none'" % h)
hdr = {"Content-Security-Policy": csp, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
       "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=()", "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
       "X-Frame-Options": "DENY", "Cross-Origin-Opener-Policy": "same-origin"}
open(os.path.join(root, "_headers"), "w").write("/*\n" + "".join("  %s: %s\n" % kv for kv in hdr.items()) + "\n/sw.js\n  Cache-Control: no-cache\n\n/index.html\n  Cache-Control: no-cache\n")
print("Wrote _headers. nginx:\n" + "".join("add_header %s \"%s\" always;\n" % kv for kv in hdr.items()))
