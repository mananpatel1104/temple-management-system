# Temple Management System — Phase 1: dashboard and navigation
Date: 29 December 2026

## Scope and prerequisites
This incremental update is designed for the existing `audit/baseline-hardening` branch **after** the notification privacy patch has been applied. It is not a new application. It makes no database migrations or changes to Supabase functions, data, credentials, or live hosting. Keep the earlier notification privacy changes; they are needed for this release.

## Changes
- Responsive dashboard and navigation: the five existing tabs remain, with a sticky desktop sidebar, improved mobile bottom navigation, spacing, logo, and welcome/date display.
- Daily Darshan: loads the latest stored photo in the existing Daily Darshan album, supports viewing it full-screen, and links to the album. Distinguishes empty, offline and error states. Gallery cache keys distinguish paginated results from full lists.
- Announcements: open a specific announcement, show priority and actual dates, distinguish loading, empty and error states; editor scope is preserved.
- Live Darshan: clear live, offline and error states; retains the existing live page.
- Quick actions and information cards: reorganized by usefulness. Incomplete existing modules are labeled honestly, not filled with invented data.
- Theme selector: Light, Dark, System in More settings, using existing preferences.
- New strings in Gujarati, Hindi and English.

## Validation performed
- TypeScript check: passed.
- ESLint: passed (existing TypeScript version support warning remains).
- Unit tests: 17 passed, including baseline, notification encryption/privacy, and gallery/dashboard behavior.
- Production build: passed.
- Chromium dashboard smoke test with synthetic API responses: passed across three languages and four viewport widths (320, 390, 768, 1440 pixels). Verified latest photo request, full-screen viewer, album, announcement details, theme persistence and responsive navigation.
- Chromium notification privacy regression with synthetic API responses: passed (online save, legacy purge, offline reload, wrong passphrase rejection, correct unlock, read-only mode, lock, delete and logout).

These tests do not constitute a live Supabase integration test or audit of all existing screens. The real Darshan photo depends on an album and photo being uploaded. No real temple data was accessed or inserted.

## Install on Windows
Download and extract the ZIP to Downloads. In PowerShell, run:
```powershell
cd "$HOME\temple-management-system-deploy"
git branch --show-current
git apply --check "$HOME\Downloads\Temple_UI_Phase1\Temple_UI_Phase1.patch"
git apply "$HOME\Downloads\Temple_UI_Phase1\Temple_UI_Phase1.patch"
npm.cmd run lint
npm.cmd run type-check
npm.cmd test
npm.cmd run build
npm.cmd run dev -- --host 127.0.0.1
```
Stop if git apply --check fails; send the exact output. If needed, first extract the ZIP in PowerShell:
```powershell
Expand-Archive -Path "$HOME\Downloads\Temple_UI_Phase1.zip" -DestinationPath "$HOME\Downloads\Temple_UI_Phase1" -Force
```
Review the dashboard locally using the URL printed by Vite, in the three languages and both light and dark modes. Do not commit or merge until tested alongside the existing pending privacy update.

## Next release gates
1. Verify live database permissions and complete the previously prepared notification privacy release, with safe handling of the seven existing member records. Do not run unreviewed migrations or delete data.
2. Exercise actual login, registration, activation, content CRUD, gallery permissions, role separation and live integrations against a controlled environment.
3. Modernize the remaining existing screens one at a time, then complete pending temple information, schedules and other approved features using real content.
4. Define the intended scope of donation/expense/reporting features with the temple; do not introduce payments or financial data assumptions.
5. Verify cross-device privacy, responsiveness, accessibility, performance and deployment on GitHub Pages before declaring production readiness.

Docker or a database backup is not required for this UI-only update. A safe database backup/recovery decision is still needed before applying pending database migrations to real records.
