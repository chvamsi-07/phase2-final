# Setup Guide (`SETUP.md`)

## Prerequisites

- **Node.js >= 22.0.0** (uses built-in `node:sqlite` `DatabaseSync` and `node:test`)
- **npm** (bundled with Node.js)
- Optional for Gemini server-side enrichment: `GEMINI_API_KEY`
- Optional for Android native builds: Android Studio, JDK 17+, Capacitor Android platform (`android/`)

## One-Command Setup

```bash
npm run setup
```

`scripts/setup.sh` verifies Node 22+, installs `node_modules` if missing, copies `.env.example` to `.env` if absent (without overwriting an existing `.env`), runs `npm run lint`, `npm run build`, and `npm test`.

## Environment Variables (`.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Optional | Enables server-side Gemini classification (`POST /api/ai/classify` when `mode !== 'local'`). Never exposed to the browser. |
| `ADMIN_PASSCODE` | Optional | When set, protects `POST /api/auth/claim-admin` with a timing-safe passcode check. When unset, only the **first** admin account can be claimed. |
| `SESSION_SECRET` | Optional | HMAC-SHA256 signing secret (>= 16 chars) for bearer tokens. Falls back to an ephemeral in-memory CSPRNG secret per server process when unset. |
| `PORT` | Optional | HTTP port (defaults to `3000`). |
| `DATA_DIR` / DB path | Automatic | Stores `data/campus-sync.db` (falls back to `os.tmpdir()` if workspace directory is read-only). |

## Useful Commands

| Command | Action |
| --- | --- |
| `npm run dev` | Start Express + Vite dev server on port `3000` |
| `npm run build` | Build frontend (`dist/`) and bundled Node server (`server.js`) |
| `npm start` | Start production server (`NODE_ENV=production node server.js`) |
| `npm run lint` | Run `tsc --noEmit` |
| `npm test` | Run unit + live HTTP integration tests |
| `npm run test:coverage` | Run tests with Node experimental coverage report |
| `npm run eval:classifier` | Evaluate local classifier on 200 messages + 50 deadline cases |
| `npm run benchmark:classifier` | Benchmark local classifier latency over 1,000 iterations |
