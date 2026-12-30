# Heranj consolidated content and notifications — staging release

## Included
One additive update after Money Manager (migration 0017). No seed religious content or live temple data. The new content management workspace is accessible from the Administrator dashboard or permitted public pages. Select the module using its dropdown.

- Gallery: year/date albums, photo/video tabs, search, direct publication by individual gallery uploaders; gallery managers and the Supreme Administrator can manage all records. Approved-photo download switch. Automatic JPEG/PNG image optimization, maximum 3 MiB resulting photo; MP4/WebM up to 20 MiB and a 60-second browser metadata check. Videos must already be compressed; the browser is not a video transcoder and the server cannot independently verify duration. The server verifies uploaded size and MIME metadata before publishing. Archive/restore retains history and storage. The 700 MiB app storage budget counts project objects across buckets, including receipts; pending uploads conservatively reserve 20 MiB. This is an app limit, not a Supabase plan entitlement. An unfinished upload remains private and may require administrator reconciliation before releasing its reservation. Signed URLs can remain usable for up to five minutes after archive.
- Daily Darshan: dated photos and optional YouTube live Darshan, with newest approved photo on Home. No fake Darshan or invented calendar events.
- Calendar: official PDF, structured Panchang by date (source, tithi, paksha, maas, optional sunrise/sunset), Vadtal festivals and Heranj events with approved history/significance, programme and related album.
- Devotional library: approved categories, original/Gujarati/Hindi/English entries and chapters, text, optional PDF/audio/image and links. Saved public text is available offline; downloadable documents/audio must be opened separately. The original bundled library is preserved. Embedded YouTube player is offered for recognized video links, with external YouTube option; playback depends on the video's sharing settings.
- Ladies' Sabha: publicly visible scheduled/recurring gatherings, time, venue, canceled dates; only individually granted ladies_sabha.manage or Supreme Administrator edit. Optional private attendance counts on actual past dates, not attendance names.
- Saturday Yuvamandal: recurring Saturday start date, IST time and Google Meet link, canceled dates and separate one-off exception schedules. Only individually granted yuva_sabha.view/manage or the designated Google + TOTP owner can access. Private YouTube archive links added manually. Each attendee must still use the Gmail address Swami has approved; the app cannot change YouTube's permissions. No private links cached. Never put a restricted Meet/recording link into a public description.
- Public notices, temple information, verified inbox, category preferences, reminders for festivals/events (7/1/0 days), assigned Thal (previous evening and assigned day), Sabha schedule, interested devotees' Darshan, and announcements. Notices contain generic category and date only, not contact or financial data. Quiet hours affect optional browser push. In-app notices generated when signed-in user opens inbox; background generation requires scheduler. Encrypted per-account/device offline inbox is opt-in with a separate 12-character passphrase; expires no later than session expiry or 24 hours. Logout/account change clears saved vault. A device offline cannot know instantly that a permission or account was revoked; reconnect before using protected links. Private finance and Sabha remain online only.
- Public list and signed-asset paths never expose private Sabha. All mutations use server-verifiable identity, database permission and active session. The seven new tables have RLS, direct privileges revoked; three public RPCs callable by service_role only. Owner operations require Google and TOTP. Content edits are revision checked and history retained. The browser may cache only shell files and explicitly saved public text; prior legacy caches remain purged.
- The legacy records and buckets remain separate. There is no automatic migration, import or re-publication of old media/announcements/archives. Reconcile existing approved production media and legacy identity before production launch. All earlier features remain in the existing code; this new content workspace only activates with both localhost preview flags. Production cutover is not included.

## Step 1 — Local patch
Close running Vite with Ctrl+C. Open PowerShell, go to the existing folder, confirm development/heranj-ecosystem and commit your already tested Money Manager work first if uncommitted. Do not stage .env, passwords, keys or node_modules. Check git status and the staged file list before committing. If anything unexpected appears, stop.
```powershell
cd "$HOME\temple-management-system-deploy"
git branch --show-current
git status --short
Expand-Archive "$HOME\Downloads\Temple_Consolidated_Release.zip" -DestinationPath "$HOME\Downloads\Temple_Consolidated" -Force
git apply --check "$HOME\Downloads\Temple_Consolidated\Temple_Consolidated_Release.patch"
git apply "$HOME\Downloads\Temple_Consolidated\Temple_Consolidated_Release.patch"
npm.cmd run lint
npm.cmd run type-check
npm.cmd test
npm.cmd run build
```
Expect 38 tests passing. Existing tooling warnings are not new. Do not continue if any command fails.

