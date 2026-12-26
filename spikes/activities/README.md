# Activities spike

A local MVP for exploring flexible activity definitions, sessions, goals, and rules. It is served at `/spikes/activities/` and is isolated from the existing List spike.

## Run locally

```powershell
npm.cmd run dev:activities
```

Open the local URL printed by Vite.

## Build

From the repository root:

```powershell
npm.cmd run build
```

The build preserves both spikes:

- `/spikes/list/`
- `/spikes/activities/`
- `/auth/redirect.html` — shared List callback artifact

## MVP data

The spike starts with sample Rowing, Running, and Journal activities. It stores data in browser local storage and supports JSON export/import. Resetting the demo restores the sample data.

This spike does not authenticate, sync with OneDrive, use AI, or implement cross-activity rules.
