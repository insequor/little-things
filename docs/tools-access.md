# Tool access checklist

Keep this list current as tools are installed or integrations are enabled. Do not add credentials or tokens to this file.

## Needed for the current workflow

- [x] **Node.js 22+ and npm** — installed locally. This VS Code terminal omits Node.js from `PATH`, so commands were run with a temporary PATH adjustment; the production build and local browser smoke test passed.
- [x] **Git** — use Git for status, commits, branches, and pushing to the configured GitHub remote. Git is enough for basic repository collaboration.
- [x] **GitHub remote** — `origin` points to `https://github.com/insequor/little-things.git`.
- [x] **GitHub authentication** — verified: this environment can read and fetch the configured repository. If credentials expire later, use VS Code's GitHub sign-in or Git Credential Manager browser flow; never paste a token into chat or commit one.
- [x] **GitHub Pages settings** — repository is public and Pages is enabled with **GitHub Actions** as the source. The List spike is at `https://insequor.github.io/little-things/spikes/list/`; the shared auth callback is `https://insequor.github.io/little-things/auth/redirect.html`.
- [ ] **Microsoft Entra app registration** — the user added the shared local and Pages redirect URIs. Verify both are under the SPA platform, confirm delegated `Files.ReadWrite.AppFolder`, then test sign-in and OneDrive operations. No app secret is needed or wanted.
- [ ] **Personal Microsoft test account** — exercise sign-in, consent, app-folder creation, CRUD, and image uploads end to end.

## Helpful, optional integrations

- [x] **Beads** — available through the `bd` CLI with a local Dolt database; use it for durable project tasks.
- [ ] **`gh` CLI** — optional convenience for GitHub issues, pull requests, workflow runs, and repository settings. Not necessary to push code; Git alone is sufficient.
- [x] **Browser automation** — the built-in VS Code browser tools can reach the local Vite server and were used for a mobile-viewport audio capture smoke test. If repeatable cross-browser tests or richer inspection are needed, add Playwright and optionally a Playwright MCP server. The MCP server is a convenience, not a requirement; Playwright tests can also run through npm scripts/CI.
- [ ] **GitHub MCP/API integration** — optional if we want the assistant to manage issues, pull requests, or workflow data directly. Prefer least-privilege project-scoped access; do not share a personal access token in chat or commit it.

## Suggested order

1. Make Node.js/npm available on the normal terminal PATH for convenient development.
2. Sign in to GitHub through VS Code/Git Credential Manager if prompted, then push the repository.
2. Verify Entra has delegated `Files.ReadWrite.AppFolder` and test sign-in using the shared redirect bridge.
3. Add Beads and browser automation when they are ready/useful; `gh` remains optional.