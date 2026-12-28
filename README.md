# 💰 Savings Tracker v2.1.0

**A secure, multi-person, plan-based savings tracker built for households, groups, and collaborative financial goals.**

Savings Tracker is a privacy-focused, locally stored financial tracking application designed to help people save together with transparency, accountability, and shared control.

Built with a local-first approach, it provides the structure of a collaborative savings system without relying on a centralized cloud bank or complicated commercial financial software.

## 🎯 Purpose

Saving money together requires trust, transparency, and accountability.

Savings Tracker bridges the gap between simple piggy-bank applications and complex financial management tools by providing:

- Shared savings plans and financial goals
- Transparent contribution and transaction records
- Individual accountability for every participant
- Multi-person withdrawal approval
- Privacy-focused, offline-first data storage

Whether you're managing household expenses, organizing a savings circle, or working toward a personal financial goal, Savings Tracker helps keep everyone informed and accountable.

## 👥 Who Is It For?

### Families & Households
Manage shared household savings, emergency funds, utility reserves, or long-term goals such as vacations, home repairs, and education.

### Roommates & Flatmates
Track shared expenses, rent reserves, grocery funds, and other common financial responsibilities.

### Savings Circles & Clubs
Organize group savings, informal lending circles, or *paluwagan* arrangements with clear contribution records, savings quotas, and shared accountability.

### Solo Savers
Use the application as a personal savings tracker with simplified, password-protected access.

## ✨ Features

### 1. Multi-Person Group Management

- Support for 1–10 individual profiles
- Personalized member profiles with avatars and colors
- Individual contribution tracking
- Shared savings plans and group accountability

**Quorum-Based Withdrawal Approval**

For groups with three or more active members, withdrawals require approval from a dynamic quorum of at least 70% of active members, rounded up.

**Absent Member Handling**

Members who are temporarily unavailable can verify their identity remotely using their cognitive password.

The system records their absence, notifies the group, and blocks the next transaction until the required recovery credentials have been confirmed.

### 2. Multi-Person Withdrawal Security

**Individual Passwords**

Each participant establishes their own password, with a minimum length of four characters.

**Randomized Character Challenges**

Instead of relying on a single shared group code, the application requests randomly selected character positions from each participant's password during withdrawal approval.

For example:

> Lola: Enter the 4th and 9th characters of your password.

This approach adds an additional verification step while keeping the approval process straightforward for each participant.

**Tamper-Evident Security Log**

Sensitive actions are recorded in a security log designed to detect unauthorized modifications.

Failed authentication attempts trigger temporary lockouts to help prevent repeated guessing.

### 3. Savings Plans & Financial Tracking

**Custom Savings Goals**

Create dedicated savings plans for different financial objectives, such as:

- Emergency funds
- Household expenses
- Travel and vacations
- Education
- Home improvements
- Personal savings

**Plan-Based Envelopes**

Organize funds into individual plans and envelopes to maintain clear allocation and spending records.

**Precise Decimal Arithmetic**

Financial calculations use exact decimal or centavo-based arithmetic to avoid floating-point inaccuracies and preserve accurate balances over time.

**Proportional Move Attribution**

Moving funds between plans splits the moved amount by each person's net contribution to the source plan (deposits minus withdrawals). Shares are rounded to the centavo so outbound and inbound shares match exactly, the moved total sums to the amount entered, and each person's overall savings stay unchanged. When a source has no contributor history, the amount splits equally across people instead of defaulting to the mover. "Who is moving it" is audit metadata only: entries show **Move Out** / **Move In** with **by \<person\>** in the Logbook and Plan Breakdown → Transactions.

**Deposit Locks & Withdrawal Floor**

Protect a deposit in full or for a chosen peso amount when adding it, or lock/unlock it later from its entry. A plan can also set a minimum withdrawal floor in Edit Plan. Each plan computes `Locked` and `Available to withdraw` from the larger of its active locked deposits or plan floor, shown on Plan Breakdown, the withdrawal form, and the Logbook. Withdrawals and outbound moves that would take a plan below its locked amount are blocked with the maximum amount available; locked money must be unlocked or the plan floor lowered first. Lock, unlock, and floor changes are written to the security log. Legacy plans and deposits open unlocked with a zero floor and keep their balances, and lock metadata travels through backups and sync files.

**Financial Health Check**

Built-in diagnostics help verify:

- Plan balances against overall totals
- Envelope allocation consistency
- Transaction record integrity
- Synchronization log consistency

### 4. Personalization & User Experience

**Visual Themes**

Choose from six customizable visual themes:

- Teal
- Rose
- Lavender
- Sunset
- Ocean
- Cocoa

The application uses a dark-only interface, so it stays dark even when the phone or browser is set to light mode. The Cocoa theme pairs warm espresso and amber tones across cards, navigation, badges, the goal gauge, and monthly savings ticks, with accessible contrast. Instrument Sans and Fraunces are bundled for crisp, offline typography.

**Settings for Every Screen**

On phones and tablets, Settings opens with a compact overview, profile shortcuts, and a grouped menu for Security & Privacy, Preferences, and Data & Backups. Each section opens as a focused panel with a back-to-menu control and a contextual "Suggested next" strip. Desktop keeps the split-sidebar layout, and search stays in sync across views.

**Avatars & Mascots**

Personalize member profiles with custom emojis and colors, accompanied by a friendly mascot on the dashboard.

**Adaptive Animations**

Choose from three motion settings:

- Full — Full animation experience
- Calm — Reduced animation
- Off — Minimal motion

