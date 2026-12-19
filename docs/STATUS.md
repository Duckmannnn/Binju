# Status and next work

This is a source review checkpoint dated 19 December 2026. Hosted configuration must be checked before changing it.

## Evidence

| Area | Evidence | Remaining check |
| --- | --- | --- |
| Camera, Journal and photo feed | User tested the phone UI and confirmed friend photos were visible | Full native lifecycle, permissions and offline matrix |
| Own private photos in feed | Chrome with mocked responses, ordering tests and local PostgreSQL access tests passed | Retest the latest change on a phone |
| Sharing and blocking | Actual repository migrations passed local PostgreSQL A/B/C identity tests | Full hosted row and Storage-object tests across accounts |
| Chats | Mocked browser send/history flow and local SQL access, retry and pagination tests passed | Apply hosted chat migration after review, then test two devices and a third account |
| Build checks | Lint, typecheck, formatting, unit checks and Android JavaScript exports passed in prior work | Installed APK testing and release signing |

The local PostgreSQL test emulates Supabase Auth identity and the Storage object catalog. It does not run the Supabase Storage HTTP service. Browser tests use simulated data. These are separate from live end-to-end verification.

## Recommended next session

1. Read one save flow using READING_GUIDE.md.
2. Retest private and shared photos on two accounts, including closing and reopening the app.
3. Review the chat migration and current remote migration state before applying it. Existing migrations were applied manually in earlier work. Do not blindly push all migrations again.
4. Test durable messages across devices before adding Realtime.
5. Test upload interruption, retry, draft loss and orphan cleanup before preparing an internal APK.

AI identification, verified sightings, maps, taxonomy and GoPro support remain future work. Photos are still unverified.

## Legacy website and data

The six root prototype files were deleted at the user's request. The previously deployed Vercel site was not removed or redeployed. Removing local files does not clear localStorage on that origin.

Earlier browser data used the keys binju-encounters, binju-friends and binju-messages. It has not been migrated into Supabase. Preserve that browser profile and export its data before retiring the hosted prototype. No data-clearing operation was performed during this cleanup.

Earlier setup records say Supabase email confirmation redirects to https://binju-ten.vercel.app/. Verify that setting and replace it with a tested mobile redirect before retiring the site. Password recovery still has a temporary copy-link path for Expo Go. The OTP email template is a proposed asset and does not demonstrate that OTP delivery is configured.

## Historical files

Older planning documents are kept in docs/archive with a superseded banner. They preserve product ideas but contain outdated implementation claims. Read the root README and current docs first. The root binju-mobile-preview.zip is an old snapshot and is ignored as a generated artifact. It is not the current application source.
