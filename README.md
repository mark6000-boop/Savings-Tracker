Savings Tracker v2.0.0
A secure, multi-person, plan-based financial tracking web application built for households, groups, and collaborative savings goals. Designed locally-first for absolute data privacy and robust shared accountability.

🎯 Purpose of the App
Savings Tracker v2.0.0 is built to solve a specific challenge: how multiple people can save together and share funds securely without relying on a centralized cloud bank or complex commercial software.

It bridges the gap between casual piggy-bank apps and heavy financial tooling, giving groups precise control over shared financial plans, transparent logs, and strict multi-person withdrawal safety.

👥 Who Can Use It?
Families & Households: Manage shared household savings, utility funds, or long-term family goals (e.g., vacations, home repairs, education funds) with transparent individual contributions.

Roommates & Flatmates: Keep track of shared living expenses, rent reserves, or grocery kitty funds securely.

Savings Circles & Clubs (Paluwagan / Informal Groups): Manage group micro-savings where group consensus, quotas, and accountability are required.

Solo Savers: Easily scale down to a single-person tracker where your own password provides fast, friction-free tracking.

✨ Key Features & Technical Details
1. Multi-Person Group Management (1 to 10 Users)
Flexible Roster: Manage up to 10 distinct profiles under one app.

Quorum-Based Approvals: For groups of 3 or more, a dynamic quorum rule (at least 70% of active members rounded) must be present for any withdrawal.

Absent Member Handling: If a member is away, they can verify remotely via their cognitive password. The system flags the absence, alerts the group, and blocks the next transaction until their recovery credentials are confirmed.

2. Randomized Multi-Factor Withdrawal Security
Individual Passwords: Each participant sets a secure password (minimum 4 characters).

Dynamic Character Challenges: Instead of a single static group code, each withdrawal prompts present members to type specific random indices of their password (e.g., "Lola: type the 4th and 9th characters"). This ensures high security without confusion over who enters what.

Tamper-Evident Security Log: Tracks all sensitive actions with built-in protection against tampering. Failed attempts trigger temporary lockouts.

3. Plan-Based Categories & Financial Health
Custom Savings Goals: Allocate funds into specific plans and envelopes.

Exact Decimal/Centavo Math: Built with precise arithmetic handling to prevent floating-point drift over thousands of entries.

Data Health Check Screen: Built-in diagnostics to confirm that plan balances add up correctly to totals, envelopes balance, and sync logs remain intact.

4. Customization & Personalization
Visual Themes: Choose from multiple themes (Teal, Rose, Lavender, Sunset, Ocean, Cocoa) with automatic light and dark mode switching.

Avatars & Mascots: Assign custom emojis and colors to each person, paired with a gentle bobby mascot on the dashboard.

Adaptive Animations: Configurable motion settings (Full, Calm, or Off) that respect system-level reduce-motion preferences.

5. Privacy & Offline-First Design
Zero-Server Architecture: All data stays locally on your device inside your browser. No third-party servers see your financial history.

Encrypted Backups: Optional passphrase-protected backups and sync exports secure your sensitive data and receipts.

Built-In Privacy Page: Clear overview of stored data, retention rules, and easy export/wipe capabilities.

🗺️ Roadmap: Incoming Updates & Patches
Following our software quality standards (aligned with ISO/IEC 25010 & 27001 principles), the upcoming development phases include:

Split-Deposit Support: The ability to distribute a single deposit contribution across multiple savings goals simultaneously.

Instant Undo Bar: A temporary action banner right after saving or logging to instantly reverse accidental input mistakes.

Streaks & Achievement Badges: Gamification elements to encourage consistent saving habits for individuals and groups.

Target Management: Monthly savings targets assigned per person with visual pacing progress bars.

Enhanced Sync & Export: Live spreadsheet integration options (CSV/Excel sync workflows) for advanced offline reporting.