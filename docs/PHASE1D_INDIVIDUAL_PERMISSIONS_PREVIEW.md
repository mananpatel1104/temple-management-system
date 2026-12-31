# Phase 1D — Administrator dashboard and individual permissions

## What is included
- Local verified-account preview gains a dedicated /administrator workspace, entered from the owner security panel after Google and authenticator verification.
- The directory shows only verified, linked, nondeleted devotees, not the owner, email addresses, phone numbers or legacy-only test notes. Search and pages of 20; inactive members cannot receive new grants but existing grants can be revoked.
- Thirteen explicit permission keys. Finance is one permission (view/manage cash records), not a public balance or an independent read-only grant. No grant can transfer the owner role. View/manage and upload/approval are separate where applicable. No inherited broad legacy roles.
- The service validates the exact Auth bearer, active owner/session, Google-only OAuth and AAL2/TOTP before owner directory/history/write requests. A permission change also requires TOTP within the previous 15 minutes (30 seconds clock skew allowance); if too old, sign out and re-authenticate. This time window is an initial design decision, adjustable after review.
- Changes use a single transaction with an append-only-in-app audit record and target row lock. Repeating an already applied grant/revoke doesn't create duplicate history. Only the owner may read the paginated history. No history-delete or owner-designation API.
- The ordinary devotee account may see only its own assigned permissions, evaluated against current account/session state. No private data is cached. This preview is online-only. Owner/permission state is not stored in legacy role tables.
- **No private module has been unlocked.** The server-side entitlement lookup is a foundation for future module-specific endpoints. Each endpoint must check the grant and domain-specific ownership/scope on every request (e.g. Thal family or Yuva membership) and owner Google+MFA separately. No client-only guard is sufficient. Gallery, announcements and other existing legacy endpoints remain unchanged. Do not deploy those legacy endpoints or enable new private content on the basis of this patch alone.

## Local application
Start from the clean Phase 1C checkpoint on development/heranj-ecosystem. Review the ZIP and run:
```powershell
git apply --check "$HOME\Downloads\Temple_Phase1D\Temple_Phase1D_Individual_Permissions.patch"
git apply "$HOME\Downloads\Temple_Phase1D\Temple_Phase1D_Individual_Permissions.patch"
npm.cmd run lint
npm.cmd run type-check
npm.cmd test
npm.cmd run build
```
Expected 26 unit tests. Keep the tracked .env unchanged; use the testing-only PowerShell environment when launching dev:
```powershell
$env:VITE_AUTH_PREVIEW="enabled"
$env:VITE_APP_ENV="staging"
$env:VITE_SUPABASE_URL="https://rpscdcxrlamhnnxeqpds.supabase.co"
$env:VITE_BASE_PATH="/"
$env:VITE_SUPABASE_ANON_KEY = Read-Host "Paste the testing project anon public key"
npm.cmd run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

## Testing Supabase only
1. Confirm project **heranj-temple-testing**, ref rpscdcxrlamhnnxeqpds. Confirm sole external provider Google, existing owner and MFA. Do not use the original project.
2. Verify migration 0013 was applied and owner count is 1. Review and run 0014_individual_permissions.sql once in the testing SQL Editor. The migration creates three private tables and five service-only functions; no existing data is deleted or rewritten. Copy SQL contents, not PowerShell commands. Run the ZIP's verification query. Expect 13 catalog entries, zero grants/history initially, 3 RLS-enabled tables, no direct table SELECT for client/service roles, no callable RPCs for anon/authenticated, 5 service-role RPCs.
3. Deploy only the new function. Existing owner-access and verified-account remain unchanged on the server:
```powershell
npx.cmd supabase@latest functions deploy admin-permissions --use-api --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest secrets set ADMIN_PERMISSIONS_PREVIEW=enabled --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest functions list --remote=rpscdcxrlamhnnxeqpds
```
Keep the two previous preview secrets enabled only on the testing project.
4. Launch local app using testing environment above. Sign in as owner with Google + TOTP, open administration. Verify owner is excluded, other verified account appears, search works, and 13 controls are available. Grant only **Thal — view schedule** to your separate test devotee as a harmless test (there is no real Thal access yet). Observe the history record. Logout and sign in as the separate test devotee. Check account summary shows the one grant, and the /administrator URL provides no directory or history. Do not give a real devotee finance access now.
5. Sign in as owner again, revoke the test grant, verify two history entries, and sign in as test devotee again to confirm the grant disappears. After testing, all test permission grants should be zero. Test stale verification by waiting over 15 minutes then attempting a change; it must refuse until Google and TOTP reauthentication. Test offline state (no admin data visible). Do not share keys, QR, codes, tokens or private member details.
6. Record the checkpoint only after the live staging acceptance tests pass. Before production: migrate verified identity into the private module endpoints; disable legacy PIN/activation flows; test data backup/restore and migration, SMTP, abuse controls, RLS, session revocation, offline notification integration, recovery, and mobile responsive behavior. No production publish yet.

## Local validation
Lint, app TypeScript, build, 26 unit tests, and Edge TypeScript compatibility with the pinned SDK/Deno shim. The unit tests run actual Edge handler code using mocked auth/database and static SQL assertions. Mocked browser tests passed for owner grant/revoke/history, ordinary account direct-route denial, private own-grant summary, offline clearing, responsive width and previous owner/verified-auth flows. Actual hosted PostgreSQL migration, owner credentials, provider settings and grant enforcement require staging validation; this is not a claim of production readiness.

References:
- https://supabase.com/docs/guides/auth/auth-mfa
- https://supabase.com/docs/guides/database/functions
