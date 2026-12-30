# Project decisions

Use this file for current, accepted decisions. Add new entries with a date and short rationale; put unresolved questions in the discussion log instead.

## 2026-12-07 — Initial project direction

- **Hosting:** GitHub Pages, so the deployed app is static and served from this repository.
- **Frontend:** Vanilla JavaScript, HTML, and CSS with Vite. Avoid React unless a future requirement justifies a framework.
- **Authentication:** Microsoft Authentication Library (MSAL Browser), configured for personal Microsoft accounts.
- **Shared auth callback:** All static spikes use one MSAL redirect bridge at `/auth/redirect.html`; register that shared callback once instead of registering every spike route.
- **Data boundary:** Each signed-in person owns their own app data; there is no shared application dataset in this first version.
- **Storage:** Microsoft Graph delegated `Files.ReadWrite.AppFolder` access to the signed-in user's private OneDrive app folder. GitHub Pages does not store the data.
- **Initial feature:** A lightweight notes table/list with optional small image upload, as a foundation to evolve.
- **Secrets:** No client secret belongs in browser code. The Entra application client ID is public configuration; access tokens remain in the browser's MSAL-managed session cache.
- **Collaboration records:** Markdown is the source of truth for decisions and discussion summaries until the project chooses additional collaboration tools. Beads is planned as the structured issue/task tracker when available.

## Consequences and boundaries

- Every user needs a personal Microsoft account and grants the requested delegated permission.
- The frontend must validate all Graph response and upload failures; there is no server-side enforcement layer.
- Shared data, stronger multi-device conflict handling, or larger uploads may require a backend or a different storage design.

## 2026-12-29 — Direct mobile photo capture

- The List spike uses an in-page `getUserMedia` camera preview to capture a JPEG directly in the browser, then passes that image through the existing OneDrive upload path without a camera-roll save.
- Keep the existing photo/file picker as the fallback for unsupported browsers, unavailable cameras, or denied permission. Do not rely on the HTML `capture` hint as the only camera path.
- Camera access requires a secure context and explicit user permission; physical iOS Safari and Android Chrome verification remains outstanding.

## 2026-12-30 — Mobile audio capture proof of concept

- Add a separate `/spikes/audio/` experiment using the existing static stack and shared `/auth/redirect.html`.
- Use `getUserMedia()` and `MediaRecorder` with runtime-supported audio formats, preview the short recording, and upload it to the signed-in user's OneDrive app folder.
- Cap this initial single-request upload experiment at 25 MB. This does not decide the storage/upload approach for full practice sessions or resumable uploads.
- Treat phone/tablet browser behavior as unverified until tested on physical iOS Safari and Android Chrome devices.

## 2026-12-07 — GitHub Pages hosting

- **Supersedes the initial GitLab Pages hosting choice:** the source repository is `insequor/recurmania` on GitHub, and the user confirmed GitHub Pages as the deployment target.
- Deploy the static Vite build with GitHub Actions. GitHub Pages hosts only the app; user data remains in each person's OneDrive app folder.
- The repository's Pages source must be set to **GitHub Actions**. Microsoft Entra must contain the shared redirect bridge URL as an SPA redirect URI.

## 2026-12-07 — Spike route and repository layout

- Keep the future main app separate from experiments: reserve `app/` for the main application and place each prototype under `spikes/<experiment>/`.
- The public route and source experiment folder should use the same experiment name, for example `/spikes/list/` and `/spikes/activities/`.
- Pike is not part of the experiment convention. The existing List prototype source is at `spikes/list/` and is deployed at `/spikes/list/`.
- The site build publishes spike artifacts and one shared callback page at `/auth/redirect.html`.

## 2026-12-07 — Public repository for GitHub Pages

- The user chose to make the GitHub repository public to enable GitHub Pages on the current plan.
- Keep user content out of the repository and static-site build. Per-user app data remains in OneDrive; the client ID is public configuration, and no secret is committed.
- Pages is enabled with GitHub Actions. Pike is not part of the experiment naming convention; the initial List prototype is served at `/spikes/list/`.

## 2026-12-08 — Shared MSAL redirect bridge

- Use MSAL Browser v5 and its dedicated redirect bridge to support popup authentication safely with current Entra COOP behavior.
- Publish one callback at `/auth/redirect.html`; all spikes share this production redirect URI. Local development uses `http://localhost:5173/auth/redirect.html`.
- The callback is a static browser page, not a backend or shared token service. Each spike continues to authenticate with the same Entra SPA registration and its own MSAL instance.

## 2026-12-09 — Activities spike scope

- Build an exploratory Activities spike at `/spikes/activities/`, isolated in `spikes/activities/` and implemented with the existing static Vite stack.
- Keep the MVP deliberately lightweight: demonstrate activity definitions, session logging, a weekly numeric goal, a simple rule preview, and a dashboard.
- Use browser local storage and seeded sample data so the interaction can be tried without authentication. JSON export/import is included for convenience.
- Keep evaluation deterministic. Defer OneDrive sync, AI, cross-activity rules, and production-grade validation until the prototype helps clarify what is useful.