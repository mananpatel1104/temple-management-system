# Heranj Satsang – compact seva and content management
This incremental release starts from the deployed Nirnay/calendar-grid and personalized-services release (release/heranj-nirnay-final, f6feaaf). It does not replace the live Supabase project or alter user accounts, assignments, cash records, permissions or existing devotional files.

## Changes
- Family directory and replacement forms retain the full name and accept an optional familiar name (80 characters). The compact schedule and two tiffin handoffs use the familiar name; expand a date/handoff for the formal name and phone number. Older records without a familiar name show the full name. Historical family versions are retained and a familiar-name edit takes effect today in India. Existing offering and day-of-month rules are unchanged.
- Schedule shows yesterday/today/tomorrow in compact rows and the monthly schedule as a compact list with two meal columns. Open a date for contact details and authorized replacement actions. The Home handoff displays the actual recorded families only, never an unconfirmed plan.
- Content management uses a visible Delete button for published items. It archives rather than hard-deleting: the record disappears from public lists; album removal also hides its children. Switch to Deleted items to preview, inspect history or restore. Select the image in the form to preview it, or remove a wrong selected file before saving. A failed/pending upload still uses the existing finalize/retry behavior; it cannot be restored into a published record without validating the upload. Archive does not reclaim storage; already-issued signed download links can remain valid up to five minutes. It is not a permanent data-erasure feature. Financial entries still require audited corrections/voiding; family deactivation remains subject to roster checks.
- Content manager shows creator/uploader and last updater, with paginated change history; archived gallery records/asset history remain scoped to their original uploader or gallery manager/owner. The Thal, finance and individual permission histories display actor names instead of bare member IDs. Names are looked up on the server; new changes snapshot the name at the time, older ones resolve from the current member record where possible and fall back to the ID. Attendance shows the most recent recorder. These are management-only attributes, not exposed through public lists or public asset requests. Ordinary authorized Thal viewers do not receive history.
- Home: compact Thal handoff (authorized accounts only), smaller real Darshan preview, Nirnay summary, personalized authorized shortcuts, Gallery, Sabha and announcements. Library and Nirnay remain in the bottom navigation; More carries the full service catalogue, including a direct Aarti link. No repeated Thal shortcut in the Home service grid. The owner uses the existing administrator hub rather than duplicate content-management shortcuts.
- All 3 language dictionaries include the new labels.

## Step 1 – apply locally in PowerShell
Close Vite if it is running. Start from a clean, up-to-date main branch. If git status shows unexpected files, stop and preserve them; do not force-reset or reapply a patch that already exists.

```powershell
cd "$HOME\temple-management-system-deploy"
git status --short
git switch main
git pull --ff-only origin main
git switch -c release/heranj-usability
Expand-Archive "$HOME\Downloads\Heranj_Usability_Refinement.zip" -DestinationPath "$HOME\Downloads\Heranj_Usability_Refinement" -Force
git apply --check "$HOME\Downloads\Heranj_Usability_Refinement\Heranj_Usability_Refinement.patch"
git apply "$HOME\Downloads\Heranj_Usability_Refinement\Heranj_Usability_Refinement.patch"
npm.cmd run lint
npm.cmd run type-check
npm.cmd test
npm.cmd run build
```

## Step 2 — database (only after reviewing the patch and local tests)
This is now a live project. Review/backup the production database first; do not run the old migrations again or reset any tables. In the Supabase dashboard confirm the project reference is **rpscdcxrlamhnnxeqpds**. Open SQL Editor and run the single new migration (transactional).
```powershell
Get-Content -Raw supabase/migrations/0020_usability_and_audit_names.sql | Set-Clipboard
```
Paste in a new SQL Editor query and read it before pressing Run. This adds nullable columns and audit triggers, plus replaces existing RPC bodies while preserving their signatures and privileges. No test/production family or finance row is deleted. Old frontends may keep calling the same functions while the update is prepared. If the migration errors, the transaction should roll back; stop and investigate rather than ignoring errors. Do not execute twice.

