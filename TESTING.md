# Testing and release checklist

Run `tests/run-all.sh` (Linux or macOS; needs node, python3, `npm i playwright`, `npx playwright install chromium`).

| Suite | What it checks |
|---|---|
| t, t2 | CSV import from sync files, report files and old files; repeat imports; no double entries |
| s1 | Plans: prompts after withdrawal, moving funds, closing plans, undo, reports, sync round trip |
| s3 | Withdrawal envelopes, receipts and fingerprints, voids, returns, log chain, backup and restore |
| s4 | Automatic backups, safety backups, restore, erase and recover |
| s5, s6 | Themes, avatars, animations |
| s7, s8 | Five people, 70% rule, absent person, single person, legacy passwords, third-person sync |
| s9 | Encrypted files, lock screen, undo, health check, privacy page, photo purge, labels |
| s10 | 10,000 entries: exact totals, speed, contrast of every color theme |
| s11 | Whole app under the strict Content-Security-Policy |
| s12 | Proportional move attribution (asymmetric example, centavo rounding, equal fallback, undo/delete), deposit locks, plan floor, blocked over-available withdrawals/outbound moves, security-log events, legacy migration, sync and backup round trips |

## Before each release
1. Update `APP_VERSION` in `index.html` and `CHANGELOG.md`.
2. Run `tests/run-all.sh`. Every suite should pass (s5 prints one known timing note only if animations are disabled).
3. Run `python3 tools/make_headers.py`.
4. Test on a real phone: deposit, withdrawal with receipt photo, backup copy, restore.
5. Zip the folder and keep the previous zip.

## Known limits
Data in the browser is not encrypted on the phone itself; only exported files can be. The lock screen is an app-level lock. Per-character withdrawal checks are weaker than whole-password checks. Not tested on iPhone.
