# 💰 Savings Tracker v2.0.0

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

The application supports automatic light and dark mode switching.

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

Optional passphrase-protected backups and synchronization exports help protect sensitive financial records and receipts.

**Built-In Privacy Controls**

The privacy page provides information about:

- Data storage and retention
- Backup and export options
- Privacy practices
- Data deletion and wipe capabilities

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

### Instant Undo
Display a temporary action banner after saving or logging a transaction, allowing users to quickly reverse accidental entries.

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

## 📌 Version

**Current Version:** 2.0.0

## ❤️ Built for Saving Together

Savings Tracker makes collaborative saving more organized, transparent, and accountable.

Whether you're saving with family, friends, roommates, or on your own, the goal is simple:

**Save together. Stay accountable. Reach your goals.**
