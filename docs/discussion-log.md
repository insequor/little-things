# Discussion log

Append concise, dated summaries of decisions, rationale, and unresolved questions. Do not copy secrets, access tokens, or personal data into this file.

## 2026-12-07 — Initial scope

- User wants a simple static web app that can grow from a table or image-upload use case.
- User is comfortable with JavaScript and Python, prefers not to use React.
- Agreed first identity scope: personal Microsoft accounts; each person sees their own data.
- Proposed and accepted starter stack: vanilla JavaScript/HTML/CSS, Vite, MSAL Browser, Microsoft Graph, GitHub Pages.
- Work starts in the existing local `habits` folder; the user will create the GitLab repository and push later.
- User supplied `https://github.com/insequor/recurmania.git` as the repository to use; it is configured locally as `origin`.
- User confirmed GitHub Pages as hosting. This supersedes the earlier GitLab Pages choice; use GitHub Actions to deploy the static build.
- GitHub remote authentication is working: `origin/main` was fetched and the starter work is on `feature/github-pages-starter`, based on that initial commit. The starter files are not committed or pushed yet.
- User wants project discussions and decisions captured in Markdown until additional collaboration tools are set up.
- User plans to bring Beads. GitHub CLI (`gh`) and browser-testing options are documented in [tool access checklist](tools-access.md).

## Open questions

- Which display name and visual direction should replace the temporary “Little Things” branding?
- Which browsers/devices should be the supported baseline?
- When Beads is available, how should its tasks link to the Markdown decision log and GitHub issues?
- Decide the product scope, framework, and startup/deployment path for the future main app when that work begins.

## 2026-12-07 — Spike organization

- User initially requested the current page at `/s/list/pike/list/` and a repository layout that supports multiple spikes before the main app exists.
- Current prototype source is organized under `spikes/list/pike/list/`; reserve `app/` for the future main application.
- GitHub Pages build output retains each spike route. The current Pages workflow publishes this spike only; extend it when the main app is ready.

## 2026-12-07 — GitHub Pages enabled

- User made the GitHub repository public so Pages could be used on the current plan.
- GitHub Pages was configured to use GitHub Actions; a manual workflow run completed successfully.
- The initial route was deployed at `https://insequor.github.io/recurmania/s/list/pike/list/`.
- Microsoft sign-in is still in setup mode until the Entra SPA registration and `VITE_ENTRA_CLIENT_ID` Actions variable are configured.

## 2026-12-07 — Spike URL correction

- User corrected the public route: serve the current list spike at `/spikes/list/` instead of `/s/list/pike/list/`.
- Keep the implementation source isolated at `spikes/list/pike/list/`; emit its Pages artifact at `dist/spikes/list/`.
- For MSAL, the full production SPA redirect URI is `https://insequor.github.io/recurmania/spikes/list/`.

## 2026-12-08 — Shared MSAL callback

- User added production/local redirect URIs and asked how to avoid one Entra URI per spike.
- User confirmed the shared callback URIs have been added to the Entra app registration.
- Adopt one shared static callback at `/auth/redirect.html`, implemented with the MSAL Browser v5 redirect bridge. Register only this callback URI for production and its localhost equivalent for development.
- Keep per-user sign-in and OneDrive access in each spike; the shared page only relays the auth response.

## 2026-12-09 — Activities concept clarification

- Confirmed that Pike is not part of the experiment convention. Use isolated source folders and public routes such as `spikes/list/` → `/spikes/list/` and `spikes/activities/` → `/spikes/activities/`.
- At that point, the List prototype still had its legacy nested source location; it was later moved to `spikes/list/`.
- Clarified the document's overall concept: activities are reusable tracked entities with flexible field definitions, sessions, goals, and rules.
- Agreed on a simplified first `/spikes/activities` slice demonstrating CRUD for definitions and sessions, numeric goal preview, and rule preview.
- Proposed activity tags for flexible grouping, but confirmed that the first implementation remains activity-specific rather than category-based or cross-activity.
- Agreed to focus on custom primitive fields: text, number, duration, date/time, and boolean, including units, required flags, and defaults.
- Proposed and accepted local-storage persistence plus versioned JSON export/import for quick validation. OneDrive sync remains the later persistence layer.
- Agreed that daily and weekly goals sum a numeric/duration field in local calendar periods. Days use the local date; weeks run Monday through Sunday.
- Agreed to a readable field-comparison rule DSL such as `duration >= 5 min`. A structured builder may edit and serialize expressions without forcing users to hand-write syntax.
- Rule evaluation should combine the selected session with relevant activity history and support OR/AND groups. The MVP should label rules as passed, violated, or unevaluable rather than blocking saves.
- AI is deferred as the application controller. It may later draft activity definitions and natural-language rules, while deterministic parsing and evaluation remain available.
- The spike will ship sample Rowing, Running, and Journal activities. The exact ownership model for built-in versus personal definitions remains unresolved.
- Charting and image/audio fields are deferred. Mobile responsiveness remains required.
- Deletion will be prevented while dependent sessions, goals, or rules exist. Field edits must preserve existing sessions or prevent incompatible edits.

## Open questions

- What is the minimal stable JSON schema and schema-version migration strategy for local storage and export/import?
- How should field names, units, and enum-like values be normalized for reliable rule expressions?

## 2026-12-09 — Activities spike implementation

- Added a working MVP at `/spikes/activities/`, isolated from `/spikes/list/`.
- Implemented seeded Rowing, Running, and Journal activities, activity/session creation, localStorage persistence, weekly numeric goal cards, simple rule preview, search, reset, and JSON export/import.
- Verified activity creation and session creation in the browser; both update dashboard counts and recent sessions.
- The current ellipsis controls combine edit/delete prompts for a fast prototype interaction and should be replaced with clearer dedicated controls after the MVP evaluation.
- Deferred OneDrive sync and authentication; this spike is intentionally browser-local.
- Added a prominent header “Log session” action and activity-card logging shortcuts. Sessions support date, start time, duration, custom fields, notes, and live rule preview.
- Verified browser session creation: saved sessions appear in recent entries, update weekly session counts, and contribute numeric values to goal progress.

## 2026-12-26 — Experiment folder cleanup

- Moved the List spike source from `spikes/list/pike/list/` to `spikes/list/` so source folders match the public experiment routes.
- Kept the route `/spikes/list/` and the shared `/auth/redirect.html` build artifact unchanged.
- Clarified that the Activities spike is an idea-building MVP; its notes describe direction, not production requirements.