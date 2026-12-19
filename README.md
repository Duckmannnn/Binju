# Binju

A camera-first mobile journal for animal encounters, built with Expo, React Native, TypeScript and Supabase.

## Start here

1. [Run the app](apps/mobile/README.md)
2. [Read one feature at a time](docs/READING_GUIDE.md)
3. [Understand the architecture](docs/ARCHITECTURE.md)
4. [Review what works and what remains](docs/STATUS.md)
5. [Review the database setup](supabase/README.md)

## Run locally

Run these commands from the repository root.

```sh
cd apps/mobile
npm install
npm start
```

Keep the terminal running. Open Expo Go on a phone connected to the same Wi-Fi and scan the QR code. Press `r` in the terminal to reload.

An existing `.env.local` can be retained. For a new checkout, copy `apps/mobile/.env.example` to `apps/mobile/.env.local` and fill in the project's URL and publishable key. Never add a service-role key, database password or signing secret to the app.

## Repository map

| Path | Purpose |
| --- | --- |
| `apps/mobile/src/app/` | Expo Router entry points and navigation |
| `apps/mobile/src/features/` | Account, capture, encounters, journal, friends and chat |
| `apps/mobile/src/shared/` | Theme, icons and Supabase connection |
| `apps/mobile/tests/` | Small automated checks |
| `supabase/migrations/` | Ordered SQL changes, constraints, indexes and access policies |
| `supabase/tests/` | Isolated PostgreSQL policy tests |
| `supabase/email-templates/` | Proposed recovery email template |
| `docs/` | Current architecture, reading guide and status |
| `docs/archive/` | Historical planning documents, superseded by current docs |

The original HTML/CSS/JavaScript website source has been removed. Expo's web target remains available for development checks. It is generated from the mobile app. Removing the old source does not modify the previously deployed Vercel website or erase browser data. See [the legacy notes](docs/STATUS.md#legacy-website-and-data) before changing that deployment.

Changes remain local until a commit, push or deployment is explicitly requested.