Read-only verification after successful migration:
```sql
select
 (select count(*) from information_schema.columns where table_schema='temple_private' and table_name in ('thal_family_versions','thal_meal_overrides') and column_name='display_name') as familiar_columns,
 (select count(*) from information_schema.columns where table_schema='temple_private' and table_name in ('thal_changes','content_history','finance_changes','permission_change_log') and column_name='actor_name') as audit_name_columns,
 (select count(*) from pg_trigger where tgname='capture_actor_name' and not tgisinternal) as audit_triggers,
 (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='temple_private' and c.relkind='r' and c.relname in ('thal_family_versions','thal_meal_overrides','thal_changes','content_records','content_history','finance_entries','finance_changes','permission_change_log') and not c.relrowsecurity) as affected_tables_without_rls,
 (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('thal_preview','temple_content_preview','finance_preview','admin_permission_history') and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))) as client_callable_rpcs,
 (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('thal_preview','temple_content_preview','finance_preview','admin_permission_history') and has_function_privilege('service_role',p.oid,'EXECUTE')) as backend_callable_rpcs;
```
Expected: 2, 4, 4, 0, 0, 4.

## Step 3 — update two Edge functions
Run from the same repo, using the existing CLI authentication and unchanged flags. Do not change secrets or Google OAuth.
```powershell
npx.cmd supabase@latest functions deploy thal --use-api --no-verify-jwt --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest functions deploy temple-content --use-api --no-verify-jwt --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest functions list --remote=rpscdcxrlamhnnxeqpds
```
These functions independently verify protected requests and their active sessions; the database continues to check actor permissions. No change to finance/admin-permissions Edge code is required because their RPC results pass through unchanged.

## Step 4 – local acceptance before publishing
The environment values from previous PowerShell sessions may have been lost. Reuse the existing local config or set only the public anon JWT as previously; never use a service-role key.
```powershell
$env:VITE_AUTH_PREVIEW = "enabled"
$env:VITE_CONTENT_PREVIEW = "enabled"
$env:VITE_APP_ENV = "development"
$env:VITE_SUPABASE_URL = "https://rpscdcxrlamhnnxeqpds.supabase.co"
$env:VITE_SUPABASE_ANON_KEY = Read-Host "Public anon JWT from the existing project"
$env:VITE_BASE_PATH = "/"
npm.cmd run dev -- --host 127.0.0.1 --port 5174 --strictPort
```
Open http://127.0.0.1:5174/ in your working browser. Test at a phone-width viewport and with the owner (authenticator verified), ordinary devotee, and authorized volunteer accounts.
- Home: verify no private data before login, no Thal tile without permission, two compact arrows for authorized volunteers, actual Darshan photo, no duplicate card catalogue; open Full schedule and Back.
- Thal: add a familiar name to a family explicitly approved for editing. Confirm formal name remains in directory, the familiar name shows for today's existing assignment and applicable handoffs, month lists show historical data correctly, expand a row for phones. When available, use a permitted single-meal replacement with a familiar name and verify the other meal is untouched. Check History with moderator access.
- Content: use a permitted, non-sensitive sample photo you intend to publish temporarily; preview before save, clear wrong selected file, publish and verify. In Manage content > Photo or Daily Darshan, Preview, Delete, confirm it is absent from public view (allow up to five minutes for already issued asset URLs), open Deleted items, inspect Change history, and Restore only if intended. Check a non-uploader can't mutate another uploader's gallery record. Do not delete actual approved content just to test.
- Verify finance history and permission history display named actors; finance balances and receipt handling should be unchanged.
- Confirm normal search, calendar, language switching, and Back behavior still work. Confirm a regular devotee cannot access management APIs or see actor names.

## Step 5 — publish only after acceptance
Stop Vite. Review the exact changed files and never stage local environment secrets.
```powershell
git status --short
git add -u
git add docs/HERANJ_USABILITY_REFINEMENT.md supabase/migrations/0020_usability_and_audit_names.sql tests/unit/usability-refinement.test.mjs
git --no-pager diff --cached --name-only
git --no-pager diff --cached --check
git commit -m "Refine Thal handoffs, content removal, audit names and Home"
git push -u origin release/heranj-usability
```
Create a PR into main, review and merge, then manually run the existing GitHub Pages workflow against main. Verify the actual installed PWA and browser update before sharing. Do not turn off security checks to resolve errors.

## Validation boundary
The patch is checked against the exact staged baseline, with lint, TypeScript, unit tests and a Vite build locally. Unit tests exercise real Edge handlers with stubbed authentication/RPC requests and check the migration structurally. The actual Supabase SQL, signed URLs, live authorizations, and mobile browser interactions require the above acceptance: there is no running PostgreSQL instance or usable browser executable in this build environment. No live system changes have been made.
