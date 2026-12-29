# Phase 1B — Verified devotee account foundation (local preview)

## Scope and status
- Existing project preserved. No production Supabase data, settings, Edge Functions or GitHub deployment changed.
- Owner confirmed 0 rows in Authentication → Users and 7 existing member rows are test records. Preserve them; no automatic merge, link, deletion, role transfer or owner assignment.
- Preview allows password signup, email confirmation, password sign-in, Google OAuth, reset-email request, PKCE recovery/password change, and logout. Profile creation is separate and optional after confirmed Auth sign-in; the mobile number is contact information only.
- Gujarati, Hindi and English UI. Existing guest functionality stays the default. Private routes (including notifications and administration) remain disabled in preview. A new account is not a legacy member session.
- The preview uses Supabase Auth SDK's separate local browser session storage. Use a dedicated browser profile and localhost port, because entering preview clears existing legacy membership, PIN session and encrypted notification snapshot **on that browser origin only**. Authenticated profile data is fetched online; no private profile response is cached. Remember to sign out on a shared device.
- The client flag requires localhost/127.0.0.1, non-production app environment and explicit opt-in; the new Edge Function independently requires the `VERIFIED_ACCOUNT_PREVIEW=enabled` server secret. Neither flag is a substitute for production security.

## Apply first; no deployment
After checkpointing Phase 1A (`Enable guest access and protect legacy Katha content`) on development/heranj-ecosystem, use `git apply --check` then `git apply` with the supplied patch. Run npm.cmd run lint, npm.cmd run type-check, npm.cmd test and npm.cmd run build. Use the normal guest experience to confirm no regression.

To view the new account screen without connecting to real Auth, open a separate PowerShell window, cd to the repository, then run:
```powershell
$env:VITE_AUTH_PREVIEW = "enabled"
$env:VITE_APP_ENV = "development"
$env:VITE_BASE_PATH = "/"
$env:VITE_SUPABASE_URL = "https://example.invalid"
$env:VITE_SUPABASE_ANON_KEY = "test-only"
npm.cmd run dev -- --host 127.0.0.1 --port 5174 --strictPort
```
Open http://127.0.0.1:5174/ in a separate browser profile, choose a language, then Membership. This visual-only preview deliberately cannot authenticate or load database content, so **do not enter real passwords**. Close the PowerShell window to discard the process-local settings. Do not edit or commit .env.

## Future controlled staging integration (not yet authorized)
1. Confirm migration history and schema in the existing project. Reconcile 0009/0010 (whether applied is not confirmed). Use a separate authorized test project or agreed staging environment; recreate only schema and synthetic data there, with no production credentials or actual devotee data. No destructive SQL or paid backup upgrade required for this isolated preview.
2. On staging only, after reviewing schema and permissions, apply 0011. It adds a nullable unique FK to auth.users and service-role-only atomic create RPC. No previous member is attached. Validate RLS, database ACLs and function grants. Confirm the sequence is synchronized with existing IDs. Test new profile, duplicate request, suspended/deleted profile, cross-user requests. A real database transaction has not yet been run.
3. Enable Email and Confirm email, set strong password requirements (minimum 12 recommended); configure exact redirect allow-list e.g. http://127.0.0.1:5174/register and http://127.0.0.1:5174/register?recovery=1. Confirm that the actual hosted allow-list accepts both paths and that callback opens in same browser. PKCE uses a local verifier. Do not disable email confirmation. Signup confirmation and reset template both need testing.
4. Set up Google OAuth credentials for the staging Supabase callback URL in Google Cloud, keep client secret server-side in Supabase Auth provider config. Do not publish secrets. Test with your own test Google account, not an actual devotee.
5. Supabase's built-in email service is only for project team addresses and rate-limited. For open verified registrations, separately select a no-cost SMTP option within its limits (may require sender/domain verification) or a suitable email hook. Google can be tested independently. Do not buy a service without approval.
6. Deploy the new verified-account function only to staging, set the server opt-in secret, check Edge gateway compatibility with staging JWT signing keys. The handler uses admin.auth.getUser(bearer) to verify identity and user confirmation instead of trusting a request UUID or email. Do not enable the function in the existing real project now. Never expose service-role keys.
7. Run live staging acceptance tests: sign-up pending, email confirmation, sign-in, reset including expired/foreign-device callback, Google OAuth, single profile under concurrent creation, suspended account denial, logout and browser account switching. Review signup abuse controls.
8. Phase 1C: owner bootstrap via an explicitly selected verified Google account UUID, authenticator TOTP with recovery, individually granted permissions checked server-side, retire or lock legacy PIN auth/activation paths and revoke old sessions. Re-authenticate sensitive operations; no private modules go live until this is verified. Then integrate verified identity into the permission-aware dashboard, private notifications and encrypted offline vault. Do not simply trust frontend route guards or use the preview flag for production.
9. Only after approval and end-to-end tests promote to production with reviewed migration, live config, data preservation plan and rollback path.

## Local validation
- Lint, TypeScript, production-style build: pass.
- Unit tests: 22 pass, including actual Edge handler with a database/Auth double and migration static assertions.
- Browser tests, synthetic backend: guest/default regression; email signup, reset request, password login, profile, denied legacy routes, logout, PKCE recovery, fabricated recovery URL denial, Google authorization URL.
- Edge TypeScript compatibility check with pinned Supabase SDK and Deno shim: pass. No Deno runtime, live Auth provider, email delivery, PostgreSQL migration execution or live RLS security was verified.
- Development dependencies retain previously reported moderate audit findings; this patch does not update dependencies.

Official references:
- https://supabase.com/docs/guides/auth/sessions/pkce-flow
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/reference/javascript/auth-getuser
