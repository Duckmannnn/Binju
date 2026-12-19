> Historical document. Superseded by the root README and docs/ARCHITECTURE.md. Descriptions and instructions below may no longer apply.

# Binju: product vision

## The idea

Binju is a gentle field journal for real encounters with animals. It should make it easy to notice the living world, capture a moment, remember it, and discover places worth exploring. The feeling is warm, rustic, nostalgic, and calm. The camera sits at the center of the experience, with a downward swipe revealing the album, inspired by the ease of Locket. A journal or natural-history view sits to the left; conversations sit to the right.

The central loop is **see an animal → record a real encounter → build a personal collection → explore nearby sightings → go out and find something new**.

## Agreed product behavior

### Recording an encounter

- A first-class encounter is recorded at the time it happens. Capture a photo in the app, with time and optional location. Label the animal as a **pet**, **zoo animal**, or **wild animal**.
- An existing camera photo may eventually be attached to a timely encounter. The proposed confirmation step is a quick photo or short video of the subject in the app, ideally within about two minutes. This is an experiment, not a proven verification method or a promised first-release feature.
- Keep the media source and the evidence separate. A beautiful camera or GoPro image can represent the encounter while a quick in-app capture can document the encounter at the scene. Uploading large media can happen later; evidence captured on the spot needs a reliable offline path.
- AI can suggest a species, but the user can correct it or leave it unknown. A suggested individual animal should be confirmed by the user. Start with manual selection from saved individual cards.

### Collection and journal

- Organize the album by species, then filter by individual, and show all encounters with that individual.
- A calendar preserves the memory of when each encounter happened. A family-tree-style view of animals, plants, or places of interest is another design direction to explore, not a settled data model.
- Old photos with no timely record cannot create an official encounter. They may be posted for free in a clearly marked **Unverified** area and do not count toward the verified discovery map or collection progress.

### Discovery map

- Show icons for recorded animal sightings around the user's current area, with filters for **my sightings**, **friends**, and **public**. Additional filters can include species, recency, and species the user has not encountered.
- An icon means an animal **was seen there**, not that it is still there. Show the sighting time prominently and favor recent encounters by default.
- A sighting card can show the animal, photo, poster, approximate distance, and actions to **save the place**, **get directions**, or **message the poster**. Saving a place adds it to a want-to-visit list; it does not add the animal to the viewer's collection.
- A user chooses **private**, **friends**, or **public** visibility per encounter. Shared locations may need to be approximate, especially near homes or sensitive wildlife.
- Public map data should come only from encounters whose evidence and sharing permissions have been handled correctly. Repeated sightings may later reveal places where a species is often seen.

### Social layer

- People can react to a shared encounter, message its poster privately, and invite friends to explore together.
- The right-hand chat screen is part of the desired navigation. Full messaging and moderation are later engineering work; the current prototype only demonstrates the interface.

### GoPro

- The requested GoPro feature means **connecting a GoPro camera**, not a paid Pro plan.
- Stage one: attach GoPro photos or videos to an encounter recorded on the phone. Stage two: investigate direct pairing, remote capture, and media transfer on a real supported camera. Direct integration requires device testing and remains uncommitted.

## A practical first build

The first useful mobile beta should prove one complete flow: **take a photo → review a species suggestion or enter a label → confirm details → save the encounter → reopen it in the album and on a personal map**. The map follows the capture and save flow. Public sharing, chat, calendar polish, richer individual recognition, and GoPro pairing follow once the core flow and access rules work.

The earlier technical direction was **React Native + Expo + TypeScript** for the mobile app, with **Supabase PostgreSQL, Auth, Storage, TypeScript Edge Functions, and SQL** for accounts, data, media, and backend rules. This is a proposal for the mobile build, not a description of the current static prototype. Design work includes ownership checks, private media access, upload failures, and area-based sighting queries.

Constraints discussed: favor free services in the first month; the owner can spend roughly **2–3 hours a day**, knows React/JavaScript/TypeScript web development, and can test on Android and iPhone. The assistant can build most of the initial code while the owner reads important parts, runs tests, and fixes issues together. The owner did not yet have Expo or Supabase accounts when this plan was discussed.

## Current repository state

The repository now contains both the original dependency-free **web prototype** and an Expo app in `apps/mobile/`. The web prototype still saves encounters and chat only in browser storage. The mobile app has Supabase Auth, owner-only schema/Storage policies, capture/import, private save code, and album/calendar reading; a real-device, two-account access check is still required before calling the cloud flow complete. Neither version verifies photos, identifies species, provides a discovery map, or sends chat messages between people. These boundaries should remain explicit until the corresponding features are implemented and tested.
