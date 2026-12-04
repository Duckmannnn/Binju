# Binju

A warm, nostalgic interface prototype for recording encounters with animals and the places where they happen.

## Run locally

Open `index.html` in a browser, or start a static server:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`. The layout adapts to phones and desktops.

## What this prototype does

- The center screen opens a live device camera, captures a photo, or chooses one from the library. You can name and save the encounter.
- Swipe down on the center screen, or tap the album icon, to see saved encounters.
- Swipe sideways to reach the calendar journal on the left or friends and chat on the right.
- Add local friends, select a conversation, and write messages. Encounters, friends, and messages are stored in this browser's `localStorage`.

Camera access requires a secure context: HTTPS or `localhost`. The browser will ask for camera permission. If access is unavailable, use the photo picker.

This is a web prototype. Friends and chat work **only on this device**; they do not send invitations or messages to other people. Accounts, cloud storage, photo verification, the discovery map, and online messaging are not connected yet. See [PRODUCT_VISION.md](PRODUCT_VISION.md) for the full idea and [ARCHITECTURE.md](ARCHITECTURE.md) for the next build.
