> Historical document. Superseded by the root README and docs/ARCHITECTURE.md. Descriptions and instructions below may no longer apply.

# Binju: product and engineering analysis

This document separates the current prototype, the intended product, and the implementation plan. It is based on `PRODUCT_VISION.md`, the existing HTML/CSS/JavaScript, `ARCHITECTURE_PROPOSAL.md`, and the Subscription Tracker API. Decisions below are proposals until the corresponding code and two-device checks pass. Its narrower first release deliberately supersedes the all-at-once first build in `ARCHITECTURE_PROPOSAL.md`.

## 1. Product in one sentence

Binju is a calm, camera-first field journal for real encounters with animals: capture a moment, keep it in a collection, and eventually discover and share sightings responsibly.

The feeling matters: warm, rustic, nostalgic, and light. The center is Capture; a downward swipe reveals the album; Journal is to the left and friends/chat to the right. Locket informs the speed and gesture, but Binju's data model is an *encounter at a time and place*, not a photo message.

## 2. What exists today

| Area | Current implementation | Missing for a real app |
| --- | --- | --- |
| Interface | Responsive static web prototype on Vercel | Native screens, accessibility and device testing |
| Camera | Browser `getUserMedia`, file picker, JPEG data URL | Native camera/picker flow, permission and lifecycle handling |
| Encounter | Name/type/time/photo in one `localStorage` record | Account ownership, durable media, upload recovery, visibility |
| Album/calendar | Render from the same browser's records | Cross-device queries, pagination, date/timezone rules |
| Friends/chat | Typed local names and local messages | Identity, invitations, authorization, durable delivery, realtime |
| Map/AI/verification/GoPro | Product ideas | Designs, evidence rules, experiments, device testing |
| Deployment | Manual folder upload to Vercel | Source-controlled mobile builds and release checks |

Do not present the web prototype as a native or connected beta. Its existing `localStorage` data may matter to a user: a future migration or export must be explicit and should not silently erase it.

## 3. Product decisions and scope

### Release A: private encounter journal

Sign in; take or choose a photo; enter a label and pet/zoo/wild type; save; see it in an album and calendar on the same account on another device. The default visibility is private. A chosen gallery photo is marked as imported/unverified; an in-app capture is marked as captured in-app. Neither label alone proves that the animal was encountered at the claimed location. An old imported photo may be a private memory but cannot create a verified discovery sighting or verified collection progress.

### Release B: trusted sharing

Find a person by handle; send, accept, reject, or block a request; share an encounter with accepted friends; exchange persistent one-to-one messages. A local name chip is not a friendship. Durable message history comes before realtime delivery. Both users must see consistent state after restarting the app.

### Release C: discovery

Personal map first, then friends/public map with explicit visibility, coarse location, observation time, filters and abuse/reporting controls. A map pin means an animal **was seen**, not that it is still there. Public location for homes and sensitive wildlife needs deliberate reduction or omission.

### Experiments after the core works

Species suggestions with user correction; individual-animal cards; taxonomy view; GoPro media import; direct GoPro pairing; the proposed two-minute evidence experiment. Do not label an observation verified until a documented process has been tested. Old photos can be shown as imported/unverified content but should not silently count as verified map sightings.

### Screen and interaction breakdown

| Area | First working behavior | Later behavior |
| --- | --- | --- |
| Capture (center) | Permission prompt, camera/picker, preview, retake, label, type, optional location, save/error state | Species suggestion, companion GoPro media, separate evidence |
| Album (swipe down) | Own encounters by date with detail and source badge | Species grouping, individual cards, offline queue |
| Journal (left) | Calendar days with encounter counts and detail links | Taxonomy/family tree and places worth visiting |
| Friends/chat (right) | Honest empty state until real accounts and messaging exist | Handle search, friend requests, conversation list and messages |
| Map | Own dated, optional-location sightings after encounter storage works | Friends/public filters, save a place, directions, contact poster |

For the save flow, the UI should expose these distinct outcomes: permission denied, image captured but not uploaded, uploading, metadata saved, and recoverable failure. A successful toast only appears after both object and database record are usable. Deleting an encounter must address its media object as well as its row. These rules prevent a plausible-looking screen from hiding incomplete data.

