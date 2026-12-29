# Secure notification and offline privacy release
Base: audit/baseline-hardening at 4466788. This is an incremental release, not a replacement for the existing project.

## Decisions and boundaries
- Devotee notification APIs now require a 256-bit random browser credential, issued on registration or after an administrator-verified recovery. Only its SHA-256 digest is stored on the server. One current credential per devotee; issuing an activation code immediately revokes the old credential, and the code is single-use, expires in 15 minutes, and must be shared privately after verifying identity. Existing records are unchanged and do not need duplicate registration.
- Editors use the existing signed session; the server checks current role, active status and soft deletion. The client also expires the editor UI. Member-role or status changes revoke devotee credentials and unconsumed codes via a database trigger.
- Online list and mark-read check recipient ownership; a member ID alone is not an authenticator. Offline notifications are an explicitly saved, read-only snapshot of the latest 50 entries, protected by a user-entered passphrase (minimum 12 characters, use a long unique multiword passphrase), PBKDF2-HMAC-SHA256 (600,000 iterations), AES-256-GCM with random salt and IV, and authenticated account/credential scope and expiry. No password or derived key is saved. The snapshot expires within 24 hours, capped at editor session expiry; no offline writes. It locks on screen exit, hidden tab, explicit lock, expiry, or identity changes. Delete offline copy and logout remove the stored snapshot. Save again online for an updated list.
- Only anonymous/public announcement results, public gallery and public archive listings keep ordinary offline caching. Editor-only announcements, attachments, Saturday schedule, and API responses are not persisted in those caches. Legacy plaintext metadata and broad Workbox caches are purged; the PWA caches the app shell for offline reload. On a device running an old build, completely close the old app/tabs, reconnect, update and reopen. Clear app site data on any previously shared device if you cannot confirm it updated (this removes registration and requires activation for restoration).
- The app intentionally retains the existing browser registration model. A notification credential is a bearer secret in browser local storage, not hardware-bound or equivalent to a full account login. Use a personal browser profile, logout on shared devices, and treat browser/device compromise and XSS as outside offline encryption's protection. A disconnected device cannot learn about server-side lock/revocation instantly; the offline copy is bounded by its local expiry and passphrase, not a remote wipe. Clock changes and copied encrypted files cannot be controlled by the application. A weak passphrase may be guessed offline. No sensitive information should be intentionally included in a notification title beyond the audience for whom it is intended.

## Apply locally first
1. Ensure the working branch is `audit/baseline-hardening`, the existing branch has the three baseline commits, and `git status --short` is empty. Extract the provided patch ZIP into Downloads. In the existing project directory:
   ```powershell
   git switch audit/baseline-hardening
   git status --short
   git apply --check "$HOME\Downloads\Temple_Notification_Privacy.patch"
   git apply "$HOME\Downloads\Temple_Notification_Privacy.patch"
   npm.cmd ci
   npm.cmd run lint
   npm.cmd run type-check
   npm.cmd test
   npm.cmd run build
   ```
   Stop if patch check or any check fails. Do not merge PR #1; its main-branch push triggers Pages deployment.
2. Confirm the existing local environment uses only the Supabase URL and public anon/publishable key. Do not paste keys, PINs or activation codes into chat. Do not place service-role keys or AUTH_JWT_SECRET in frontend env or Git.
3. Review the changes with `git diff` (new files also appear in `git status --short`).

