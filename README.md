# Binju

A warm, nostalgic interface prototype for recording encounters with animals and the places where they happen.

## Run locally

Open `index.html` in a browser, or start a static server:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`. The layout adapts to phones and desktops.

## What this prototype does

- The center screen lets you choose or take a photo, name the encounter, and save it.
- Swipe down on the center screen, or tap the album icon, to see saved encounters.
- Swipe sideways to reach the calendar journal on the left or the chat concept on the right.
- Encounters are stored in this browser's `localStorage`.

This is a web interface prototype. Chat is a local demonstration. Accounts, cloud storage, photo verification, the discovery map, and live messaging are not connected yet. See [PRODUCT_VISION.md](PRODUCT_VISION.md) for the full idea and staged plan.
