# Database Schema Audit — Sampa Note

## Note

- File: `server/src/models/Note.ts`.
- Fields: userId, groupId, title, subjectId, chapter, section, content (Mixed), html, plainText, tags, favorite, trashed, trashedAt, isTemplate, wordCount, revision, roomGeneration, metadata, timestamps.
- Indexes: userId, groupId, subjectId, favorite, trashed, isTemplate, text index on title/plainText.
- AI metadata stored in `metadata` (aiNoteType, aiPurpose, aiIntensity, aiDraftId, aiProvider, aiPageCount, aiClientToken).
- Suitable for AI document storage; content is flexible TipTap JSON.

## Version

- File: `server/src/models/Version.ts`.
- Fields: noteId, userId, title, content, html, reason, wordCount, createdAt.
- Index: noteId + createdAt desc.
- `MAX_VERSIONS_PER_NOTE = 50`.
- Supports snapshot before AI; rollback depends on versions service (not fully audited).

## Settings

- File: `server/src/models/Settings.ts`.
- One doc per user (unique userId).
- `ai` subdoc: useOwnKey, provider, baseUrl, model, apiKeyEnc, keyHint, fallback, maxTokens, reasoningEffort, defaultNoteDesign, autoVersionBeforeAI.
- Stores encrypted user key and design preset.

## ApiUsage

- File: `server/src/models/ApiUsage.ts`.
- Fields: userId, action, aiModel, promptTokens, completionTokens, totalTokens, coinCost, ip, createdAt.
- Indexes: userId+createdAt desc/asc.
- Used for monthly aggregation.

## CoinWallet

- File: `server/src/models/CoinWallet.ts`.
- Fields: userId (unique), balance, totalEarned, totalSpent.
- One wallet per user.

## Subscription

- File: `server/src/models/Subscription.ts`.
- Fields: userId, planId, status, startDate, endDate, autoRenew, paymentRef, groupId, paidAmount, couponCode, lastOrderId, renewalCount, appliedOrders.
- Indexes: userId+status+endDate, unique lastOrderId (partial).

## Plan

- File: `server/src/models/Plan.ts`.
- Fields: name, slug (unique), priceTomans, interval, target, maxMembers, initialCoins, monthlyApiTokens, features, active, sortOrder.
- Defines monthly token limits.

## User

- File: `server/src/models/User.ts`.
- Fields: name, email (unique), passwordHash, role, blocked, tokenVersion, lastLoginAt, avatar, username (partial unique), emailVerified, googleId (partial unique), marketingOptIn, termsAcceptedAt.
- Standard auth identity.

## AI-related observations

- Drafts are not a DB entity (in-memory only).
- Versioning supports rollback snapshots but cleanup/trimming logic not fully audited.
- AI metadata is free-form in `metadata`.
- No per-block source reference in Note schema.
- No migration needed for legacy notes (`roomGeneration` default 0).

## Assessment

The schema is sufficient for an AI Document Editor at the note level. Draft should become a persistent entity for scalability. Per-block source references would require schema extension (not implemented).
Verified: model files listed above.
Unknown: versions service trimming/rollback implementation (not fully read).
