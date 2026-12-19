# Binju mobile

This is the Expo React Native app for Binju. The original root browser prototype source has been removed. Existing browser data and the deployed Vercel site were not modified. See [the reading guide](../../docs/READING_GUIDE.md) and [current status](../../docs/STATUS.md).

## Run

```sh
npm install
npm start
```

To try it on a phone, install Expo Go, connect the phone and the computer running `npm start` to the same Wi-Fi, then scan the QR code printed by Expo. Android scans in Expo Go; iPhone scans with its Camera app and may require the same Expo account in Expo Go and the CLI. Keep the terminal running while testing. If the app cannot connect, check the network before assuming the app has crashed.

## Camera, sharing and Journal

Swipe up on the camera preview. The tab bar stays in place as the latest photo appears under your finger. A short pull cancels. The hint is plain text. With no photos, the camera stays open. Each pull checks for new shares, including when the initial list was empty. Swipe up for one older photo, down for a newer photo, or tap Capture to return to the camera. **All** includes your own photos (including **Only me**) and accepted friends’ shares. **You** includes your private and shared photos. Filter by **You** or a friend, or open **Friends → View photos** on an accepted friendship.

Take or import a photo, enter an animal, type and observation time, and choose **Only me** (default) or **Friends**. Upload uses a private bucket. The app saves the private encounter and media together and checks that it can obtain an image URL. Only an explicit Friends selection triggers a second write to share the saved encounter. The app checks the returned visibility and share timestamp. If the second response is lost, check the row in **Journal → Album** before retrying sharing. The photo does not need another upload.

**Journal** contains **Calendar** and **Album**. Saving opens Album. Each card offers **Share with friends** or **Make private again**. Imported photos remain unverified. Location is not connected.

## Account flow

Open the account screen from the profile icon. Put the Project URL and publishable key in `.env.local` using `.env.example`, then restart Expo. Create an account with a permanent `@username`, editable display name, email and password. Open the confirmation link in email, return from the temporary Binju website landing to the app, and sign in. Successful sign-in returns to Capture. Existing accounts that have no username can claim one once in Account; existing usernames are kept. The database, not only the screen, rejects later username changes. The native Auth session uses Expo SecureStore. Supabase Auth stores a one-way password hash; the app never sees a stored password. Do not put a service-role key or password in the app.

### Reset a forgotten password in Expo Go

From **Sign in**, tap **Forgot password?**, enter the account email, and request a reset email. The current Supabase Free project sends a default one-time **link**. In the email, long-press the **Reset password** button and copy its full link address **without opening it**. Paste that link into Binju, choose a new password, then sign out and sign back in to test it. Never send the link or password through chat. An unknown email gets the same generic response to avoid revealing accounts. The reset link is cleared from the app form after verification.

The app also accepts a six-digit recovery code through **I have a 6-digit code**, using Supabase's recovery OTP verification. The current project email does **not** contain that code. To make code entry usable, configure a custom SMTP sender or Send Email hook, change the Supabase Reset password template to include `{{ .Token }}` (sample: `../../supabase/email-templates/recovery-otp.html`), and set `EXPO_PUBLIC_RECOVERY_EMAIL_MODE=otp` in `.env.local`. Do not switch that flag before changing the email template. No email template or Supabase Auth setting was changed by this local work.

This copy/paste step is temporary while testing in Expo Go. The project's current Site URL points at the old Vercel prototype; tapping the link normally lands there and consumes the one-time token. A signed app build will need an exact allowlisted app redirect and native deep-link test before using one-tap recovery. No Supabase Auth settings or web prototype files were changed for this local flow.

## Friends preview and database gate

The Friends screen displays your permanent `@username`, then lets people find an exact username and send a request. The recipient can accept, decline or block. The sender can cancel; the blocker can unblock. Friendships do not grant access to private encounters or photos, and messages require the direct messages migration.

