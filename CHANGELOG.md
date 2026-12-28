# Changelog

## 2.1.0
- Move funds now splits proportionally by contributor history using centavo-safe rounding (equal split fallback when no history), keeps each person's total unchanged, and treats "Who is moving it" as audit-only actor metadata shown as Move Out / Move In with "by <person>" in Logbook and Plan Breakdown transactions.
- Deposit locks (full or partial peso amount) and per-plan minimum withdrawal floors with `Locked` and `Available to withdraw` shown in Plan Breakdown, Logbook badges, withdrawal form and move sheet. Withdrawals and outbound moves that would dip below the locked amount are blocked with the maximum available amount; lock, unlock and floor changes are logged in the security log.
- Legacy plans/deposits default to unlocked and zero floor without changing balances. Backups, sync CSV export/import and old-format CSV imports preserve lock metadata or default it safely.
- Optional passphrase encryption (AES-256-GCM) for backup and sync files; encrypted files import with the passphrase.
- Privacy and protection card: privacy notice with data inventory, auto-lock, recent-apps cover, delete old receipt photos.
- Data health check (balances, pairing, envelopes, log chain, photo fingerprints, backups, storage, errors) and an error log.
- Undo bar after saving a deposit. Logbook shows 150 entries at a time. Security log writes no longer re-read the whole log.
- Amounts rounded to the centavo on every sum. Accessibility pass (labelled fields, dialog roles, focus, Escape, tap size, contrast fixes).
- Strict Content-Security-Policy headers (`_headers`, `tools/make_headers.py`), HOSTING.md, TESTING.md, automated tests.
- Polished Cocoa theme: warm espresso/amber surfaces, unified amber active states, upgraded goal gauge and monthly ticks, accessible contrast, and bundled Instrument Sans + Fraunces fonts.
- Redesigned Settings for phones/tablets: compact Overview, grouped menu, focused panels with back-to-menu, search sync, and contextual "Suggested next" links; desktop split sidebar preserved.

## 2.0.0
- Up to 10 people or a single saver. Withdrawals: each present person types 2 random characters of their own password; 70% rule (rounded); absent people use their cognitive password and must change it afterwards. "PIN" is now "password".

## 1.8.0
- Color themes, mascot, avatars, person colors, corners, fonts, animations.

## 1.7.0
- Automatic backups about every 10 days (latest 6 kept), safety backups before restore and erase, "save a copy" reminder.

## 1.6.0
- Withdrawal envelopes with spending lines, receipt photos with fingerprints, 3-day receipt deadline, returns to any plan, tamper-evident security log, receipts audit tab.

## 1.5.0
- After-withdrawal plan prompt, moving funds between plans, closing and reopening plans.

## 1.4.x
- Goal alerts and milestones, pace coach, at-a-glance card, icon shortcuts, pinned summary notification. Settings button toggles. Import fix for report CSVs.

## 1.3.0
- Plans replace categories with per-plan goals; report builder; CSV sync import and export.