## Supabase release — migration first, backend second, frontend last
Use a staging project or restorable backup before altering the live database. The patch does not itself execute SQL or deploy any functions.
1. Keep the website unpublished; check database backups. In the existing Supabase project's SQL Editor, run **only** the two new migration files, in order: `supabase/migrations/0009_explicit_sensitive_rpc_grants.sql` then `supabase/migrations/0010_secure_notification_identity.sql`. Both are additive and repeatable; do not rerun older migrations or seed scripts on existing data. The second migration adds three nullable columns, leaves existing rows in place, and adds a revocation trigger.
2. Run the verification below and verify the seven RPCs are false/false/true, member/notification counts are preserved, the three columns exist, and RLS is still enabled. Stop on any unexpected results.
3. Deploy the updated source of the 11 existing functions, including their shared modules, to the **existing project** (do not create duplicate functions). Use Supabase CLI from the repository; if needed install/login with your own account using official Supabase instructions. Before deployment, inspect the current JWT verification setting of each deployed function. Preserve that setting explicitly: this project uses its own editor JWT and its own server-side RBAC, not Supabase Auth sessions. Use `npx supabase functions deploy <function-name> --project-ref YOUR_PROJECT_REF` when gateway JWT verification is enabled; add `--no-verify-jwt` **only** to preserve an existing disabled setting. Do not change authentication configuration blindly. Deploy `notifications`, `auth-register`, and `member-management` first, then `announcements`, `audit-log`, `auth-change-pin`, `auth-login`, `auth-reset-pin`, `bootstrap-admin`, `gallery`, `live-darshan` so they all include updated shared helpers. Do not execute bootstrap-admin or change existing admin PINs. Existing secrets remain on Supabase.
4. Run local frontend against the updated backend; do the acceptance checklist below with **synthetic test records** (prefer staging). Existing devotees may continue browsing public content; ask the Supreme Administrator for a one-time code after verifying ownership to enable private notification access. The admin issues a code in Member Management for an active devotee; the devotee pastes it in Notifications, or chooses the existing-member recovery option in Registration after logout/new device. Avoid duplicate member registrations.
5. Commit and push the existing PR branch only after review and successful tests:
   ```powershell
   git add -A
   git diff --cached --name-only
   git commit -m "Secure notification identity and encrypted offline privacy"
   git push
   ```
   Inspect staged paths for secrets before committing. Once the live backend acceptance tests pass, merge PR #1. GitHub Actions deploys the existing Vite app to Pages when main updates. The workflow now generates a 404 fallback for direct SPA routes.

## Live verification SQL (read-only)
```sql
select p.proname,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in
('pin_hash','pin_verify','generate_member_id','supreme_administrator_exists',
 'eligible_role_keys_for_category','dispatch_announcement_notifications','run_announcement_scheduler')
order by p.proname;

select column_name, data_type
from information_schema.columns
where table_schema='public' and table_name='members'
and column_name in ('notification_token_hash','notification_activation_hash','notification_activation_expires_at');

select r.role_key, count(*) as members
from public.members m join public.roles r on r.role_id=m.role_id
where not m.is_deleted group by r.role_key order by r.role_key;

select count(*) as notifications from public.notifications;
select tablename, rowsecurity from pg_tables where schemaname='public' order by tablename;
select count(*) as public_schema_policies from pg_policies where schemaname='public';
```
Do not return credential hashes or personal records. Expected prior baseline (before test records) was 7 members total and 0 notifications; active/non-deleted counts can legitimately differ.

## Acceptance checklist (before public launch)
- [ ] Test two separate browser profiles and two synthetic active devotee accounts; registration issues credential, each sees only its own notifications. Publish an eligible test announcement in staging via admin; verify notification generation and own read-state updates. No access by member ID alone; no list or read-state access with a different member's credential/notification ID.
- [ ] Existing-member activation: code issued only by Supreme Administrator after identity verification; expired code, wrong code, wrong member ID and reused code fail; successful recovery retains the same member ID; new code invalidates old device; lock/suspend/delete/promote revoke credentials.
- [ ] Editor login and roles still work; after logout, exit or expiry no old role's content is visible; invalid/deleted editor session rejected.
- [ ] With a personal browser profile, save encrypted notification copy online, go offline, reload the Notifications route, confirm title is hidden until correct passphrase; wrong passphrase fails, correct one shows read-only snapshot, no offline read-state mutation/navigation; lock/delete, logout and account switch remove/hide snapshot; online revocation rejects new download.
- [ ] Check desktop and mobile layout in Gujarati, Hindi and English. Public content still works offline; restricted announcement and Saturday schedule content cannot be reopened from plaintext cache.
- [ ] Verify legacy caches gone and no token/hash/code in API logs, screenshots, public build artifacts or console logging. Check Supabase function logs for errors without copying private data.
- [ ] Confirm security audit and backup; only then merge PR and verify Pages URL, direct links and offline PWA update.

Tests included: npm unit tests (crypto round-trip and random salt/IV, wrong passphrase, cross-account scope, tamper detection, expiry, cleanup, API ownership/activation replay using in-memory PostgREST double, client/server RBAC). The optional Python Chromium test exercises the actual production bundle with a simulated API; it does not use your Supabase project. Testing against the live DB, real editor sessions and real notification generation remains necessary.
