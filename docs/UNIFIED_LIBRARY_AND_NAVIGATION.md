# Unified Library and navigation update — Heranj Satsang

## Changes

- One Library, with a universal search across bundled readings, published public Library entries and verified online reading references. No separate "Temple published" catalogue. Each category opens a selection list, and each reading opens individually.
- Clean Gujarati display titles for the original Nitya Niyam readings; remove filename extensions and underscores from display titles. Original content files, reading identifiers and words are unchanged. Reader whitespace is normalized only for presentation. Text size and line spacing are device-local preferences.
- Readers can bookmark bundled readings and access previously saved public published readings from Saved. Official external references are clearly marked and require internet access.
- Hide exact duplicate title-and-body-only readings in the current result page, not different versions or media.
- In-app Back returns to the logical parent, not the last unrelated main tab. Reuse browser history only if that entry matches the logical parent. Direct links have safe parents. The native browser/phone Back retains normal browser behavior.
- Gallery is for festival albums and videos. Daily Darshan remains in its dedicated section and Home; old Darshan gallery links redirect without deleting content. Panchang and Nirnay are discoverable on Calendar.
- All existing backend and permissions remain unchanged. No migrations, Edge Function deployments, database writes or new secrets required.

## Research and source policy

Patterns reviewed from publicly described Swaminarayan devotional apps: Kundaldham/Karelibaug Satsang (categories), BAPS Daily Satsang (daily date-based content), Bhuj Vachanamrut and Kundaldham Vachanamrut (reading comfort and bookmarks). These are functional ideas, not copies of their interfaces.

Official source page links checked 2027-01-01:
- Vadtal Mandir Vachanamrut: https://www.vadtalmandir.org/vachnamrut/vachnamrut_book/
- Kundaldham Shikshapatri: https://www.swaminarayanbhagwan.org/gu/sad-granth/shikshapatri
- Swaminarayan Vadtal Gadi scripture collection: https://www.svg.org/literature/scripture/
- Kundaldham Kirtan Sar: https://www.swaminarayanbhagwan.org/gu/sad-granth/kirtan-sar
- Kundaldham Kirtan Mala: https://www.swaminarayanbhagwan.org/gu/sad-granth/kirtan-mala/part-1
- Kundaldham Aadharanand Kirtanavali: https://www.swaminarayanbhagwan.org/gu/sad-granth/aadharanand-kirtanavali
- Kundaldham Shanti Path: https://www.swaminarayanbhagwan.org/gu/sad-granth/shanti-path

These are searchable publisher-attributed references, not full imported editions. No newly downloaded publications, copyrighted song lyrics, music, images, or invented Panchang/calendar information are included. Existing user-provided files remain unchanged. Before importing additional books or devotional recordings, confirm authorized edition/assets and review content with the temple. External pages are maintained by their publishers and may change.

## Apply on the Windows development checkout

Baseline: the locally applied Heranj Satsang, original Library restore and navigation releases (49 tests). First run git apply --check, then apply. Run lint, type-check, tests and build. Test locally before committing or updating GitHub Pages.
