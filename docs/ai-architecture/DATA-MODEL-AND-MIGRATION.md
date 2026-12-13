# Data Model and Migration — Sampa Note

## 1. Retain

- `Note`, `Version`, `Settings`, `ApiUsage`, `CoinWallet`, `Subscription`, `Plan`, `User`.

## 2. Extend

- `Note.metadata`: add optional AI and source fields.
- `ApiUsage`: add actual token usage and provider cost.
- `CoinWallet`: improve atomic updates.

## 3. New entities (candidates)

- `AIJob`
- `AIDraft`
- `SourceDocument`
- `SourceChunk`
- `DocumentBlockSourceReference`

## 4. Migration principles

- No destructive migrations.
- Add optional fields.
- Preserve existing notes.
- Rollback by reverting code and keeping old fields.

## 5. Indexes

- Job: ownerId + status + createdAt.
- Draft: ownerId + createdAt.
- SourceChunk: userId + sourceRef.