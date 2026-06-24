# Animals Speech Recognition

A two-screen Next.js app for a TV and phone. The TV opens a room, the phone joins it, speech recognition runs on the phone, and the TV plays a hardcoded catalog video for the recognized animal.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Run the app:

```bash
npm run dev:lan
```

Open the TV page on `http://<your-computer-ip>:3000`, then join from the phone using the room URL or room code shown on the TV.

For phone microphone and speech recognition, a secure origin is usually required. For local testing on a phone, try:

```bash
npm run dev:https
```

For the smoothest real use, run it on an HTTPS deployment or trusted local HTTPS URL.

## Catalog

The dictionary currently contains 202 recognized animal words, including 25 insects. The video catalog is hardcoded in `src/data/video-catalog.json`; the app does not call Pexels during build or runtime.
