# Performance & Classifier Evaluation (`PERFORMANCE.md`)

All numbers below come directly from executed scripts on this repository (`data/eval/latest_report.json` and `scripts/benchmark-classifier.ts`).

## Evaluation Dataset Transparency

- **Messages dataset (`data/eval/messages_dataset.json`)**: 200 distinct **synthetic** college messages (156 `dev`, 44 `held_out`, 30 `teluguEnglishMixed`) balanced across all 6 categories (`DEADLINE`, `ASSIGNMENT`, `EXAM`, `CIRCULAR`, `HOLIDAY`, `ANNOUNCEMENT`).
- **Deadlines dataset (`data/eval/deadlines_dataset.json`)**: 50 labelled deadline-extraction cases across EN, TE, HI, and TE-EN, including cases where time is intentionally absent (`null`).
- **Caveat**: Real-world WhatsApp precision/recall should be re-measured on anonymized live student messages after Android field deployment.

## Latest Local Classifier Evaluation (`2026-12-19T09:44:00.611Z`)

- **Overall (200 messages)**: **99.5%** (199/200)
- **Dev split (156 messages)**: **99.4%**
- **Held-out split (44 messages)**: **100%**
- **Telugu-English mixed (30 messages)**: **100%**

| Category | Support | Precision | Recall | F1 |
| --- | --- | --- | --- | --- |
| `DEADLINE` | 33 | 100% | 97% | 98.5% |
| `ASSIGNMENT` | 33 | 100% | 100% | 100% |
| `EXAM` | 33 | 97.1% | 100% | 98.5% |
| `CIRCULAR` | 33 | 100% | 100% | 100% |
| `HOLIDAY` | 33 | 100% | 100% | 100% |
| `ANNOUNCEMENT` | 35 | 100% | 100% | 100% |

## Deadline Extraction Accuracy (50 Cases)

- **Date accuracy**: **100%**
- **Time accuracy**: **100%**
- **Exact match**: **100%**
- **No-invented-time accuracy**: **100%**

## Latency Benchmark (`target < 200 ms`)

Executed via `npm run benchmark:classifier` (1,000 iterations after warm-up on `2026-12-19T09:48:32.253Z`):
- **avg 0.9081 ms**, **median 0.3832 ms**, **p95 1.6337 ms**, **max 56.9102 ms** (meets `< 200 ms` target by > 120× at p95).
- Eval report inline timings (`data/eval/latest_report.json`): **avg 0.428 ms**, **p95 0.522 ms**.
