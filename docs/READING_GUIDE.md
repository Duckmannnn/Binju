# Read Binju through one user action

Spend one session on one flow. Open the app alongside the files and follow an action from a tap to the database and back.

## Session 1 — navigation and state

Read `apps/mobile/src/app/_layout.tsx`, then `apps/mobile/src/app/index.tsx`. Find panel, viewer, draft and the gesture progress value. A panel is a tab. A draft is a photo being edited. Gesture progress changes the animated positions.

Run the app and move among the three tabs. Swipe upward from Capture. Open Calendar and Album in Journal.

Exercise — explain why switching tabs should retain a photo draft, and why opening another account must clear it. Find the account-change handler in CapturePanel.

## Session 2 — save one encounter

Read these files in order.

1. `apps/mobile/src/features/capture/CapturePanel.tsx` — find savePhoto and the Only me/Friends choice.
2. `apps/mobile/src/features/encounters/encounterService.ts` — follow prepareEncounter and savePreparedEncounter.
3. `apps/mobile/src/features/encounters/encounterRepository.ts` — find uploadEncounterImage, saveEncounterRows and setEncounterSharing.
4. `supabase/migrations/20261218000100_save_encounter.sql` — follow auth.uid(), both inserts and retry checks.

Try a private save, then inspect it in Journal Album. Share a different photo explicitly. The second account should see only the shared photo.

Exercise — describe what happens if image upload succeeds but the row request times out. Identify which IDs stay the same when you retry. Explain why image bytes are absent from the encounter row.

## Session 3 — read photos and protect them

Read `apps/mobile/src/features/friends/friendMomentsRepository.ts`, `mergeMoments.ts` and `MomentPager.tsx`. The repository retrieves records, the merge function orders two streams, and the pager renders one photo at a time.

Read the select policies in `supabase/migrations/20261218000000_private_journal.sql` and `20261218000300_friend_moments.sql`.

Exercise — explain why showing private photos in You does not grant friends permission. Then remove a share and refresh from another account. A cached image URL can survive briefly until expiry.

## Session 4 — accounts and chat

Read `apps/mobile/src/shared/supabase/client.ts`, then the account repository/service. Follow sign-in and persistence before changing recovery behavior.

For chat, read `apps/mobile/src/features/chat/Thread.tsx`, `chatRepository.ts` and `supabase/migrations/20261219000100_direct_messages.sql`. Trace the request ID through sending, a lost response and retry. The hosted chat migration is not confirmed applied.

Exercise — explain the difference between an HTTP request succeeding and a row being visible to the caller. Explain why the chat's recipient ID cannot grant access by itself.

## Verify a change

From `apps/mobile`, run the checks below.

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
```

Use `npm run format` when formatting needs correction. The SQL test instructions are in the mobile README. Run that test only against an empty disposable local database. It creates minimal Auth/Storage catalog fixtures and rolls back. It does not contact Supabase or prove native camera behavior.

After a UI change, repeat its exact flow on the phone. Record the device, account roles, action and visible result. A passing JavaScript export alone does not establish that native gestures or permissions work.
