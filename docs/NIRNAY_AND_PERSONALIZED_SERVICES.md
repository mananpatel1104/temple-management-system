# Heranj Satsang — Nirnay and personalized services
## Source and scope
Source: user-supplied Vadtal Nirnay 2026–2027, `Nirnay_2026_2027.pdf`, SHA-256
`450bac046ad4324622479d2067ceb681923eded4fe5ba3f14b44cc64ea72cc7e`.
The PDF contains 140 pages. All 384 rows on PDF pages 10–61 (19 March 2026
through 6 April 2027 inclusive; Vikram Samvat 2082–2083) were extracted from
the actual ruled tables. The date and weekday sequences were checked, the
27 nakshatra names normalized, and the legacy Gujarati embedded-font glyphs
mapped to Unicode. Printed tithi combinations and moon-sign change times are
retained rather than recalculated. Daily notes retain the printed Gujarati
language and use their own source PDF page number. Legacy-font notes may still
contain conversion/orthographic errors: a temple reviewer should compare them
with the supplied edition before publication. No translation of source notes
was invented. UI labels are English, Gujarati, Hindi.

The festival/vrat list uses the annual index on PDF pages 121–122 (101 indexed
dates), with five additional dated observances explicitly named in the daily
tables: Rath Yatra, Sharad Poonam, Mukutotsav Poonam (October), Makar Sankranti
punya kaal, Holika Dahan. It has 106 marked dates. The index is not a calculated
list of fasts from nominal tithis. Some days have multiple observances; index
tags identify the primary category. Daily notes show additional observances.
The static Choghadiya order uses the weekday day/night columns on PDF page 129.

No unsupported annual Nirnay date, horoscope, Hora or eclipse time is generated.
The separate Choghadiya tool calculates estimated solar times independently of the annual edition. No marriage/other muhurta
tables, lengthy religious instruction sections, temple-directory personal
contacts, advertisements, or publisher artwork were imported. The official
publisher link and existing temple-published calendar notes/documents/events
remain accessible. New annual editions require a new reviewed source dataset.

## UI
- Calendar is titled Nirnay. Daily Panchang is the selected date detail; the
  monthly date grid, observance list, local temple events and documents are
  separate entry points. Home uses the same date data, including while offline
  after the application shell has been cached.
- Choghadiya has a live period, countdown, next traditionally favorable slot,
  eight day intervals (sunrise to sunset) and eight night intervals (sunset to
  the following sunrise). The original weekday reference table is unchanged
  and accessible via a separate link.
- Default approximate coordinates for Heranj, Mahudha: 22.73699°N, 73.04103°E
  (BBNL village listing, not a surveyed temple pin: https://bbnl.nic.in/admnis/admin/showimg.aspx?ID=827#page=104). Ahmedabad or manually
  entered Indian-region coordinates can be selected; no GPS, API, tracking,
  or server-side location data. The date range is 2000–2099, Indian Standard
  Time, independent of the printed edition. Custom coordinates are held in
  page memory; no permission prompt. Calculations use the device clock.
- Solar equations follow NOAA/Meeus approach: apparent solar longitude,
  declination, equation of time, standard -0.833° solar center altitude;
  https://gml.noaa.gov/grad/solcalc/calcdetails.html . Local elevation, horizon
  and atmosphere are not modeled. Displayed times are rounded to minutes;
  countdown and transitions use unrounded intervals. Before sunrise, the
  live interval uses the preceding date’s night sequence.
- The favorable classification incorporates Vadtal Nirnay PDF p. 129
  weekday exceptions, applied to the sunrise-to-next-sunrise weekday. This
  is traditional guidance, not a guarantee or complete muhurta assessment.
  Compare important events with the printed source and local guidance.
- Solar tests compare Ahmedabad January and June 2027 with independent
  published sunrise/sunset values (within two minutes; https://www.timeanddate.com/sun/india/ahmadabad and https://udyogjyotish.com/en/panchang/ahmedabad/2027-06-21), verify each date of
  2027, date boundaries, and all seven printed weekday rules.
- Home Explore and More query the current bearer session, Thal summary,
  finance access, owner access and content permissions. No role flags are
  persisted in browser storage. A failed/denied request omits affected services;
  sign-out, offline state and identity changes hide the cards. A one-minute
  refresh and window focus re-check current grants. Existing server access
  enforcement remains unchanged.
- Home prioritizes the owner's primary services; the full management list is
  available on More and the Administrator Dashboard. Other accounts see the
  tools corresponding to their individual grants. The existing top-of-Home
  Thal offering and tiffin card remains for accounts with access.
- Thal managers have large Schedule / Family Directory / Roster / History
  cards and today's details; volunteers and linked families retain the full
  schedule directly. Money Manager has larger branching cards and balances.
  Back returns from subpages to the module, and from nested Nirnay sources to
  their logical parent. Private data stays on verified online routes.

## Review
1. Read tests/unit/nirnay.test.mjs. Run lint, type-check, unit tests, build.
2. Preview the verified-release frontend using the existing local .env.local.
   Check January 1, 3, 17, 19, 22; February 6; March 22; April 6 and the
   unavailability message for April 7. Compare Gujarati against source PDF.
3. Try English/Gujarati/Hindi, mobile, date changes, festivals, Choghadiya and Back.
4. As ordinary devotee, volunteer, finance editor and MFA-authenticated owner:
   check the Home/More cards, access revocation and direct-link denial; verify
   Thal replacement, finance transactions/report/history and content publishing
   still work. Use a safe account/test environment for writes.
5. No Supabase migration, secret, database reset or function deployment is
   required by this frontend-only patch. Keep existing production configuration.
   Do not publish until visual and temple source review are complete.

## Information-rich calendar cells
- The monthly grid now uses the printed Gujarati Paksha and Tithi (including
  combined tithis), the original indexed observance title, and a small generic
  icon by category. Long names wrap and clamp inside narrow mobile cells;
  the full title, notes, and local events are available on the selected date.
  The date number remains Gregorian. No publisher artwork or new annual data
  was copied. The supplied Nirnay dataset and Choghadiya model are unchanged.
- A monthly, public-only event/festival query displays published local
  records on their actual Gregorian date. Drafts, archived records and
  other modules are excluded. Pagination is checked and bounded; an error
  never erases the bundled Nirnay. Local events require a connection.
- A signed-in Supreme Administrator or an existing calendar.manage grantee
  sees Add event on this date. The existing content editor pre-fills that
  date and returns to the saved date. Authorization and publish checks stay
  on the existing server, and the standard edit/archive interface still
  applies. No new permissions, RPCs, storage or database migration.
- Test a narrow phone: the full seven-column grid remains visible, Jan 1
  shows વદ ૯, Jan 3 shows સફલા એકાદશી, Jan 17 shows શ્રીહરિ જયંતી,
  Jan 22 shows મુકુટોત્સવ પૂનમ. Select a date to read the full source.
  Test guest/authorized/denied accounts and add only intentional real
  records (the currently configured Supabase project may be production).
  No browser binary was available for automated visual verification.
