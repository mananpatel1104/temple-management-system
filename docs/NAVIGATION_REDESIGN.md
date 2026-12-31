# Heranj Satsang — selection-first navigation

Apply after the Heranj Satsang rebrand and original library restoration. This
is a frontend-only update. No database changes, permissions, notification
schedules, credentials, content migrations or intro assets are included.

- Library: compact category grid, item title list, individual Gujarati reader;
  text size controls, original content available offline. All ten existing
  supplied reading files are unchanged. Home Aarti opens its single reading.
- Temple-published library: choose a category (or all published readings), then
  choose a title. The existing public text offline-save feature is retained.
- Daily Darshan: choose a published date, then a photo. Gallery albums retain
  thumbnail/photo detail, with videos selected individually.
- Calendar, public and private Sabha, announcements and temple information:
  concise records first, details on selection. Private Sabha selected record
  IDs are kept in volatile component state, not URLs or local storage.
- Money Manager: overview shows balance and separate Transactions, History and
  Reports sections. Existing ledger, forms, negative balance prevention,
  private receipts and reports remain in their respective sections.
- Admin content management: permission-filtered module tiles. The existing
  Supreme Administrator dashboard and backend checks are unchanged.
- Back uses the existing in-app stack, with safe parent fallbacks for deep links.
  Public filters remain on Back from detail. Private record selections cannot
  be recovered from a shared link or a reload; select again if necessary.
- The permission-gated Today’s Thal card stays directly visible on Home.

Review the English, Gujarati and Hindi layouts on a phone, verify reader
font-size buttons, check Back at each level, and repeat the finance, Thal,
admin, offline-reader and notification tests before deploying.