## 4. Technical decision

Build `apps/mobile` with Expo React Native, TypeScript and Expo Router. Keep the current root web prototype as a design reference until a deliberate web migration. Use Supabase PostgreSQL for structured records, Auth for identity, private Storage for images, and Realtime when durable chat is ready. Put SQL migrations and RLS policies in version control. Add a trusted function for operations whose rules cannot be safely expressed as one direct client operation.

This choice uses the owner's React background and the useful structure learned in Subscription Tracker without requiring a second server deployment for the first loop. Subscription Tracker already demonstrates routes, controllers, Mongoose models, JWT middleware and owner filtering. Binju's new lessons are relational schema, migrations, database-enforced authorization, file consistency, native delivery and multi-user tests.

PostgreSQL fits the relationships among users, encounters, media, friendships and messages. Store image bytes in object storage; database rows hold metadata and object paths. A custom Express API remains an option when a concrete operation needs its own server boundary. Do not build a CRUD proxy merely to reproduce the database API.

## 5. Code organization

```text
apps/mobile/src/app/                 navigation and screen entry points
apps/mobile/src/features/capture/    camera, picker, permission, preview
apps/mobile/src/features/encounters/ UI, validation, service, repository, types
apps/mobile/src/features/journal/    calendar and album queries
apps/mobile/src/features/friends/    request and relationship state
apps/mobile/src/features/chat/       durable messages and subscriptions
apps/mobile/src/shared/              design tokens, common UI, API client, errors
supabase/migrations/                 tables, constraints, indexes, RLS, Storage policies
supabase/functions/                  trusted multi-step operations when justified
docs/                                product decisions and release notes
```

Navigation files should stay small. A screen calls a feature service; the service handles a use case and failure states; a repository owns external calls. Authorization is enforced by database/Storage policies and verified with adversarial tests. Generate TypeScript types from the schema. Prefer one module per domain over splitting every tiny action into a new service.

## 6. Core data model

| Entity | Important fields or rules |
| --- | --- |
| Profile | Auth user ID, unique normalized handle, display name, optional avatar |
| Encounter | ID, owner ID, label, type, observed time, created time, visibility, status, optional location/precision |
| Media | Encounter ID, object path, media role, source, MIME/type, size, capture time when known |
| Relationship | Two user IDs and a well-defined pending/accepted/rejected/blocked transition; decide one canonical representation before coding |
| Conversation | Membership and creation time; for first release, one-to-one between accepted friends |
| Message | Conversation ID, sender ID, body, created time, stable client request ID for retry/deduplication |

An encounter's `observed_at` describes the sighting and `created_at` describes the upload. Keep them separate. Store an explicit `evidence_status` or equivalent only after deciding what evidence actually proves; for the first release, all observations are unverified. Never infer a verified status from an in-app camera source alone. Keep relationship transitions in one canonical table or a carefully constrained pair of tables, and define how block overrides prior friendship and chat access. For one-to-one chat, use stable participant ordering or a unique conversation key so two simultaneous invitations cannot create duplicate threads.

Write constraints for invalid states and indexes based on real queries: `encounters(owner_id, observed_at)`, `messages(conversation_id, created_at)` are likely early candidates. Albums and chat use cursor pagination. Large numbers of images affect object storage and bandwidth before PostgreSQL row count becomes the main problem.

## 7. Security and data handling

- Use managed Auth access/refresh tokens. Store native session material in protected device storage. A cookie is a web transport mechanism; do not copy browser cookie code into native screens.
- Never bundle a service-role key or signing secret in the mobile app. The publishable key is public; RLS must guard every client-accessible table. Private Storage needs matching object policies.
- Test account A, accepted friend B, and stranger C against reads and writes. Test guessed IDs and forged owner IDs, not only happy paths.
- Ask camera/location permission at the moment of use. Location is optional. Preserve source and evidence fields honestly; scrub or control location metadata in shared images.
- Define upload states and retry behavior. An interrupted upload must not create an apparently complete encounter or leave inaccessible files without a cleanup path.
- Before public sharing, add block/report and a moderation path. Logs should contain request IDs and errors, not tokens, private photos, or precise locations.

