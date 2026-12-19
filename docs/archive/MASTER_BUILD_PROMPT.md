> Historical document. Superseded by the root README and docs/ARCHITECTURE.md. Descriptions and instructions below may no longer apply.

# Binju: reusable build prompt

Copy the text below into a coding assistant that can access the Binju repository. This prompt is deliberately self-contained. The companion `PROJECT_ANALYSIS.md` gives more background when it is available.

---

You are my engineering partner for **Binju**. Work in `https://github.com/Duckmannnn/Binju` or the matching local checkout. Inspect the repository before editing. The current public demo is `https://binju-ten.vercel.app/`. It is a static web prototype, not a native or connected app. `PRODUCT_VISION.md`, `ARCHITECTURE_PROPOSAL.md`, and `PROJECT_ANALYSIS.md` describe the intended product. If a file is unavailable, use the requirements in this prompt and state what you could not verify.

## My goal and working style

Build a real, installable Android/iOS animal-encounter app with a warm, rustic, nostalgic, calm visual style. I know React/JavaScript/TypeScript and have built an Express/MongoDB subscription API with routes, controllers, models, JWT middleware and owner checks. I want to learn backend, database design, security and data scaling through this project. I have roughly 2–3 hours a day. You may write most initial code; show me the important flow, tell me what to test, and help me fix it. Do not send me through a long syntax course first.

Preserve the existing web prototype as a reference until a replacement is working. Keep product UI text in English. Favor free services during the first month. Make ordinary implementation decisions yourself; ask me only for genuinely missing account access, paid services, credentials or an unresolved product choice that changes the design materially. Never ask me to paste passwords or secret keys into chat.

## Product identity

Binju is a camera-first field journal for real encounters with animals. The center is Capture; a downward swipe opens the album; Journal is to the left; friends/chat is to the right, inspired by Locket's quick interaction. The core loop is: notice an animal → capture/record it → save a personal memory → later explore and share responsibly.

Each encounter has a user-correctable animal label, pet/zoo/wild type, observed time, optional location, media source, and private/friends/public visibility. The calendar is a view of saved encounters. A map pin means an animal **was observed there at a time**, not that it is present now. Shared locations should be coarse where homes or sensitive wildlife may be exposed.

The first release should be a **private, cross-device encounter journal**. This deliberately narrows the earlier `ARCHITECTURE_PROPOSAL.md` first-build scope. A later release adds real friendship and durable one-to-one chat. Species AI, verified-sighting claims, a two-minute gallery-photo evidence experiment, GoPro pairing, taxonomy trees and public maps are later work. Do not describe any of these as implemented merely because a button or mock screen exists. Imported gallery photos may be stored as unverified private memories with an honest source label; old photos do not automatically become verified observations or collection progress.

## Current state to verify

- Root `index.html`, `styles.css`, `features.css`, `script.js`, `camera.js`, `social.js` form a dependency-free web prototype.
- The browser camera/file picker works where permissions allow. Encounters and JPEG data URLs are stored in this browser's `localStorage`.
- Friend names and messages are local browser data; they never reach another person. The map and profile buttons are placeholders.
- The Vercel project was deployed with a manual folder upload. A GitHub commit alone may not update that URL.

Check the live code and deployment before relying on these statements. Existing browser data should not be silently erased when introducing accounts.

## Proposed technical direction

- Create an Expo React Native + TypeScript app with Expo Router under `apps/mobile/` in the same repository. Keep screens and navigation small; organize domain code by feature.
- Use Supabase PostgreSQL for structured data, Auth for identity, private Storage for images, and Realtime only after persistent messages work. Keep SQL schema, constraints, indexes, RLS policies and storage policies in `supabase/migrations/`.
- Use feature-level `screen → service → repository` boundaries, analogous to the organization in my Subscription Tracker API. Screens do not implement persistence or authorization rules. A trusted function is appropriate for a multi-step operation that needs a server boundary. Avoid a second Express deployment just to proxy ordinary CRUD.
- Store image bytes in private object storage and only media metadata/path in PostgreSQL. Use a recoverable upload state and clear retry behavior.
- On native devices store session material in platform protected storage. Use managed access/refresh tokens; do not create a custom password/JWT system for the first release. Cookies are a web concern and are not a substitute for native session handling. Keep service-role/secret keys out of client bundles. Enforce ownership and sharing in RLS and Storage policies.
- Build for actual access patterns: album by owner/date, messages by conversation/date, cursor pagination, measured indexes. Learn `EXPLAIN ANALYZE` and generated test data before considering partitioning, queues or distributed databases.

## Repository structure to establish incrementally

