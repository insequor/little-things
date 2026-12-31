# List spike

An isolated prototype for keeping personal notes and small images, served at `/spikes/list/`. Its source is isolated under `spikes/list/`. It uses vanilla JavaScript, Vite, Microsoft sign-in, and each signed-in user's private OneDrive app folder. GitHub Pages serves the static app; it does not store user data.

## Run locally

From the repository root (Node.js 22+ and npm required):

1. Copy the root `.env.example` to `.env.local` and set `VITE_ENTRA_CLIENT_ID` to your Entra application's client ID.
2. Run `npm install` once at the repository root.
3. Run `npm run dev` and open the local URL Vite prints.
4. Run `npm run build` to generate the Pages files under `dist/spikes/list/`; run `npm run preview` to preview the production build.

Without a client ID, the signed-out page loads with a setup notice, but sign-in and OneDrive operations are unavailable.

## Microsoft app registration

Configure an Entra app registration for **Personal Microsoft accounts** as a **Single-page application (SPA)**. MSAL Browser v5 uses one shared redirect-bridge page for all spikes. Register these two redirect URIs:

- Local development: `http://localhost:5173/auth/redirect.html`
- GitHub Pages: `https://insequor.github.io/little-things/auth/redirect.html`

Grant the delegated Microsoft Graph permission `Files.ReadWrite.AppFolder`. Set `VITE_ENTRA_CLIENT_ID` as a GitHub Actions repository variable for the deployment build: open the repository's **Settings → Secrets and variables → Actions → Variables**, choose **New repository variable**, use the name `VITE_ENTRA_CLIENT_ID`, and set the Application (client) ID as its value. This client ID is public configuration, not a secret. Do not put client secrets or access tokens in the frontend.

The shared redirect page is emitted at the site root by the Vite build and contains only MSAL's redirect bridge. Keep it as the redirect URI for future spikes; their application pages do not need individual Entra registrations.

## Photo capture

On supported browsers, choose **Take a photo** to open the in-page camera and attach a captured JPEG directly to the note without first saving it to the camera roll. Camera access requires HTTPS (localhost is also treated as secure) and the user's permission. If camera access is unsupported, denied, or unavailable, use **Choose a photo** or **Choose from Photos or files** instead. Captures are resized to a maximum 2048-pixel edge before using the existing OneDrive image upload flow.

Physical-device validation on current iOS Safari and Android Chrome is still required; no device/browser versions have been verified for this change yet. The camera preview, permission prompts, and fallback picker should be checked on both platforms before considering mobile support validated.

## Prototype limits

- Images are limited to 4 MB per upload.
- This implementation has not yet been verified on physical iOS or Android devices.
- Removing a note does not yet delete its image file from OneDrive.
- Notes share one JSON file, so concurrent edits across tabs/devices are not conflict-safe.
- This spike is intentionally independent from the future main app. Promote reusable ideas only after recording the decision in the shared docs.
