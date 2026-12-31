# Phase 2A follow-up — Thal offerings and tiffin handoff

Apply after the original Phase 2A patch and migration 0015; it is not a replacement for the base patch.

## Corrected behavior
- Permanent day-of-month assignments (1–31) still repeat in every month containing those dates. Changes are effective today and preserve preceding dated assignments and contact versions.
- Earlier dates in the initial setup month appear as a clearly marked **planned roster only** when the first assignment was saved later in that month. This is a display fallback, never a historical attendance/actual record, and never a source for actual tiffin handoff. Later explicit unassignments are not overwritten. The month header shows its year; previous/next buttons handle December-to-January rollover.
- The same family normally supplies both offerings. A one-date replacement can cover morning, evening, or both, for today and future dates up to 366 days (not past dates). It never changes the next day's assignment or the same date next month. Clear only the selected offering(s). The person/family name and optional phone are independent of membership.
- Today’s morning tiffin transfer: yesterday evening's recorded responsible family → today's morning responsible family. Today’s evening: today's morning → today's evening. If no historical assignment or record exists, the collection is unknown; confirm the family. The planned-only fallback never counts as actual. A known identical original family ID indicates no handoff is needed.
- If yesterday has no assigned family and one or both offerings are unrecorded, a manager can record just the missing offering(s). Yesterday is not retroactively fabricated, and recorded entries are not editable from replacement controls. The roster remains unchanged.
- Original verified identity, manager/participant access boundaries, fresh Supreme Administrator MFA for linking, read-only volunteer grants and private online-only data behavior remain intact.
- Migration 0016 adds one private RLS table with date + offering key. It copies existing whole-day overrides to morning AND evening without deleting the old records, adds an optional offering to change history, and updates the existing service-role-only RPC. No deletes or changes to original roster/family records. The updated frontend fails closed until the backend returns the new shape. Do not use the old frontend between migration and Edge deployment.
- This implementation assumes today and future dates are allowed; a replacement is for the selected date alone. Scheduled notifications remain pending.

## Apply locally
Stop the Vite server. Use the patch on top of your existing Phase 2A work, even if it is not yet committed. Do not discard any local changes.
```powershell
git apply --check "$HOME\Downloads\Temple_Thal_Followup\Temple_Thal_Followup.patch"
git apply "$HOME\Downloads\Temple_Thal_Followup\Temple_Thal_Followup.patch"
npm.cmd run lint
npm.cmd run type-check
npm.cmd test
npm.cmd run build
```
Expect 30 unit tests. If the patch check fails, stop and share the error.

## Staging only (after local checks)
1. Confirm heranj-temple-testing, rpscdcxrlamhnnxeqpds. Run 0016 once in SQL Editor, then run the included read-only verification SQL before any new Thal writes. 7 private RLS tables, zero client/service direct table access, zero client RPC execution, 1 backend RPC; two copied meal rows per legacy override with zero missing/unmatched copies.
2. Redeploy only Thal with the same earlier command:
```powershell
npx.cmd supabase@latest functions deploy thal --use-api --remote=rpscdcxrlamhnnxeqpds
npx.cmd supabase@latest functions list --remote=rpscdcxrlamhnnxeqpds
```
3. Restart using the existing staging environment variables and testing anon public key. Test only fake records. No change to the original live project.
4. Set a new initial fixed date earlier in the current month; it appears as planned only. For Dec 2026, pick Jan 2027 with Next month and verify the same day (e.g. 29). Check Feb 2027 has no 29/31, then March retains them. Test existing earlier recorded family and history are not replaced by the planned list.
5. On today or a future assigned date, set Morning only: evening remains the assigned family. Set Evening only: morning remains unchanged. Set Both, then remove just one. Verify the next day and next month's fixed schedule are unchanged.
6. Check today's morning handoff uses yesterday evening; today's evening uses today's morning. If yesterday is missing, explicitly record the missing evening using the manager form. Check the history shows the offering. Confirm an ordinary user cannot see contacts; read-only volunteer cannot edit; a linked verified participant can edit only their assigned dates. Offline clears private content.
7. Commit the original and follow-up Phase 2A patches only after successful live staging checks. Do not push to production yet.

## Validation performed
Type-check, lint, production build, 30 unit tests (real Edge boundary with mocked Auth/RPC; SQL structural assertions and actual frontend helper execution). Browser smoke with synthetic API exercises initial month, December/January, February, one or both offerings, selective clear, both tiffin handoffs, manager/participant/volunteer authorization UI and offline clearing. The actual PostgreSQL migration and real Supabase round trip still require the staging steps above.