`../../supabase/migrations/20261218000200_friendships.sql` was applied to the Binju Supabase project through the dashboard SQL Editor on 18 December 2026. If the Friends screen still shows its earlier setup error, tap **Try again** or reopen the app. Choose a public username on each test account, then test with A, B and C: A sends B a request; B accepts; C cannot accept it or read the pair; A cannot forge B's answer; blocking hides the relation from the blocked account. This end-to-end test has not been run on a phone yet.

All five database migrations were applied through the Supabase SQL Editor. They have not been recorded in Supabase CLI migration history, so reconcile that history before using `supabase db push`. Sign-in, private upload/download, restart, and owner-only access still need a real-device check with at least two accounts. See `../../supabase/README.md` for the policy acceptance check.

## Friend moments

`../../supabase/migrations/20261218000300_friend_moments.sql` adds friend-only read policies for selected encounters, their media and private Storage objects, plus a server-stamped share time. Existing encounters remain private until their owner taps **Share with friends**. Shared encounters cannot contain coordinates. Private moments use the save time and shared moments use the share time. Observation time is shown separately. A friend photo URL expires after 60 seconds, though an already issued URL may still work briefly after unsharing or blocking. Before calling this feature complete, test with accounts A, B and C: A shares, B is an accepted friend and can view, C cannot read the row, media or object even with known IDs, and B loses new access after A makes the encounter private or blocks B.

## Try one save on Android

1. In this folder run `npm start`; scan its QR code with Expo Go on the same Wi-Fi. If an old Expo server is running, stop it first.
2. Sign in, take a photo of an animal (or choose one), enter its name and confirm the observation time. Tap **Save privately** once. Switching between tabs keeps the draft in memory while the app remains open.
3. The app opens **Journal → Album** only after the upload and database write succeed and a private photo URL can be issued. Confirm the photo actually appears there. You can edit its name and pet/zoo/wild type. Journal marks days with saved encounters. Close/reopen the app and check the album again. Sign into the same account on another phone and check it there too.
4. For a privacy check, sign into a second account and confirm the first account's encounter is absent. The stronger row-ID and object-path access checks are still required before calling the storage milestone complete.

If the app says it cannot confirm a save, keep the preview open and tap **Try saving again** after restoring network access. It reuses the same IDs to avoid duplicate rows. A force-close during an uncertain upload can leave a private orphan object; automatic cleanup is not implemented yet. Drafts are kept only in memory, so they do not survive a force-close before saving.

## Test the camera-to-feed transition

1. Keep B on Capture before A posts. Swipe up once with no shares and check that the camera stays in place after release.
2. With an accepted friendship, A takes a photo, chooses **Friends** and saves. B swipes up on the live preview without leaving Capture. Check that the new share appears. Check **Friends → View photos** too.
3. A saves another photo with **Only me**. B must not see this photo. Make the first photo private again, then swipe up from B’s camera and verify that it disappears.
4. Test on a phone. Web camera simulations cannot establish native behavior. For an isolated policy check, run `psql -X -d <empty-local-test-db> -f ../../supabase/tests/friend_moments.sql` with a local role allowed to create roles. The test emulates Auth and the Storage catalog, applies the repository migrations and rolls everything back. Never point it at a hosted project.

## Checks

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
```

The current screen enters through `src/app/index.tsx`. `CapturePanel.tsx` collects the observation, `encounterService.ts` prepares and coordinates the save, `encounterRepository.ts` talks to Supabase, and `EncounterFeed.tsx` loads the private album and calendar day.

## Direct chat

Friends opens Chats. Tap + to manage invitations. Tap a contact for messages or the photo icon for shared photos. Tap the conversation name for blocking. Refresh to receive new messages. There is no Realtime subscription yet.

The local migration `20261219000100_direct_messages.sql` adds the message table and inbox/history functions. It needs to be applied separately to a target project before chat works there. Threads use the pair of account IDs. Blocking hides both sides of the history until the pair are friends again. Retry retains a request ID while the draft stays open. Closing a thread discards unsent text. The isolated SQL test also checks access and pagination for messages.
