# Animals Speech Recognition

A two-screen Next.js app for a TV and phone. The TV opens a room, the phone joins it, speech recognition runs on the phone, and the TV plays a pre-cataloged Pexels video for the recognized animal.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Refresh the video catalog when you want new Pexels results:

```bash
cp .env.example .env.local
npm run catalog:build
```

Edit `.env.local` before running the catalog command. The app does not call Pexels while a child is using it; `src/data/video-catalog.json` is generated ahead of time and read locally at runtime.

3. Run the app:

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

The dictionary currently contains 202 recognized animal words, including 25 insects. Each cataloged entry stores up to 3 Pexels videos plus attribution metadata.
