# IssueTriage frontend

The UI for the GitHub API integration: an issue and pull request inbox with an
embedded AI Helper. It talks only to the backend at `/api` and never sees any
secret. See the [root README](../README.md) for the full setup.

## Run

```bash
npm install
npm run dev          # http://localhost:5173
```

The dev server proxies `/api` to the backend on `http://localhost:8787`, so start
the backend first for live data. If the backend is not reachable, the UI falls
back to sample data so it still opens cleanly.

## What is here

- **Connect screen** with a `Connect GitHub` button that opens the Nango Connect flow.
- **Inbox** with a resizable issue and pull request list, filter tabs
  (`All / Open / PRs / Needs triage`), search, and a selected-item detail view.
- **AI Helper** that takes natural-language requests and routes them to the
  backend agent, which calls the Nango MCP tools to read and act on GitHub.
- **Header controls**: repo selector, refresh, synced status, and a toggle to
  hide the Helper panel.
- **Realtime updates** over the backend Server-Sent Events stream, which forwards
  Nango sync-completion webhooks so the list reloads the moment a sync finishes.

## Data flow

All integration data flows through one thin module, [`src/api.ts`](src/api.ts).
It calls the local backend (`/api/*`) and falls back to
[`src/data/mockData.ts`](src/data/mockData.ts) when the backend is not running.

| `api.ts` function          | Nango feature                                    |
| -------------------------- | ------------------------------------------------ |
| `connectGitHub()`          | Nango Connect (GitHub App install and repo pick) |
| `listRepos()`              | `GithubRepository` records from the sync         |
| `listIssues(repo)`         | `GithubIssue` and `GithubPullRequest` records    |
| `refresh(repo)`            | on-demand sync trigger                           |
| `askAgent(...)`            | Nango MCP tools, driven by the backend agent     |
| `subscribeToSyncCompleted` | Nango sync webhook, forwarded as SSE             |

## Stack

React 18, Vite 6, TypeScript, and Tailwind CSS v4.
