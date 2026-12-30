# Audio capture spike

A mobile-browser proof of concept for recording a short audio clip, reviewing it, and uploading it to the signed-in user's private OneDrive app folder. It lives at `/spikes/audio/` and uses the existing static Vite/vanilla JavaScript setup and shared `/auth/redirect.html` MSAL callback.

## Run locally

From the repository root (Node.js 22+ and npm required):

1. Set `VITE_ENTRA_CLIENT_ID` in the root `.env.local` file.
2. Run `npm install` once.
3. Run `npm run dev:audio` and open the URL Vite prints.
4. Run `npm run build` to build all spikes.

The local Vite server serves the existing shared redirect bridge at `/auth/redirect.html`; do not register an audio-specific Entra redirect URI. Microphone access requires HTTPS on a deployed site (localhost is treated as secure) and explicit browser permission.

## Try it

1. Open `/spikes/audio/` on a phone, tablet, or desktop browser and sign in with a personal Microsoft account.
2. Start a recording, grant microphone permission, and stop after a short clip.
3. Review the local recording in the audio player, then upload it to OneDrive.
4. Use the second player to check playback from the uploaded OneDrive file.

The recorder selects a MIME type supported by the current browser and uploads the recorded binary file directly to the OneDrive app folder using Microsoft Graph. A local audio-file picker is also available for comparison or as a recording fallback.

## Proof-of-concept limits

- The test caps each upload at 25 MB and uses a single-request Graph upload; this is not a long-session or resumable-upload implementation.
- Recording data is held in page memory until upload or discard. Keep the page open during recording; browser/app switching and screen locking may interrupt mobile capture.
- This spike does not keep a recording catalog or delete uploaded files.
- Physical-device testing on current iOS Safari and Android Chrome (including tablets) is still required. Browser microphone permissions, supported codecs, background behavior, and OneDrive playback should be checked on the actual devices.