## Step 2 — The testing database only
Open Supabase **heranj-temple-testing**, project reference rpscdcxrlamhnnxeqpds. Do not change the original project dcndehagtzznkfgoutur.
Copy the contents of 01_CONTENT_MIGRATION.sql into a new SQL Editor query and run once; repeat with 02_NOTIFICATION_MIGRATION.sql. These are SQL files, not PowerShell commands. Previous migrations through 0017 must already be installed.
Run 03_VERIFY_CONSOLIDATED.sql separately. Expected fresh result: 0 content, 0 inbox, 0 devices; 7 RLS tables; 0 directly accessible tables; 0 client RPCs; 3 backend RPCs; private bucket true; 20971520 bytes; 1 restrictive policy. Stop with any error or unexpected result.

## Step 3 — Deploy both Edge functions only to the testing project
```powershell
npx.cmd supabase@latest secrets set TEMPLE_CONTENT_PREVIEW=enabled TEMPLE_NOTIFY_PREVIEW=enabled --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest functions deploy temple-content --use-api --no-verify-jwt --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest functions deploy temple-notify --use-api --no-verify-jwt --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest functions list --remote=rpscdcxrlamhnnxeqpds
```
The two new functions implement their own authentication: public reads are intentionally public; protected actions validate a verified user's bearer and active session; push dispatch has its own long random secret. The legacy gateway JWT option is disabled for these two functions only. Existing verified preview flags must stay enabled. Expect seven active functions (previous five plus these two).

## Step 4 — One local app session for acceptance
Use the same localhost port 5174 and browser profile that already worked with Google OAuth. Environment variables set in a closed PowerShell window are gone; set them again. The testing public anon/publishable key is safe to use in the client; never use a secret/service_role key or share it in chat.
```powershell
cd "$HOME\temple-management-system-deploy"
$env:VITE_AUTH_PREVIEW = "enabled"
$env:VITE_CONTENT_PREVIEW = "enabled"
$env:VITE_APP_ENV = "development"
$env:VITE_SUPABASE_URL = "https://rpscdcxrlamhnnxeqpds.supabase.co"
$env:VITE_SUPABASE_ANON_KEY = Read-Host "Paste your TESTING project's public anon key"
$env:VITE_BASE_PATH = "/"
npm.cmd run dev -- --host 127.0.0.1 --port 5174 --strictPort
```
Open http://127.0.0.1:5174/ and sign in, then complete authenticator verification. From the Administrator dashboard, open Manage temple content. Use **synthetic test records**, not approved temple material until acceptance completes.

| Test | Expected |
| --- | --- |
| Guest Home, Gallery, Calendar, Sabha, Library | Public records only, no owner/private Meet or finance access |
| Authorized owner: album, two photos and short compressed video | Direct publication, year and album filters, approved photo download, storage meter changes |
| Daily Darshan dated image | Visible in date section and on Home |
| Official calendar PDF; dated Panchang with source; festival and local event | Browse by date/month, open approved PDF, festival links to album |
| Devotional text with source, granth/chapter/language; PDF, audio or YouTube | Read, open/download, save public text and reopen offline |
| Ladies' Sabha weekly and one-off; cancellation, optional past attendance count | Public schedule; editor manages, ordinary devotee cannot edit |
| Saturday Yuvamandal recurring and exceptions; private recording | Owner and selected verified members only; revoked or ordinary member denied; no offline private links |
| Individual gallery/calendar/library/ladies permissions | Only granted modules accessible; revoke and verify direct route/API denial |
| Inbox | Category preferences save; date-matched synthetic records generate reminders; mark read; encrypt, offline unlock, wrong passphrase denied, logout removes copy |
| Existing Thal and Money Manager | Previously tested operations still work, non-permitted account denied |
| English/Gujarati/Hindi; mobile/desktop; light/dark/system | Required navigation, legibility and functionality |
| Push | Optional setup below; test supported browser, generic lock screen, quiet hours and unsubscribe |

## Step 5 — Optional supported browser push
Use PUSH_SETUP.md only after the core staging checklist passes. No new paid provider is required by this design; Supabase project usage and browser support still apply. Actual notifications must be tested in your own browser, including installed PWA on supported phones. Push is not active merely because the app code is present. Do not enable paid services or share secrets.

## Validation boundary
Local lint, type-check, production-style build, 38 unit tests and synthetic browser smoke passed. The smoke test covered public content, owner vs ordinary user vs guest, private Sabha, create/archive, notification preferences, and encrypted offline unlock. Edge TypeScript compatibility checked with the pinned Supabase SDK and a Deno shim. The database migrations were structurally tested, not executed against a real PostgreSQL server here. Live Supabase Auth, SQL, signed storage, external YouTube playback, push gateway and scheduler, all real-device scenarios and production security still require staging verification. Existing moderate development dependency findings remain. Do not merge, deploy GitHub Pages, or use real finance/donor/family data until reviewed. No production backend was accessed by this release.
