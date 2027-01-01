# External UI patch review and compatible follow-up
The supplied heranj_ui_fixes.patch modifies five frontend files. It targets the previous Nirnay release, not the later compact Thal/audit/Home refinement: its TempleHome context does not apply to the latest refinement. A normal git apply without --reject must not be forced.

## Review
- Accept the same-month public-calendar refresh improvement with an explicit loading indicator and clearing cached results when offline. Failed refreshes still show the existing retry control; no private data or auth changes.
- Accept compact three-column calendar navigation on phones, retaining text wrapping and a usable minimum height.
- Adapt the click-to-detail behavior: perform the scroll after React Router updates the selected date and the navigation effects run; only on stacked layouts and respecting reduced motion. Direct-entry URLs, Back and existing date selection history remain intact.
- Adapt the compact Choghadiya time range: previous-night, following-day, year-boundary and minute-rounding dates remain correctly labelled. Solar calculations, weekday sequence and active-period timing are not changed.
- Reject hiding the festival/event name inside phone calendar cells. The user specifically requested that text inside each cell. Existing text, icon and full date detail remain unchanged.
- Reject the obsolete TempleHome patch. The newer refinement already removes duplicated cards from Home; Temple Info and Aarti remain available via More. No changes to Thal, finance, manager authorization, Supabase or the login system.
- This follow-up modifies only the calendar frontend and tests. It adds no dependencies, Edge functions or migrations. The earlier refinement still needs migration 0020 and the two Edge updates after a verified backup.

## Apply
From a local copy that already includes the Heranj_Usability_Refinement patch, stop Vite with Ctrl+C first. Do not use git reset, --reject, or repeatedly apply a patch. If the original external patch succeeded, first stop and inspect the actual git status and reverse-check it; it may be a different baseline. The revised patch is a separate increment and must not be applied over conflicting changes.
```powershell
cd "$HOME\temple-management-system-deploy"
git status --short
Test-Path supabase/migrations/0020_usability_and_audit_names.sql
git apply --check "$HOME\Downloads\Heranj_Reviewed_UI_Fixes.patch"
```
The Test-Path result must be True, and the patch check must succeed with no error. Then:
```powershell
git apply "$HOME\Downloads\Heranj_Reviewed_UI_Fixes.patch"
npm.cmd run lint
npm.cmd run type-check
npm.cmd test
npm.cmd run build
```
Expect 72 unit tests. Test on a real phone/desktop before publishing: tap a calendar date, verify it scrolls to correct detail, Back returns to parent, festival and local event titles remain inside cells, and live night Choghadiya labels span the correct dates. Check focus refresh and offline behavior. Browser validation was unavailable in the build environment; no production data or deployment has been changed.
