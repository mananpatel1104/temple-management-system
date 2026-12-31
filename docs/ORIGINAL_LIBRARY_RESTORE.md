# Restore original devotional readings

The verified production cutover redirected both `/library` and `/library/:categoryId`
to a new, database-managed devotional catalogue. That inadvertently hid the
previously supplied Gujarati texts. The contents were never deleted.

Restore public read-only access to the four existing categories: Aarti (1), Ram
Krishna Govind (1), Nitya Niyam (6), Janmangal (2). The original content files
are unchanged. The reader works without a network after the app shell is cached.
The existing Gujarati devotional text stays Gujarati; surrounding UI follows the
selected language. The Home Aarti tile opens the original reading directly.
The bottom Library tab keeps the current public catalogue, shows original
reading shortcuts first, and labels uploaded content separately. On old category
URLs that have no built-in text, redirect to the corresponding current published
catalogue or calendar. Do not populate missing items with invented content.

No Supabase changes, data migration, secret changes, old private API restoration,
or production deployment are part of this patch. It follows the Heranj Satsang
name and voice update. Existing verified guest/private role tests must continue
to pass. Run lint, type-check, test and build. Manually verify all four reads and
an empty/current online catalogue, safe Back, and browsing without login.
