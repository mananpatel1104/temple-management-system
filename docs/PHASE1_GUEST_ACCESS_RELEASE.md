# Phase 1A — guest access and legacy Katha privacy
**Local review only; do not deploy yet.** Based on the user's clean checkpoint a04f616 (56 files, 1654 insertions, 573 deletions), following baseline 4466788. This patch does not implement Google/email Auth or change the live Supabase database.

## Changes and behavior
- Language selection goes to the public home dashboard. Visitors can browse Home, Updates, Gallery, Library, More and Live Darshan without compulsory registration. Guest top bar and account menu provide Membership; the legacy membership/recovery flow is retained temporarily, not represented as verified login. Registration can return to the guest dashboard.
- The notification inbox, editor login, member management and audit log still require the appropriate registered/editor UI state; server-side checks remain essential. Logout returns to guest home. Local stored member role alone is not accepted as editor authorization; replacing local member identity discards an old editor session.
- Hide the unimplemented private Thal and Sabha placeholder cards until individual grants and data services exist.
- **Intentional interim change:** The existing Katha stream/recording archive and Saturday schedule have no verified public/private classification. Until the approved private participant mechanism and explicit public content review exist, the new server handler returns only public Darshan to nonowners and restricts legacy archive and Saturday schedule read/edit to the Supreme Administrator. Owner can still manage old records online. No row, photo, schedule or recording is deleted. Previously public legacy Katha is temporarily unavailable to ordinary users. Public Darshan remains available. This is not the completed private Sabha module.
- Archive metadata is online-only; old plaintext Katha cache is purged (v1 and v2). The approved encrypted notification vault remains.
- The gallery/announcements currently use existing public API rules. Before any public production launch, review the actual gallery and announcement contents/archived access and classify legacy Katha/recordings with the owner. Do not deploy the frontend alone and claim the live Katha API is secure: the updated Edge Function and grants require controlled integration testing. External Google Meet/YouTube access remains controlled by the respective providers.

## Verification
Frontend lint and type checking, production build, 20 unit tests passed locally. Three new tests cover owner-only matrix, actual live handler query selection with mocked DB/auth, and archive cache purge. Chromium tests with synthetic data passed: guest onboarding to home, five tabs, direct protected-route attempts without account, forged cached member role denial, private Katha not rendered or fetched via list, returning to guest after logout. Previous dashboard/responsive (12 language/width combinations) and encrypted notification/offline browser regressions passed. Backend TypeScript check passed in an isolated copy using pinned Supabase SDK and a minimal Deno type shim. Deno CLI unavailable in this environment; server checks are not equivalent to native Deno validation or live integration verification. No live data accessed; no code pushed or backend deployed.

## Apply in Windows PowerShell (local only)
Download/extract the ZIP. On branch development/heranj-ecosystem with clean checkpoint a04f616:
```powershell
cd "$HOME\temple-management-system-deploy"
git status --short
git apply --check "$HOME\Downloads\Temple_Phase1A_Guest_Access\Temple_Phase1A_Guest_Access.patch"
git apply "$HOME\Downloads\Temple_Phase1A_Guest_Access\Temple_Phase1A_Guest_Access.patch"
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run dev -- --host 127.0.0.1
```
If the check fails, stop before applying; send exact error. To see new guest onboarding, use an incognito/private window with no stored member. Do not delete existing member credentials from the normal browser. Local frontend may still query the OLD deployed backend; do not open/share sensitive links or interpret browser-only success as server protection. No migrations to apply for this slice. No push/merge/deploy before review.

## Next
Review actual schema metadata and applied migration status, confirm secure backup/recovery plan, configure a controlled test project for verified Google/email identity and administrator authenticator, design existing member migration and individual grants. Do not create new legacy memberships in production while migrating to verified accounts. Existing authenticators and access codes are not a substitute for the approved new authenticated account model.
