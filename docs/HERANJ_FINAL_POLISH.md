# Heranj Satsang — consolidated UI and accessibility polish
Apply this increment only to the version that already passed 72 tests after both the usability refinement and the reviewed calendar UI patch. The original external ZIP is **not** a replacement for the project.

## Improvements
- Four locally persisted text sizes (More → Appearance), accessible selected-state buttons, all three languages, responsive calendar labels and usable touch targets. Browser default zoom is retained. Storage failure does not prevent changing the font size.
- Shared cards, buttons, input fields, visible keyboard focus, reduced-motion loading placeholders, stronger saffron and success/danger foreground contrast.
- Compact Darshan/Home remains intact, with an actual-photo loading placeholder and localized date labels. No duplicate services reintroduced. All authorized links still come from the server-derived grants.
- Money Manager direct switching among Transactions, Reports and History, with existing URL and private-record rules preserved; localized display dates never change stored dates, integer paise or exported values.
- Public content and festival lists display localized dates; festival search ignores letter case. Calendar phone-cell names are still visible.
- Choghadiya countdown renders independently, with the main schedule waking at exact period boundaries, IST midnight and periodic resync/focus. The previous-night and next-day range handling remains intact.
- Shared vendor bundles separate React and Supabase from the main application chunk, without changing PWA identity, service worker cache rules or public calendar data.
- Original full-quality temple artwork, brand, intro voice and duration, authorization refresh interval, date-prefilled draft remount keys, and all Thal familiar-name/archive/audit functionality retained. The external smaller logo and hidden mobile calendar labels were intentionally not adopted.
- No database migrations, Edge functions, credentials, roles, private data, or production settings are changed by this incremental patch. Migration 0020 and the planned Edge deployments are still pending from the earlier refinement.

## Local application (PowerShell)
Stop Vite with Ctrl+C. From the working directory that already has the 72-test version:
```powershell
cd "$HOME\temple-management-system-deploy"
git status --short
Test-Path supabase/migrations/0020_usability_and_audit_names.sql
git apply --check "$HOME\Downloads\Heranj_Final_Polish.patch"
```
Test-Path must be True. If the patch check raises any error, do NOT force or reverse the patch, reset the repository, or replace files with the external ZIP. Send the output for assistance.

If the check succeeds:
```powershell
git apply "$HOME\Downloads\Heranj_Final_Polish.patch"
npm.cmd run lint
npm.cmd run type-check
npm.cmd test
npm.cmd run build
npm.cmd run dev -- --port 5174 --strictPort
```
Expected: 77 unit tests passed, zero failed; no large-chunk warning from the split main bundle.

## Manual acceptance before deployment
Open http://127.0.0.1:5174/ on your Windows PC. The local .env still points to the existing Supabase project: **only browse/read at this stage; do not issue live mutations before the backup/migration plan**. Some refinement-specific fields and RPCs need the pending backend migration to work fully.

- More → Appearance: test all text sizes, switch light/dark/system and reload. Test Gujarati, Hindi and English; use phone viewport and desktop; check for clipped labels/overflow.
- Home: compact Thal shortcut for authorized users, genuine Darshan only, no duplicated manager/public shortcuts, accessible gallery and Sabha.
- Nirnay: seven columns, festival/event words inside cells, tap date, Back to correct parent, localized dates. Confirm Coghadiya live timing updates and night/date boundaries.
- Money Manager: view balance and navigate between its tabs (do not change transactions on production).
- Gallery/Thal/audit read screens: after backend upgrade, test preview/archive/restore using approved test records only, recognizable/full names and authorized actor history, and devotee denial of private actions.
- Sign in/out and refresh; verify ordinary devotees cannot see or access restricted services.
- Backup live app database before applying migration 0020; then follow the earlier release instructions for Supabase functions, acceptance test, commit/review, deployment.

## Verification
Source comparison against 72-test baseline, full lint, type-check, 77 unit tests and production build plus service-worker generation. Headless browser executable is not installed in this build environment; the updated browser test and actual mobile/desktop layout still need execution. Do not treat these local checks as proof of a successful Supabase deployment or a full backup.
