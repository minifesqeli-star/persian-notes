# Embedding and RAG Strategy — Sampa Note

## 1. Status

DEFERRED: not required for the initial AI Document Editor architecture.

## 2. Future use cases

- Retrieving relevant sections from uploaded sources.
- Working with large documents.
- Referencing previously imported materials.
- Grounded generation.
- Cross-document search.
- Source-aware AI editing.

## 3. Technology comparison

- MongoDB vector search: possible if deployment supports it; keep primary DB.
- PostgreSQL + pgvector: requires second database; avoid unless justified.
- Dedicated vector database: adds operational complexity; defer.

## 4. Recommendation

PROPOSED TARGET: defer vector storage until source intelligence and document scale justify it. Design interfaces so retrieval can be added later.

## 5. Data model (future)

- `SourceChunk`: text, embedding, metadata, sourceRef, userId.
- Retrieval service with metadata filtering and user isolation.