The application also respects the operating system's `prefers-reduced-motion` accessibility setting.

### 5. Privacy & Offline-First Architecture

**Local-First Data Storage**

Financial data is stored locally in the user's browser. The application is designed to operate without a centralized backend server.

**Encrypted Backups**

Optional passphrase-protected backups and synchronization exports (AES-256-GCM) help protect sensitive financial records and receipts. Encrypted files prompt for the passphrase when imported.

**Automatic Backups & Safety Copies**

The app keeps periodic on-device snapshots (the latest six) and saves a safety copy before every restore or erase. A gentle reminder helps you save a copy outside the app.

**App Lock & Privacy Cover**

Lock the app after a set time away, hide it in the recent-apps switcher, and review a privacy notice with a data inventory.

**Data Health Check & Error Log**

Run diagnostics for plan balances, pairing, envelopes, the security log chain, receipt fingerprints, backups, storage, and errors.

**Built-In Privacy Controls**

The privacy page provides information about:

- Data storage and retention
- Backup and export options
- Privacy practices
- Data deletion and wipe capabilities
- Deleting old receipt photos

Your financial history remains under your control.

## 🛡️ Security & Privacy

Savings Tracker is designed around privacy, transparency, and shared financial accountability.

Key principles include:

- Local-first data storage
- Individual participant authentication
- Multi-person withdrawal approval
- Transaction and security logging
- Encrypted backup options
- No centralized financial data collection

**Important:** Local-first storage does not automatically guarantee complete security. Device access, browser storage protection, password handling, backup encryption, and the integrity of the application's code are all important parts of the overall security model.

For sensitive financial use, always maintain secure backups and use strong, unique passwords.

## 🗺️ Roadmap

The following features are planned for upcoming releases.

### Split-Deposit Support
Distribute a single deposit across multiple savings plans or envelopes in one transaction.

### Streaks & Achievement Badges
Encourage consistent saving habits through individual and group milestones.

### Personal Savings Targets
Assign monthly savings targets to each participant and display visual progress indicators.

### Enhanced Sync & Export
Introduce improved spreadsheet integration and offline reporting workflows, including CSV and Excel-compatible exports.

## 🧰 Project Quality Standards

Savings Tracker aims to follow established software quality and information security principles inspired by:

- ISO/IEC 25010 — Software product quality
- ISO/IEC 27001 — Information security management

These principles guide the project's focus on reliability, usability, privacy, maintainability, and security.

## 📝 Changelog

### 2.1.0
- Move funds splits proportionally by contributor history with centavo-exact shares (equal split fallback when no history); "Who is moving it" is audit-only actor metadata shown as Move Out / Move In with "by <person>" in Logbook and Plan Breakdown transactions.
- Deposit locks (full or partial peso amount) and per-plan minimum withdrawal floors with Locked / Available to withdraw shown on Plan Breakdown, Logbook badges, withdrawal form and move sheet. Withdrawals and outbound moves that would dip below the locked amount are blocked with the maximum available amount; lock, unlock and floor changes are logged in the security log.
- Legacy plans and deposits default to unlocked / zero floor without changing balances; backups, sync CSV export/import and old-format CSV imports preserve lock metadata or apply safe defaults.
- Optional passphrase encryption (AES-256-GCM) for backup and sync files; encrypted files import with the passphrase.
- Privacy and protection: privacy notice with data inventory, auto-lock, recent-apps cover, and deleting old receipt photos.
- Data health check (balances, pairing, envelopes, log chain, photo fingerprints, backups, storage, errors) and an error log.
- Undo bar after saving a deposit; logbook shows 150 entries at a time; centavo-exact totals and sums.
- Accessibility pass (labelled fields, dialog roles, focus, Escape, tap size, contrast fixes) and strict Content-Security-Policy headers.
- Polished Cocoa theme with warm espresso/amber surfaces, unified amber active states, an upgraded goal gauge and monthly ticks, and bundled Instrument Sans + Fraunces fonts.
- Redesigned Settings for phones and tablets: compact overview, grouped menu, focused panels with back-to-menu, search sync, and contextual "Suggested next" links; desktop split sidebar preserved.
- Added HOSTING.md, TESTING.md, automated tests, and `tools/make_headers.py` for CSP hashes.

### 2.0.0
- Up to 10 people or a single saver. Withdrawals: each present person types 2 random characters of their own password; 70% rule (rounded); absent people use their cognitive password and must change it afterwards. "PIN" is now "password".

### 1.8.0
- Color themes, mascot, avatars, person colors, corners, fonts, animations.

### 1.7.0
- Automatic backups about every 10 days (latest 6 kept), safety backups before restore and erase, "save a copy" reminder.

### 1.6.0
- Withdrawal envelopes with spending lines, receipt photos with fingerprints, 3-day receipt deadline, returns to any plan, tamper-evident security log, receipts audit tab.

### 1.5.0
- After-withdrawal plan prompt, moving funds between plans, closing and reopening plans.

### 1.4.x
- Goal alerts and milestones, pace coach, at-a-glance card, icon shortcuts, pinned summary notification. Settings button toggles. Import fix for report CSVs.

### 1.3.0
- Plans replace categories with per-plan goals; report builder; CSV sync import and export.

## 📌 Version

**Current Version:** 2.1.0

## ❤️ Built for Saving Together

Savings Tracker makes collaborative saving more organized, transparent, and accountable.

Whether you're saving with family, friends, roommates, or on your own, the goal is simple:

**Save together. Stay accountable. Reach your goals.**
