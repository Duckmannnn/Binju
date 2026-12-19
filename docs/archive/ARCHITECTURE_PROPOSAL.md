> Historical document. Superseded by the root README and docs/ARCHITECTURE.md. Descriptions and instructions below may no longer apply.

# Binju architecture proposal

Status: original proposal, 18 December 2026. `apps/mobile/` now implements part of Release A; this document remains the build plan for later gates, not a claim that they have passed. The current Vercel site is a static web prototype whose encounters and chats remain in browser storage.

## Product boundary

The first installable app should let two people create accounts, capture an encounter, reopen it on another device, accept a friend request, and exchange messages. Private encounters and photos must remain private. A calendar is a view of encounters. Species AI, photo verification experiments, GoPro pairing, taxonomy, and a public map follow only after this loop works.

## Decision

Build a new Expo React Native app with TypeScript and Expo Router. Keep the existing web prototype as a visual reference while porting its screens. Use a Supabase project for PostgreSQL, Auth, private Storage, and later Realtime. Keep one repository with feature modules and database migrations. Use Edge Functions or database functions for operations that need a trusted, multi-step server boundary; ordinary reads and writes can use the generated API under row-level security (RLS).

This retains the useful organization learned in Subscription Tracker: routes/screens receive input, services implement use cases, repositories isolate persistence, and authorization is tested. A separate Express server would add deployment, authentication, and database-connection work before the first mobile loop. We can add one when a concrete feature needs it.

## Code layout

```text
apps/mobile/
  src/app/                 Expo Router screens and navigation only
  src/features/capture/    camera, picker, compression, upload UI
  src/features/encounters/ types, validation, service, repository, screens
  src/features/friends/    request and relationship flows
  src/features/chat/       message persistence and subscriptions
  src/shared/              design tokens, components, errors, API client
  tests/                   domain and screen tests
supabase/
  migrations/              versioned SQL schema, policies, indexes
  seed.sql                 disposable development data
  functions/               trusted operations when needed
docs/                     decisions and release notes
```

Each feature exposes a small public interface. Screens do not assemble SQL queries or decide who is allowed to see a row. Services handle upload and retry states. Repositories contain Supabase calls. Database policies enforce access even if a client is modified. Generate TypeScript database types after schema changes.

## Data and access rules

| Table | Purpose | Initial access rule |
| --- | --- | --- |
| `profiles` | handle, display name, owner ID | owner edits; authenticated people can find safe public fields |
| `encounters` | owner, label, type, observed time, visibility, optional coarse location | owner edits; viewers depend on visibility and friendship |
| `media` | encounter, private object path, source, role | access follows the encounter |
| `friend_requests` | sender, recipient, pending/accepted/rejected state | only the two people read; recipient decides |
| `conversations`, `conversation_members`, `messages` | durable chat history | only members read; sending requires an accepted relationship |

Store image bytes in private object storage and paths plus metadata in PostgreSQL. Do not put base64 images in database rows. Keep precise location private; public sightings can use a deliberately coarse location. Add indexes for actual access patterns, starting with `(owner_id, observed_at)` and `(conversation_id, created_at)`. Paginate albums and messages. Measure with `EXPLAIN ANALYZE` before adding partitioning or another database.

## Authentication and security

Use Supabase Auth for access and refresh tokens. On native devices, keep session material in platform protected storage via Expo SecureStore; do not implement password storage or sign custom JWTs in the app. Cookies are primarily a web session transport; they are not needed for native navigation. The publishable key may be bundled with the app; service-role or secret keys never go into it. Enable RLS for every client-accessible table and Storage object policy. Verify allowed and denied operations with two accounts, including a non-friend who guesses a row or object ID. Validate input at the UI and at the data boundary. Request camera and location permission only when the associated feature is used.

## Release path

1. Develop locally and on physical Android/iPhone. Use Expo Go for early UI exploration, then a development build for native integration tests.
2. On every pull request run formatting, lint, TypeScript checking, focused unit tests, and migration/RLS tests. Review the app on both platforms before merging.
3. Build an internal Android APK for direct installation with Expo Build. Keep development, preview, and production build profiles separate.
4. An iOS development or ad hoc build for a physical iPhone requires Apple signing through an Apple Developer account. Until that is available, use Expo Go for early iPhone tests. App Store/TestFlight distribution comes later.
5. Connect source control to automated builds and web previews once the first vertical slice is stable. Keep schema changes in migrations and apply them deliberately to the hosted database.

The existing Vercel URL remains a web prototype until an Expo web build replaces it. A successful Vercel page load does not verify native camera behavior, installability, or server data access.

## Build gates

**Gate 1 — encounter:** account A captures, saves, reloads, and sees the same photo on a second device. Account B cannot read A's private row or image. An interrupted upload leaves a recoverable state.

**Gate 2 — friendship:** A sends a request, B accepts, both see the relationship, and a stranger cannot forge an acceptance or read private content.

**Gate 3 — chat:** each message is saved once, both members see the same ordered history after restart, a third account cannot read it, and realtime updates arrive without replacing durable history.

**Gate 4 — release:** a fresh checkout recreates the database from migrations, CI passes, an installable Android build works on a physical device, and errors can be diagnosed from logs without exposing tokens or private photos.

## Learning order for this project

1. Translate Subscription Tracker's `route → controller → model` idea into `screen → service → repository`, then trace one save request end to end.
2. Learn PostgreSQL relationships and migrations through `profiles`, `encounters`, and `media`; learn RLS by writing allow/deny tests for two accounts.
3. Learn file upload and failure handling through a private encounter photo.
4. Learn state transitions, transactions, and realtime through friend requests and messages.
5. Learn scale with generated data, pagination, indexes, query plans, storage usage, and monitoring. Distributed data tools are a later decision based on measured needs.

## Primary references

- [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/)
- [Expo Router](https://docs.expo.dev/router/introduction/)
- [Expo internal distribution](https://docs.expo.dev/build/internal-distribution/)
- [Supabase Expo tutorial](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native)
- [Supabase local migrations](https://supabase.com/docs/guides/local-development/cli-workflows)
- [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- [Expo secure token storage](https://docs.expo.dev/guides/authentication/)
- [OWASP mobile security standard](https://mas.owasp.org/MASVS/02-Frontispiece/)
