# Current architecture

## Runtime

Expo Router starts at `apps/mobile/src/app/_layout.tsx`. That layout installs the gesture root and stack. `index.tsx` owns the Journal, Capture and Friends tabs and the camera-to-photo gesture. `account.tsx` opens the account panel.

Capture is in the center. Swipe up to reveal photos and continue upward for older photos. All includes the viewer's private photos and accepted friends' shared photos. You filters to the viewer's photos. Journal contains Calendar and Album. Friends opens Chats, with invitations behind the plus button.

## Responsibilities

Screens render state and handle input. Services coordinate multi-step work. Repositories call Supabase. PostgreSQL grants, constraints and RLS enforce ownership and friendship. Storage policies separately enforce access to image objects. There is no Express proxy or custom password system.

The separation is pragmatic. Chat currently has a panel and a repository because its operations are small. Add another layer when there is an actual orchestration responsibility.

## Saving a photo

1. CapturePanel obtains a photo URI and collects label, animal kind and observation time. Only me is the default audience.
2. encounterService validates the input, resizes and converts the image, generates stable IDs and constructs the object path.
3. encounterRepository uploads the image to the private bucket, then calls save_private_encounter.
4. The database inserts encounter and media rows in one transaction under the caller's permissions. The image upload itself is outside that transaction.
5. The service requests a signed image URL before reporting a usable save. If the user chose Friends, it then updates visibility and checks the returned share timestamp.
6. Journal Album reloads rows and their signed image URLs.

A retry retains the attempt IDs in memory. An uncertain sharing result does not trigger another image upload. Force-closing during an upload can still leave an orphan object or lose an unsaved draft.

## Data

| Record | Meaning |
| --- | --- |
| profiles | Editable display name and permanent public username |
| encounters | Owner, animal label, kind, visibility and observation/save/share times |
| media | Image path, size, source and unverified evidence status |
| friendships | One ordered pair of users and a controlled relationship state |
| messages | Sender, recipient, request ID, body and server time |

Images live in Storage. The database stores paths and metadata. observed_at records the observation, created_at the save, and shared_at the share. The photo feed merges private saves ordered by created_at with shares ordered by shared_at. Each query uses the same time-and-ID cursor, then the app merges the results. The friend's private stream is never requested.

## Identity and permissions

Supabase Auth manages passwords and tokens. Native session persistence uses Expo SecureStore. The publishable key identifies the project and is safe to include in the app. User sessions plus database policies determine what a caller can do.

Private encounters and images are readable by their owner. Friends gain access only to selected shared encounters while the relationship is accepted. Already issued image URLs may remain usable until they expire. Public sharing and a discovery map are not implemented.

Chat identifies a conversation by its two participants rather than a separate conversations table. An ordered-pair index supports recent-message queries. A unique sender/request pair prevents duplicate retries. Reads and sends require accepted friendship. Blocking hides history from both sides. Realtime is not connected, so a refresh retrieves new messages.

## Boundaries still to improve

The main navigation and account panels are large. Split them by responsibility when changing those flows, with behavior checks before and after. Draft persistence, orphan-image cleanup, native recovery links, live chat migration application and full device testing remain outstanding. See STATUS.md for evidence and limits.