```text
apps/mobile/src/app/                 navigation and route entry points
apps/mobile/src/features/capture/    camera, picker, preview, permissions
apps/mobile/src/features/encounters/ components, service, repository, types
apps/mobile/src/features/journal/    album and calendar
apps/mobile/src/features/friends/    friend requests and relationships
apps/mobile/src/features/chat/       persistent messages, then realtime
apps/mobile/src/shared/              UI tokens, shared controls, API client, errors
supabase/migrations/                 schema and security changes
supabase/functions/                  trusted operations only when needed
docs/                                decisions and release notes
```

Do not create empty folders or abstractions just to match the tree. Add a module when the first real feature needs it. Generate database TypeScript types after migrations change.

## Work in small verified milestones

**Milestone 0 — audit and scaffold.** Read the current code, document exact current behavior, create the Expo app, set up format/lint/typecheck and a small CI check. Preserve the old site. Run the new app on at least one actual development target. Report the commands and results.

**Milestone 1 — native capture shell.** Port the warm visual language and left/center/right navigation; implement camera/picker and album gesture using native components. Test permission denial, switching cameras, keyboard, short screens and app background/resume. Make a development build when native integration requires one. Do not call local chat online chat.

**Milestone 2 — identity and database.** Add Auth, `profiles`, `encounters` and `media` with migrations, constraints, generated types and RLS. Prove account A can write/read its own private encounter and account B cannot read or overwrite it, including when B guesses an ID. Use two actual test identities, not only mocked repository calls.

**Milestone 3 — durable encounter.** Capture/select a photo, label it, upload to private Storage, save metadata, reopen album/calendar after restart and on a second device with the same account. Handle network loss, duplicate tap, upload failure and cleanup/retry. Keep imported and in-app capture source labels honest. Confirm a stranger cannot fetch a private image.

**Milestone 4 — friendship.** Search a safe public handle, send/accept/reject/block a request, and share an encounter only with accepted friends when the owner chooses that visibility. Model state transitions once, with uniqueness constraints and tests for forged acceptances and unauthorized reads.

**Milestone 5 — durable chat.** Persist one-to-one messages; show ordered history and pagination after restart; prevent duplicate sends on retry; authorize both sender and reader. Add realtime subscriptions after persistence is correct. Test with two devices and a third account denied access.

**Milestone 6 — map and later experiments.** Build a personal map from encounters with optional location, then permissioned friends/public views. Show observation time and coarse position. Add species suggestions, evidence experiments, GoPro, taxonomy and public discovery only with explicit product rules, privacy checks and device tests.

At the end of each milestone, show: changed files; the exact user flow now working; tests and devices used; remaining limitations; the next smallest task. If a test or deployment cannot be run, say so and do not claim the feature is complete. Complete one vertical slice before starting several unrelated features.

## Engineering standards

1. Commit coherent changes to GitHub with readable messages. Use a branch and PR for risky changes when practical. Keep credentials and generated secrets out of the repo.
2. Keep database changes reproducible through migrations and a safe development seed. Test policies with allowed and denied cases. Do not mutate production data while experimenting.
3. Validate inputs at boundaries and define stable error responses. Distinguish network, permission, validation and storage failures in UI and logs.
4. Write tests that prove behavior across boundaries: real database access rules, upload failure and retry, friendship transitions, message idempotency. Do not add tests that simply restate implementation.
5. Run lint, typecheck and relevant tests before calling a milestone done. For mobile behavior, test on a physical Android and iPhone when available; report any platform not checked.
6. Use minimal logging/observability with request or operation IDs. Do not log tokens, full private image URLs or precise locations.
7. Prefer a working, inspectable implementation over broad scaffolding. Preserve accessibility, sensible loading states and clear empty/error states.
8. Explain decisions briefly in `docs/` when they affect data model, security or release path. Revisit a choice when evidence changes.

## Mobile delivery

Treat `binju-ten.vercel.app` as the current web demo. For installable Android tests, produce an internal APK through Expo Build. For iPhone, Expo Go can help early exploration; a standalone development/ad hoc build for a physical iPhone requires Apple Developer signing. Keep development, preview and production configuration distinct. Automate builds and web preview deployment from source control after the first vertical slice works. Verify the installed artifact, not only a successful build log.

## Your first response and first action

First, inspect the repository and tell me in a compact table what is real, mocked and absent. State any disagreement with the proposed stack and the evidence for it. Then start Milestone 0 immediately: create the minimal Expo scaffold and quality checks, preserving the existing prototype. Do not stop after producing a plan. If account access is needed for a later step, finish all local code, migrations and tests that can be prepared before asking me. Show me the small set of files I should read to learn how this milestone works.

---

Verified reference material for the assistant to consult when needed: [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/), [Expo Router](https://docs.expo.dev/router/introduction/), [Supabase Expo tutorial](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native), [Supabase migration workflow](https://supabase.com/docs/guides/local-development/cli-workflows), [Storage access control](https://supabase.com/docs/guides/storage/security/access-control), and [Expo internal distribution](https://docs.expo.dev/build/internal-distribution/). Recheck current documentation when implementing because SDKs and release requirements change.
