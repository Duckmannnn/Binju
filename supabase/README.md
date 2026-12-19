# Binju Supabase setup

The first four migrations were applied on 18 December 2026 to Supabase project `aoqanbdxfnfwtsilnifk` through the dashboard SQL Editor. They provided the private journal, friendships, and opt-in friend moments. The fifth migration, `20261219000000_fixed_usernames.sql`, was applied on 18 December 2026. Post-application SQL checks confirmed both username triggers, removed the client's username update privilege, retained its display-name update privilege, and confirmed the one-time claim RPC is restricted to authenticated users. These are schema/policy checks, **not** a completed A/B/C access test or a tested signup on a phone. SQL Editor does not record these files in Supabase CLI migration history; repair that history before using `supabase db push`, so the migrations are not run twice.

## Create the project

1. Keep the database password in a password manager; never put it in the app or chat.
2. Email confirmation remains enabled. Supabase Auth manages account passwords and access/refresh tokens. The Free project uses Supabase's default confirmation **link** email; editing it into an in-app code requires custom SMTP or a paid plan. The Site URL was set to `https://binju-ten.vercel.app/` on 18 December 2026 as a temporary landing after confirmation. The user then returns to the mobile app and signs in. Replace this temporary redirect with an app-specific flow before release.
   The same Free project uses the default password recovery link. The Expo Go app currently asks the user to copy that one-time link into its reset screen before opening it. This keeps the recovery token inside the app and avoids broad development redirect wildcards. A future signed build needs an exact app redirect URL on Supabase's allow list and a tested deep-link route.
   The app also has a code entry path (`verifyOtp` with `type: 'recovery'`). To make the email deliver a code, configure custom SMTP or a Send Email hook and set the Reset password email template to include `{{ .Token }}`. A sample is in `email-templates/recovery-otp.html`. New Supabase Free projects cannot edit the default template while using the built-in sender. Only after the delivered email contains a code should `EXPO_PUBLIC_RECOVERY_EMAIL_MODE=otp` be set locally.
3. From the dashboard's **Connect** panel, copy the Project URL and **publishable** key into `apps/mobile/.env.local` using `apps/mobile/.env.example`. Never use a secret or service-role key in the app.
4. Keep future schema changes in numbered SQL migrations. Once the Supabase CLI is linked to this project, run `supabase migration repair --status applied 20261218000000 --remote`, `supabase migration repair --status applied 20261218000100 --remote`, `supabase migration repair --status applied 20261218000200 --remote`, `supabase migration repair --status applied 20261218000300 --remote`, and `supabase migration repair --status applied 20261219000000 --remote`, then `supabase migration list --remote`. This records the SQL Editor migrations without running them again. Do not run a remote database reset against a project containing user data.

## Access model

- Profiles remain owner-only. Encounters and media allow their owner plus accepted friends for explicitly shared encounters. Public access is not implemented. See the friend moments policies below.
- `observed_at` is when the animal was seen; `created_at` is when its row was saved. Imported photos and camera photos remain unverified.
- The `encounter-images` bucket is private. The first path segment is the owner UUID. Storage policy checks that segment on upload and download.
- The database stores the object path and image metadata, never image bytes or base64.
- `save_private_encounter` inserts an encounter and its media row in one database transaction after the object upload. It runs with the caller's RLS rights and derives the owner from `auth.uid()`. Retrying the same IDs with the same data returns the same encounter; a mismatched retry is rejected.

## Acceptance check before calling this live

Create two real test accounts, A and B. A inserts its own profile and encounter and uploads an image. Verify A can read them after signing out and back in. As B, try to select and update A's encounter by its known UUID, insert a row with `owner_id = A`, insert media attached to A's encounter, and download A's known object path. Each must be denied or return zero rows. Repeat a profile read and edit by ID. Inspect A's data afterwards: a successful HTTP response with zero affected rows does not prove that B changed anything.

The mobile service now uploads before calling the save function, checks an uncertain response, and removes an uploaded object when it can confirm the row was not saved. If the app is force-closed or offline before that confirmation, an orphan object can remain; automatic cleanup is pending. The album queries are paginated by owner and observation time. Two-account and real-device checks still determine whether this flow can be called complete.

## Friendship migration

`migrations/20261218000200_friendships.sql` adds a unique optional public username and a single relationship row per unordered user pair. Email and private profile rows remain owner-only. Public RPC wrappers call narrowly scoped functions in a non-exposed `private` schema; do not add `private` to the Data API exposed schemas. Clients can select only their own relationship rows and cannot write them directly. A blocked account cannot read the blocked row. The mutation function checks the caller and transition for send, accept, decline, cancel, block, and unblock. Reconcile **all five** migrations in CLI history before a future `supabase db push`. Run an A/B/C access test before calling friendship complete.

## Permanent usernames

`migrations/20261219000000_fixed_usernames.sql` copies the username and display name supplied at signup into `profiles` through an Auth insert trigger. A unique constraint rejects duplicate usernames. Auth metadata is only signup input: it is user-editable and never an authorization source. Client grants no longer allow editing `profiles.public_username`; a second trigger rejects changes to any non-null username. An older account with no username can call `claim_public_username` once. The function derives the caller from `auth.uid()` so one account cannot claim a username for another. Display names remain editable. Test new signup, duplicate usernames, one-time claim, a direct update attempt, and display-name editing with actual accounts before calling the flow complete.

## Friend moments migration

`migrations/20261218000300_friend_moments.sql` was applied through the SQL Editor. It keeps encounters private by default and lets the owner opt a single encounter into `friends` visibility. Accepted, unblocked friends can read that encounter and its media and request a signed URL for its private Storage object. Every friend read policy explicitly checks accepted friendship and shared visibility. A database constraint prevents sharing precise coordinates; a trigger sets `shared_at` only on a transition to friends. The client uses 60-second signed URLs, so a previously issued URL may remain valid briefly after unsharing or blocking. Test row, media and object access with A/B/C before treating the feature as complete.

## Direct messages

The sixth migration, `migrations/20261219000100_direct_messages.sql`, is prepared locally. Its hosted application has not been confirmed. It adds durable messages and inbox/history functions, an ordered-pair index and a unique sender/request key. Reads and sends require an accepted friendship. The local test in `tests/friend_moments.sql` covers all six migrations, including three identities, chat pagination and blocked access. It emulates Auth and the Storage catalog and does not verify hosted Storage downloads. Review the actual remote state before applying this migration.
