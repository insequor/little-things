# Litle Things

Recurrent activity management, with an AI twist.

This repository contains the main app and small, separately deployable experiments (“spikes”). The main app is served at the site root; the notes-and-images prototype is at [`/spikes/list/`](https://insequor.github.io/little-things/spikes/list/), with a mobile audio capture/upload test at [`/spikes/audio/`](https://insequor.github.io/little-things/spikes/audio/).

## Repository layout

- `app/` — the framework-free main application.
- `spikes/<experiment>/` — isolated experiments. Examples are `/spikes/list/`, `/spikes/activities/`, and `/spikes/audio/`.
- `docs/` — shared architecture decisions, discussion history, and tooling notes.
- `.github/workflows/pages.yml` — builds the static site and deploys it to GitHub Pages.
- `vite.app.config.js` — main app development and root Pages output.
- `vite.config.js` — List spike development, nested Pages output, and shared callback configuration.
- `spikes/list/auth/redirect.html` — MSAL redirect bridge source for the existing List prototype; copied into the shared `/auth/redirect.html` route during builds.

See the [List spike guide](spikes/list/README.md) for running the current prototype and configuring Microsoft sign-in.

All spikes share one MSAL redirect bridge at `/auth/redirect.html`; new spikes should reuse it instead of requiring a separate Entra redirect URI.

## Development

Requirements: Node.js 22 or newer and npm. From the repository root:

- Run `npm install` once.
- Run `npm run dev` for the main app.
- Run `npm run dev:list` for the List spike.
- Run `npm run dev:app` as an explicit alias for the main app.
- Run `npm run dev:activities` for the Activities spike at `/spikes/activities/`.
- Run `npm run dev:audio` for the Audio spike.
- Run `npm run build` to generate the main app, all spikes, and the shared callback.
- Run `npm run preview` to serve the built Pages artifact locally.
- Run `node --experimental-test-module-mocks --test tests\entry-date.test.js tests\storage.test.js` for the main-list date/time storage tests.

For local Microsoft sign-in, open the main app at `http://localhost:5173/`. This fixed port matches the registered shared redirect URI at `http://localhost:5173/auth/redirect.html`. If port 5173 is occupied by another spike's dev server, stop that server before starting the main app; it will fail rather than silently use a port with an unregistered redirect URI.

GitHub Pages should use **GitHub Actions** as the build source. The workflow publishes the main app at the site root and preserves each spike under its own route.

Every new list includes a fixed `date-time` field. Entry dates are entered and displayed in the user's local time and stored in UTC. Entry JSON filenames use UTC `YYYY-MM-DDTHH-mm-ss.SSSZ`, adding `~2`, `~3`, and so on only for collisions. Future calendar filters must convert local period boundaries to UTC before comparing filenames.

## Collaboration

Use Beads for project decisions and task tracking for now. Keep [docs/tools-access.md](docs/tools-access.md) current as tooling becomes available.
