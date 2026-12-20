# Security & Privacy Architecture (`SECURITY.md`)

## Authentication & Token Handling (`server/auth.ts`)

- **Password Hashing**: `crypto.scrypt` with `N=16384, r=8, p=1` and a unique 16-byte random salt (`scrypt$<salt>$<hex>`). Verified with `crypto.timingSafeEqual`. `passwordHash` is never returned in any API payload.
- **Bearer Tokens**: HMAC-SHA256 signed tokens with 12-hour expiry. Uses `SESSION_SECRET` env var (>= 16 chars) or an ephemeral CSPRNG secret generated on boot when unset (zero hardcoded secrets).
- **Client Storage**: `src/db/campusSyncDb.ts` holds the bearer token **strictly in JS memory** (`setInMemoryAuthToken`), never in `localStorage` or `sessionStorage`.
- **Tampered Tokens**: Any `Authorization: Bearer ...` header that fails signature or expiry checks is immediately rejected with HTTP `401`.

## Role-Based Access Control (RBAC)

- Roles: `student` and `admin`.
- First-run admin setup:
  - When `ADMIN_PASSCODE` is set, `POST /api/auth/claim-admin` validates it via `crypto.timingSafeEqual`.
  - When `ADMIN_PASSCODE` is unset, only the **first** admin account can be claimed; subsequent attempts return HTTP `403`.
- Protected routes:
  - `GET /api/auth/me` — `401` if unauthenticated.
  - `GET /api/audit` — `401` if unauthenticated, `403` if `student`.
  - `GET /api/admin/users` — `401` if unauthenticated, `403` if `student`.
  - `PATCH /api/admin/users/:id/role` — `401` if unauthenticated, `403` if `student`.
  - `GET /api/admin/stats` — `401` if unauthenticated, `403` if `student`.

## Rate Limiting (`server/rateLimit.ts`)

Sliding-window in-memory rate limiters enforce HTTP `429` with `Retry-After` and `X-RateLimit-*` headers across authentication, mutations, AI calls, and admin endpoints.

## Input Validation & SQL Safety

- `server/validation.ts` strictly validates IDs (`^[a-zA-Z0-9_-]+$`), enums, dates, times, emails, passwords (8–128 chars), package allowlist (`com.whatsapp`, `com.whatsapp.w4b`), and payload sizes.
- `server/sqliteDb.ts` uses parameterized prepared statements throughout.

## Non-Sensitive Audit Logging

`audit_logs` records `userId`, `role`, `action`, `recordId`, `result` (`SUCCESS` / `DENIED` / `ERROR`), and scrubbed `metadataJson`. Keys that could carry private message text, passwords, tokens, or notes are explicitly stripped before writing.