## 8. Build and release sequence

| Phase | Small deliverable | Required proof |
| --- | --- | --- |
| 0. Baseline | Record current behavior, create Expo app and basic quality scripts | Clean checkout installs, typechecks, and opens on Android/iPhone dev environments |
| 1. Native shell | Capture center, Journal left, Chat right, album gesture, reusable design tokens | Navigation and camera/picker behavior on real devices; no claim of online chat |
| 2. Identity/data | Auth, profiles, encounter schema, migrations, RLS | Two accounts cannot read or overwrite one another's private rows |
| 3. Private encounter | Upload photo, save metadata, reopen album/calendar across devices | Same account sees it on two devices; failed upload recovers cleanly |
| 4. Friendship | Search handle, send/accept/reject/block, friends visibility | Forged acceptance and non-friend reads fail |
| 5. Chat | Persistent history, pagination, retry/deduplication, then realtime | Two devices show one ordered history after restart; stranger denied |
| 6. Map | Personal sightings, then permissioned shared sightings | Time and approximate location clear; private coordinates hidden |
| 7. Release | CI, internal builds, logs, staged migration procedure | Installable Android APK and reproducible database; iOS path documented |

Do not start every phase at once. Complete one vertical slice with UI, persistence, authorization, error handling and an acceptance check before expanding scope.

## 9. Deployment reality

Vercel serves the current web prototype. It does not turn HTML/JavaScript into an installable native app. Expo development builds are used for serious Android/iOS integration work; internal Android APKs can be installed directly. A signed iPhone development/ad hoc build requires Apple Developer credentials. Expo Go can help early iPhone exploration, with its native-module limits. Store publication has separate account fees and review processes. Track development, preview and production configuration separately. Run checks on pull requests and apply database migrations deliberately.

## 10. What to learn while building

1. Expo navigation, component state and camera lifecycle while porting the shell.
2. PostgreSQL relationships, constraints and migrations while building encounters.
3. Tokens, RLS and private Storage while building account ownership and media.
4. State transitions, transactions and message idempotency while building social flows.
5. Pagination, indexes, query plans and basic monitoring after real queries exist. Distributed data tools are unnecessary until measured load justifies them.

### Practical study path, tied to commits

| While building | Learn by tracing | Small exercise |
| --- | --- | --- |
| Native capture | Component state, permissions, lifecycle | Trace one camera denial and one successful preview |
| First migration | Primary/foreign keys, constraints, transactions | Draw how a photo connects to its owner and encounter |
| First private save | Access/refresh token, RLS, Storage policy | Sign in as B and try to read A's guessed row and object path |
| Friends | State machine and authorization | Try to accept somebody else's request or bypass a block |
| Chat | Idempotency, ordering, pagination | Retry the same send twice and confirm one stored message |
| Scale check | Indexes and query plans | Generate realistic rows, run the album query, compare its plan |

When syntax is unfamiliar, look it up at the point of use. The learning target is the route from user action to trusted stored data and back, including failure and permission boundaries. "Big data" tools are a response to measured load, not a prerequisite for a reliable first app.

## 11. Open product choices with working defaults

- **First release:** private encounter journal; friends and chat form the next release. This keeps the first cross-device loop testable.
- **Imported photos:** allowed in the private journal with an explicit source label; no automatic verification.
- **Location:** optional and private by default; public precision is deliberately coarse.
- **Species:** free-text label first; taxonomy and AI suggestions later.
- **Platforms:** Android installable build first within the free-first constraint; iPhone tested with Expo Go until signing is available.

These defaults can change after observing a working slice, without changing the app's core identity.

## References

- [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/), [internal distribution](https://docs.expo.dev/build/internal-distribution/)
- [Supabase with Expo](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native), [migrations](https://supabase.com/docs/guides/local-development/cli-workflows), [Storage policies](https://supabase.com/docs/guides/storage/security/access-control)
- [Expo native token storage](https://docs.expo.dev/guides/authentication/), [OWASP mobile security](https://mas.owasp.org/MASVS/02-Frontispiece/)
