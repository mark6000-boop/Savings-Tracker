#!/usr/bin/env bash
# Runs every check against the app in the parent folder. Needs: node, python3, `npm i playwright`, and `npx playwright install chromium`.
# Linux or macOS. Optional: CHROME_PATH=/path/to/chrome
cd "$(dirname "$0")/.." || exit 1
mkdir -p /tmp/e2e && cp tests/r.png /tmp/e2e/r.png
python3 tests/srv.py "$PWD" & SRV=$!; sleep 1
fail=0
for f in t t2 s1 s3 s4 s5 s6 s7 s8 s9 s10 s12; do
  out=$(node tests/$f.js 2>&1); echo "== $f: $(echo "$out" | grep -c PASS) passed, $(echo "$out" | grep -c 'FAIL\|PAGEERR') failed"
  echo "$out" | grep 'FAIL\|PAGEERR'; [ -n "$(echo "$out" | grep 'FAIL\|PAGEERR')" ] && fail=1
done
kill $SRV; sleep 1
python3 tools/make_headers.py >/dev/null
python3 tests/csp_srv.py "$PWD" & SRV=$!; sleep 1
out=$(node tests/s11.js 2>&1); echo "== s11 (strict security headers): $(echo "$out" | grep -c PASS) passed"; echo "$out" | grep 'FAIL\|PAGEERR' && fail=1
kill $SRV
exit $fail
