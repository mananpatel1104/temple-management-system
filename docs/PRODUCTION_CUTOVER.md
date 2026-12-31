# Heranj production cutover — controlled release candidate

The confirmed target is **rpscdcxrlamhnnxeqpds** (heranj-temple-testing), not the original project. Existing verified owner, migrations and seven active Edge functions are retained. This patch does not change SQL, user data, permissions, OAuth secrets, or deployed Edge functions.

## Changes and release safeguard

- Production requires the explicit `VITE_VERIFIED_RELEASE=enabled` build flag. Missing it is an error; production cannot fall back to the former name/PIN login. Local testing still uses its existing two flags.
- Legacy navigation is redirected to the current verified modules; the production function client only accepts the seven current endpoints. This is defense in depth, **not an authorization boundary**. Edge and SQL authorization must remain in force.
- CI checks the exact project URL, repository base path and public anon JWT claims, rejects a secret/service-role or mismatched key, and disables production source maps. This is a configuration check, not a cryptographic validation of the token; live authentication must still be checked.
- Deployment is manual from main and only enabled when the repository Actions variable `TEMPLE_PRODUCTION_RELEASE` equals `enabled`. Do not set this variable or invoke the workflow yet. Keep all previous backend `*_PREVIEW` flags enabled: these are still the server's operational availability switches and do not grant permissions.
- All public, private and admin pages still use the same security checks already tested in staging.

## Local verification (no database changes)

Apply the accompanying patch on a clean `development/heranj-ecosystem` branch after commit 0ef7d4e or a compatible successor. Run lint, type-check, test, build. A normal local development session uses the same PowerShell settings that already worked; don't edit or commit .env. Run the separate read-only SQL verification against the chosen Supabase project and review all results.

## Required before public deployment

1. Supabase Auth: confirm email stays enabled; public signups only when approved; anonymous sign-ins remain disabled. Retain the correct Google provider and owner TOTP factor. The Google callback URL remains `https://rpscdcxrlamhnnxeqpds.supabase.co/auth/v1/callback`.
2. In Auth > URL Configuration, set the production Site URL to `https://mananpatel1104.github.io/temple-management-system/`. Add the exact `https://mananpatel1104.github.io/temple-management-system/register` callback and its `?recovery=1` variant. Verify actual callback and recovery behavior; remove obsolete or unnecessary redirects after staged testing.
3. Google Auth Platform: confirm external users can access the intended OAuth client, with basic identity scopes only. Follow Google branding/publishing requirements; test with an unrelated account.
4. Public email/password signup and password recovery require an appropriate custom SMTP sender and verified email delivery test with an unrelated address. Do not disable email confirmation. Supabase's default sender is not for public production signups. If the owner instead approves Google-only launch, disable the email provider at the backend and separately hide the email/password UI before releasing. Do not claim email is working publicly based on owner-only mail tests.
5. Review privacy of the Pages origin: pages on the same scheme/host/port share browser storage. Use only trusted applications on that origin or isolate the temple on a dedicated origin before using sensitive data. Do not commit private content, service keys, SMTP credentials, MFA secrets or dispatch secrets. Review any previously exposed credentials and rotate privileged credentials if exposed.
6. Configure GitHub repository Actions secrets with the new project **public anon JWT** (legacy anon public key, not service_role or secret) and exact URL. The CI guard only accepts that tested public JWT format. Keep the release variable unset until the remaining checks are approved.
7. Verify real device guest browsing, Google, public email signup/recovery, owner MFA, ordinary-user and granted-user positive/negative checks, notification vault logout, and real PWA installation. Push delivery needs private VAPID/dispatch configuration plus a scheduler and a supported device test; deployed code alone does not activate it. See the consolidated release documentation.
8. Only after approval, review the PR, merge into main, enable the release variable, manually run Pages workflow on main, inspect the result, and test again at the live HTTPS URL. Do not enter real financial or family data or invite users until acceptance passes. If a critical test fails, stop public rollout; never roll back to the legacy login system.

References: https://supabase.com/docs/guides/auth/redirect-urls ; https://supabase.com/docs/guides/auth/auth-smtp ; https://supabase.com/docs/guides/auth/social-sign-in/auth-google .

## Validation boundary

Automated tests and the built release candidate do not certify live Supabase configuration, real-device security, SMTP, Google, push delivery, or GitHub Pages account access. All must be verified separately. No remote changes were made by this patch.
