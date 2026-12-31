# Phase 2A — Heranj Thal management

## Scope and rules
- Existing app, verified accounts, Supreme Administrator and individual grant system preserved. The new Thal module is opt-in in the local testing preview only.
- Families are independent of registered users. A Thal manager can create and edit a family, contact person, primary phone, optional alternate phone, and active status. Contact numbers are for calling only and never used as login or proof of identity. A family can be deactivated after its current fixed dates are cleared/reassigned.
- Permanent roster uses Gregorian days 1–31; morning and evening belong to the same family. Days that don't exist in shorter months are simply omitted from that month (no shifting or carry-over). IST (Asia/Kolkata) is determined by the database, not browser clock. Edits take effect on today's temple date, and preserve earlier dated assignments/contact versions. Initial entries do not invent past records.
- Today, yesterday and tomorrow show the actual responsible family: an explicit date override wins over the regular family. A linked family member can replace or remove the replacement on its own assigned date, both offerings together, without approval. A manager can do so on anyone's behalf. No change to the fixed roster. Replacement may be a person/family name and optional phone number; no registration required. Changes are for today/future (up to 366 days).
- On initial setup, if yesterday has no roster assignment and no override, a manager may explicitly record yesterday's actual family and contact for tiffin collection; this does not change the roster. Yesterday/today cards and the tiffin handoff display actual replacement information when applicable. There is no invented completion status or automatic tiffin-tracking workflow.
- Participating families can be explicitly linked by Supreme Administrator to verified active member IDs. Linking grants participating-family access; only the owner can link/unlink, requiring Google + authenticator and a TOTP verification within 15 minutes. A family may have multiple linked devotees and no account is required. The owner can grant volunteer viewing via thal.view and management via thal.manage in the existing administrator dashboard. Management includes viewing. No separate approval to nominate a one-date substitute. A linked member cannot edit the fixed roster or nominate an unrelated date.
- The home dashboard shows private Thal summary only after an authorized online server response; the account screen and admin workspace provide access to the dedicated /thal module. The ordinary devotee/guest receives no names or phone numbers. No persistent/browser offline storage of Thal details. Direct call links use validated phone numbers. History records actor, action, family/date and optional linked member ID. Historical roster and contact versions preserve previous dates; same-day corrections are allowed and logged by action, without storing historical phone numbers in the change log.
- **Automated reminders/push not implemented in this increment.** The current/next-day cards show a linked family's turn in-app, but no scheduled notifications. Previous-evening and assigned-day reminder jobs and preferences belong to verified notification integration. Finance, calendar, Sabha and other modules are not changed.

## Local apply and validate
Start after the Phase 1D checkpoint on development/heranj-ecosystem.
```powershell
git apply --check "$HOME\Downloads\Temple_Phase2A\Temple_Phase2A_Thal.patch"
git apply "$HOME\Downloads\Temple_Phase2A\Temple_Phase2A_Thal.patch"
npm.cmd run lint
npm.cmd run type-check
npm.cmd test
npm.cmd run build
```
Expected 28 unit tests.

## Testing Supabase only
1. Confirm heranj-temple-testing (rpscdcxrlamhnnxeqpds). Existing migration 0014 with 13 permission keys and owner must already be present. Do not change the original live project. Run migration 0015 once in the SQL Editor. Then run the verification SQL: 6 private RLS tables, zero client/service direct table privileges, no client-callable public Thal RPC, exactly one service-role callable function, zero family/roster/link/override records initially.
2. Deploy only the new Edge Function and enable explicit test flag (prior three preview secrets remain enabled):
```powershell
npx.cmd supabase@latest functions deploy thal --use-api --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest secrets set THAL_PREVIEW=enabled --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest functions list --remote=rpscdcxrlamhnnxeqpds
```
3. Keep testing environment in the same PowerShell window:
```powershell
$env:VITE_AUTH_PREVIEW="enabled"
$env:VITE_APP_ENV="staging"
$env:VITE_SUPABASE_URL="https://rpscdcxrlamhnnxeqpds.supabase.co"
$env:VITE_BASE_PATH="/"
$env:VITE_SUPABASE_ANON_KEY=Read-Host "Paste the testing project anon public key"
npm.cmd run dev -- --host 127.0.0.1 --port 5174 --strictPort
```
4. Google + authenticator owner sign-in, Open administration, then Open Thal (or /thal). Create two synthetic families, both with test-only phone values. Do not place calls to test numbers. Assign today's calendar day and the 31st, verify both offerings on today and the 31st where present. Use February in the month picker to check that the permanent 31st stays in the fixed roster but is absent from the month. If yesterday is empty, explicitly record a synthetic actual family. Verify tiffin handoff.
5. Set a one-date replacement, check current display/tiffin destination, clear it and check permanent schedule unchanged. Edit family contact details, verify saved data; deactivation should reject while dates are assigned. Check history. Confirm yesterday remains correct after changing the permanent roster today.
6. For testing only, link a separate verified test devotee to the family using its member ID, keeping individual grants otherwise empty. Confirm they can view schedule and phone numbers and replace their own turn but not edit roster, create families or edit other family's date. Unlink and confirm they lose access. Grant only thal.view to a separate test devotee to verify volunteer read-only behavior, revoke, then confirm denied. Test thal.manage if available using only synthetic data. Direct /thal guest and ordinary verified user without link/grant must deny access. No private data while offline; no sharing contact information, credentials or QR codes.
7. No push/scheduled reminders or real family data until the testing checklist, data import, verified notification integration and privacy review are completed. Do not promote to production or deploy legacy endpoints yet. If testing project database changes are required, communicate before applying; original data untouched.

## Local validation
- Lint, app type-check, 28 unit tests, build, pinned SDK/Deno-shim compatibility check.
- Actual Edge handler executed using mocked Auth/database; SQL tests are static assertions, not a real PostgreSQL execution.
- Mocked browser: create family, link, fixed dates, February actual days, record yesterday, one-date replacement, participant access/own-date change, ordinary denial, read-only volunteer, authorized home shortcut, phone link, offline clearing. Previous verified account, owner, individual permissions browser regressions.
- Live database migration, actual SQL constraints/RPC authorization, concurrent writes, actual historical versions and calendar rollover require testing in the separate Supabase project. This is a staging preview, not a public production release.
