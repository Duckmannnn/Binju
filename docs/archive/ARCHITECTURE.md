> Historical document. Superseded by the root README and docs/ARCHITECTURE.md. Descriptions and instructions below may no longer apply.

# Architecture and next build

## Where the app stands

Binju is currently a static web prototype on Vercel. `index.html` and the CSS files render the interface. `camera.js` uses the browser camera API and compresses captures into JPEG data URLs. `script.js` stores encounters and photos in `localStorage`; `social.js` stores friend names and draft conversations there too. All of this data belongs to one browser on one device. The current “friend” and “message” controls do not connect people.

The deployed copy was uploaded to Vercel as a folder. GitHub and the Vercel project are not yet confirmed as an automatic deployment pair; a GitHub commit alone may not update the site.

## Product decisions for the first real release

1. **Complete the encounter loop first.** Capture or pick a photo, enter or correct the species, choose pet/zoo/wild, set visibility, save, and reopen it in the album. The save action must be reachable on small phones and with the keyboard open.
2. **Make an account and durable media storage next.** A photo should survive a browser reset and appear on the same account on another device. Keep private photos private by default.
3. **Then make friendship real.** Search by handle, send/accept a request, see accepted friends, and share an encounter with friends. A typed name on one device is not a friendship.
4. **Then add real one-to-one messages.** Only accepted friends should be able to message each other; both devices should see the same history and new messages. Handle blocked and deleted relationships.
5. **Then build the personal map, followed by the friends/public map.** A sighting marker represents an observation at a time, with approximate location and clear sharing permission.

Species AI, the two-minute external-photo experiment, GoPro pairing, and a taxonomy tree should wait until the core encounter and sharing rules work. The calendar can remain a simple view over saved encounters.

## Proposed implementation

- Keep Vercel for the web front end while testing on Android and iPhone. The site must run over HTTPS for camera access.
- Use Supabase Auth for accounts, PostgreSQL for structured data, Storage for photos, and Realtime for messages. A public browser key is acceptable in client code; service role keys must stay server-side.
- Add database migrations and row-level security before connecting the public app. Never rely on hidden buttons as access control.
- Move encounter metadata out of `localStorage`. Use IndexedDB only as an optional offline queue for captures awaiting upload; clear an item only after the server confirms it is saved.
- Keep UI code divided by feature (capture, encounters, friends, chat, map). Adopt a build framework only when the backend integration or test tooling justifies it; this prototype does not need one merely to render.

### Minimal server data model

| Entity | Essential fields |
| --- | --- |
| Profile | User ID, unique handle, display name |
| Friendship | Requester, recipient, pending/accepted/blocked status, timestamps |
| Encounter | Owner, species label, animal type, observed time, visibility, optional approximate location, evidence status |
| Media | Encounter, storage path, source, capture time, role (display/evidence) |
| Message | Sender, recipient or conversation, body, created time |

Rules: only the owner can edit an encounter; only permitted viewers can read it or its media; only participants can read a conversation; only accepted friends can send messages to one another. Public sightings should expose only the location precision the owner chose. “Verified” must remain an explicit state with a documented process, not a claim based solely on a timestamp.

## Next acceptance checks

- On a short phone viewport, the encounter form shows both **Maybe later** and **Save encounter** without scrolling the whole app frame.
- A saved encounter appears in the album and on the correct calendar day after reload.
- With a backend connected, two separate accounts on two devices can accept a friend request, exchange messages, and see only media they are authorized to view.

The account-backed checks require a Supabase project and two test accounts. They are not satisfied by the current local prototype.
