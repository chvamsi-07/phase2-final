# Gemini API Integration (`GEMINI_INTEGRATION.md`)

Campus Sync uses a **hybrid two-tier classification pipeline**:

1. **Fast Local Classifier (`src/utils/localClassifier.ts`)**: Deterministic multilingual engine supporting English, Telugu, Hindi, and Telugu-English mixed notices. Runs synchronously in `< 1 ms` with zero network calls or API keys.
2. **Optional Server-Side Gemini Enrichment (`server/geminiService.ts`)**: Uses the official `@google/genai` SDK via the Interactions API.

## Implementation Details

- **SDK & Method**: `ai.interactions.create(...)`
- **Model**: `gemini-helium`
- **Privacy**: `store: false` (stateless — no server-side interaction history stored)
- **Structured Output**: `response_format` with `mime_type: 'application/json'` and strict JSON schema (`additionalProperties: false`) for `category`, `title`, `summary`, `subject`, `deadline.{date,time,timezone}`, `confidence`, `requiresConfirmation`, and `language`.
- **Key Handling**: Reads `process.env.GEMINI_API_KEY` exclusively on the server. There is **no** API key input field in the browser UI.
- **No Invented Times**: Prompt rules and `validateGeminiClassificationPayload(...)` both ensure `deadline.time` stays `null` whenever no explicit time appears in the message. Invalid ISO dates (e.g. `2026-02-31`) or out-of-range times (e.g. `25:99`) are stripped to `null`.
- **User Category Lock**: `applyAiClassificationToMessage(...)` refuses to overwrite `category` when `categoryConfirmedByUser === true`.

## API Endpoints

- `GET /api/ai/status` — Returns `{ configured, model, provider, statelessStoreFalse }` without revealing any secret.
- `POST /api/ai/classify`
  - `{ mode: 'local', text, messageId?, referenceTimestamp? }` — Always available offline.
  - `{ text, messageId?, groupName?, referenceTimestamp? }` — Calls Gemini on the server; returns `503` honestly if `GEMINI_API_KEY` is unset, or `502` with real error text on upstream failure.
