# Heranj UI redesign (local testing)

This frontend-only patch builds on the consolidated release. It does not change
the database, Edge Functions, secrets, permissions, or the production project.

## Home
- Authorized Thal participants (including the boys' seva group with `thal.view`)
  see today's morning and evening family and the actual tiffin handoffs above
  public content. A replacement affects only the corresponding offering;
  unconfirmed plans are visibly labelled and excluded from handoff calculations.
- The panel requires the existing verified session and a successful server
  summary response. It disappears offline or when access is denied. The shortcut
  refreshes on focus and at one-minute intervals; permission changes are checked
  on the server. Contact details remain inside the authorized Thal workspace.
- Ordinary devotees and guests see compact Daily Darshan, calendar, announcements
  and navigation tiles. Money Manager and content administration remain available
  only with the existing checks, through More and the relevant owner workspace.

## Navigation
- In consolidated preview, five mobile tabs (Home, Darshan, Calendar, Library,
  More) and a desktop sidebar provide links to individual modules.
- Inner pages have a top Back button; it goes back one known in-app history
  entry. Direct entries fall back to the relevant parent screen. Public
  gallery/calendar filters and photo views use URL state; scroll restoration
  is best-effort within the current browser document, not across reloads.
- Marked content, Thal and finance editing forms prompt before navigation
  discards unsaved input. Browser-native confirmation handles page unload.
- The owner administration dashboard separates member permissions from
  other module workspaces. Existing permission checks remain authoritative.

## Run on Windows
Use the same local environment flags and public testing-project key as in
the consolidated release documentation. Restart Vite after applying the patch.
Run npm.cmd run lint, npm.cmd run type-check, npm.cmd test, npm.cmd run build.
Do not deploy production until preview-to-production identity and data cutover
is resolved. No SQL or function deployment is required for this patch.

## Verify with real test accounts
1. Sign in as an ordinary devotee: no Thal card, finance data or private Sabha.
2. Give a separate verified test user thal.view through your MFA-protected
   administrator account. Sign in as that user; verify Home, both offerings,
   tiffin handoff, and one-tap full schedule. Revoke access and refocus/reload.
3. Confirm Home -> Gallery -> Album -> Photo -> Back -> Album -> Back -> Gallery
   -> Back -> Home, with filters retained.
4. Confirm unsaved content edits warn before leaving and saved changes persist.
5. Check Gujarati, Hindi, English and both themes on phone and desktop.
6. Check the other existing modules and private notification offline unlock.

Known scope: frontend only; legacy routes remain supported and are not all
redesigned individually. Live staging accounts, actual media, and actual devices
still require the user's acceptance testing.
