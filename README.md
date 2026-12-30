# Recurmania

Recurrent activity management, with an AI twist.

This repository is organized for the future main app and small, separately deployable experiments (“spikes”). The notes-and-images prototype is served at [`/spikes/list/`](https://insequor.github.io/recurmania/spikes/list/), with a mobile audio capture/upload test at [`/spikes/audio/`](https://insequor.github.io/recurmania/spikes/audio/).

## Repository layout

- `app/` — reserved for the future main application.
- `spikes/<experiment>/` — isolated experiments. Examples are `/spikes/list/`, `/spikes/activities/`, and `/spikes/audio/`.
- `docs/` — shared architecture decisions, discussion history, and tooling notes.
- `.github/workflows/pages.yml` — builds the static site and deploys it to GitHub Pages.
- `vite.config.js` — local development, nested Pages output, and shared callback configuration.
- `spikes/list/auth/redirect.html` — MSAL redirect bridge source for the existing List prototype; copied into the shared `/auth/redirect.html` route during builds.

See the [List spike guide](spikes/list/README.md) for running the current prototype and configuring Microsoft sign-in.

All spikes share one MSAL redirect bridge at `/auth/redirect.html`; new spikes should reuse it instead of requiring a separate Entra redirect URI.

## Development

Requirements: Node.js 22 or newer and npm. From the repository root:

- Run `npm install` once.
- Run `npm run dev` for the List spike.
- Run `npm run dev:activities` for the Activities spike at `/spikes/activities/`.
- Run `npm run dev:audio` for the Audio spike.
- Run `npm run build` to generate all spikes and the shared callback.
- Run `npm run preview` to serve the built Pages artifact locally.

GitHub Pages should use **GitHub Actions** as the build source. The workflow publishes both spikes while preserving each route; when the main app is ready, publish it at the site root while keeping each spike under its own route.

## Collaboration

Record accepted project decisions in [docs/decisions.md](docs/decisions.md), and add dated discussion summaries or open questions to [docs/discussion-log.md](docs/discussion-log.md). Keep [docs/tools-access.md](docs/tools-access.md) current as tooling becomes available.
