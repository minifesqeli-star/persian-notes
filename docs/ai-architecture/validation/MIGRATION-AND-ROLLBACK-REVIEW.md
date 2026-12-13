# Migration and Rollback Review — Sampa Note

## 1. Gateway migration

- Migrate routes one by one.
- Keep response shapes unchanged.
- Rollback by reverting route registration.

## 2. Draft persistence migration

- Add persistent store behind the same interface.
- Keep in-memory store during transition.
- Rollback by disabling persistent store.

## 3. Billing migration

- Add usage event ledger alongside existing `ApiUsage`.
- Do not remove old fields initially.
- Rollback by ignoring new fields.

## 4. Source intelligence migration

- Add backend processing behind feature flags.
- Keep client parsing as fallback.
- Rollback by disabling backend path.

## 5. Database compatibility

- Add optional fields only.
- No destructive migrations.
- Existing notes remain valid.