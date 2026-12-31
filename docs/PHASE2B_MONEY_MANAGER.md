# Phase 2B — Private Money Manager

## Agreed scope
- Cash only, INR: enter the actual existing cash amount and its opening date once, then record income, expense, and Daanpeti collections directly. No approval queue, online payments, or bank accounts. Opening cash is not counted as donation income. Start with synthetic amounts in staging, never the temple's actual money or donor details.
- Daanpeti requires the date, amount and people present; notes are optional. Donations may have an optional donor name. Expenses require a description and category. Entries accept rupees with at most two decimal places.
- Corrections and voids require a reason, keep the original and revised entries in an audit history, record actor/date and increment the revision. No hard deletion in the app. Opening entries cannot be voided; correct them instead. A stale version cannot overwrite a more recent entry.
- Every active dated transaction must be on or after the opening date and not in the future. The server serializes writes and rejects changes that would cause a negative total or a negative historic day-end balance. With date-only entries, intraday order is not tracked.
- Only the designated Supreme Administrator with a verified Google + authenticator session, or an active verified member with the individual finance.manage grant, can read/write or export. No finance data for ordinary devotees. Every request goes through the verified Edge boundary, active session and database permission checks. The owner is denied without MFA even if a finance grant exists.
- Two private tables with RLS, no client/service-role direct table access, a service-role-only RPC and a private receipt bucket. Receipts are optional JPEG/PNG, compressed if necessary, maximum 3 MiB after compression (12 MiB input cap); one current receipt per transaction, previous receipt versions remain accessible through history. Receipt data is returned by the authorized server; no public URLs or persistent browser storage. An indeterminate upload/attach failure may leave an unreferenced private object, which must be reconciled before deleting. No automated cleanup job yet.
- Monthly, yearly and all-time reports, including genuine .xlsx and printable .pdf. Reports exclude voided transactions and include the period's opening/starting cash, income, Daanpeti, expenses and closing cash. PDFs use rendered text images (for Indic scripts; text is not selectable). Maximum 500 entries per PDF and 5,000 per Excel export; select a shorter period for larger ledgers. Reports do not embed receipt photos. Downloaded reports are local files; keep private and do not share without authorization.
- English, Gujarati and Hindi UI; finance is online-only, not cached for offline use. The UI removes private data when offline or the session changes and rechecks permissions periodically (within one minute while the page is active); the backend checks every request regardless.
- Existing Thal, dashboard and owner/permission controls are preserved. No new paid service or npm dependency; ordinary Supabase storage/compute limits still apply.

## Local application (PowerShell)
Use the existing clean development/heranj-ecosystem branch after Phase 2A. Stop the local Vite server before applying. Extract the delivered ZIP into Downloads/Temple_Phase2B.
```powershell
cd "$HOME\temple-management-system-deploy"
git branch --show-current
git status --short
git apply --check "$HOME\Downloads\Temple_Phase2B\Temple_Phase2B_Money_Manager.patch"
git apply "$HOME\Downloads\Temple_Phase2B\Temple_Phase2B_Money_Manager.patch"
npm.cmd run lint
npm.cmd run type-check
npm.cmd test
npm.cmd run build
```
Expect 34 unit tests. If patch validation or any check fails, stop and share the error.

## Staging setup only, after local checks
1. Confirm the dashboard is **heranj-temple-testing** (rpscdcxrlamhnnxeqpds). Do not select the old project dcndehagtzznkfgoutur. Previous migrations through 0016 must already be installed.
2. Open the extracted 01_MONEY_MANAGER_MIGRATION.sql in Notepad and copy only the SQL into a fresh SQL Editor query. Run once. This migration is transactional and additive. Then run 02_VERIFY_MONEY_MANAGER.sql in a separate SQL Editor query; share the result before proceeding. Expected initially: 0 cash entries/history/receipt objects; 2 private RLS tables; 0 directly accessible tables and client-callable RPCs; 1 backend-callable RPC; private bucket true; 3145728 bytes max; 1 restrictive policy.
3. Set the new feature flag and deploy only the finance function from the existing project folder:
```powershell
npx.cmd supabase@latest secrets set FINANCE_PREVIEW=enabled --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest functions deploy finance --use-api --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest functions list --remote=rpscdcxrlamhnnxeqpds
```
If the CLI asks you to choose a project, confirm the testing project. Preserve the previously enabled VERIFIED_ACCOUNT_PREVIEW, OWNER_ACCESS_PREVIEW and ADMIN_PERMISSIONS_PREVIEW flags. Never print or share any secret.
4. Start the same localhost staging app on port 5174 with the same VITE_AUTH_PREVIEW, VITE_APP_ENV, VITE_SUPABASE_URL and VITE_BASE_PATH configuration and the testing project's anon public key. Sign in with designated Google account, complete authenticator verification, open Money Manager in the Administrator dashboard or home shortcut.
5. On an empty test ledger, enter dated opening cash of 1000, then income 500, expense 100 and Daanpeti 200; expected cash 1600. Attempt expense 9999; expect rejection and unchanged balance. Correct the 100 expense to 120 with reason; balance 1580; attach a synthetic receipt and inspect it; void that expense with reason; balance 1700. Check both history snapshots and receipts. Try editing from two tabs to ensure stale changes fail. Test earlier-day expenses that cause historic day-end negative cash even when today's balance is positive; expect rejection. Do not enter actual cash from the diary yet.
6. Generate monthly, yearly and all-time reports, verifying totals and dates, then open the downloaded Excel/PDF. Test a verified devotee without finance grants, even directly navigating to /money. Grant finance.manage to a test user and verify access, then revoke permission and verify fresh requests are denied. The Supreme account without MFA must be denied. Confirm offline hides finance records. Check mobile and each language.
7. Commit only after actual staging checks are successful. Do not merge or publish production yet.

## Validation
Local lint, type-check, production build and 34 unit tests passed, including mocked real Edge handler, SQL structural checks, money calculations, and report file structures. Edge TypeScript compatibility check passed. Actual PostgreSQL application and real Supabase authorization and storage tests still need to be performed in staging; no production migration or deployment has been performed.

Browser workflows passed against synthetic API data (ledger, corrections, receipts, negative-balance rejection, mobile access and offline clearing) plus the existing verified-account, owner-MFA, permissions and Thal browser regressions. The browser's generated report bytes were captured at the download anchor because sandbox Chromium canceled writing files using its download manager. The Excel workbook was opened with openpyxl and verified to have numeric amounts and a ₹1,700 closing balance; the A4 PDF opened and rendered correctly. Confirm actual downloads in your own browser during staging.
