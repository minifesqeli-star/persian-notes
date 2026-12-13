# Observability and Test Strategy — Sampa Note

## 1. Observability

- Structured logs.
- Request IDs.
- Job IDs.
- Provider and model metadata.
- Latency.
- Token usage.
- Cost.
- Retry counts.
- Failure categories.
- Queue health.
- Job completion rates.

Never log API keys or sensitive document content.

## 2. Testing

- Unit tests.
- Integration tests.
- API tests.
- Editor integration tests.
- RTL and Persian tests.
- PDF import tests.
- Provider contract tests.
- Billing tests.
- Job lifecycle tests.
- Concurrency tests.
- Collaboration tests.
- End-to-end tests.

## 3. MongoMemoryServer issue

AUDIT FINDING: DB-dependent tests failed to download MongoDB binaries. PROPOSED TARGET: use a local MongoDB instance or a pre-cached binary in CI.

## 4. Persian/RTL tests

Add tests for mixed RTL/LTR, Persian digits, tables, and formulas.