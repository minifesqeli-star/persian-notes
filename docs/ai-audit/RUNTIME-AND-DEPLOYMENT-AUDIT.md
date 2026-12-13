# Runtime and Deployment Audit — Sampa Note

## Versions

- Node.js: v20.20.2 (server)
- npm: 10.8.2
- TypeScript: 5.5.4 (server/client)
- React: 18.3.1
- TipTap: 2.6.6 (core), 3.31.3 (font-family)
- Mongoose: 8.5.2
- MongoDB: local (127.0.0.1), version not verified
- Express: 4.19.2
- Zod: 3.23.8

## Build

- Client: `tsc --noEmit && vite build`
- Server: `tsc`
- Root: builds client only; server built separately.

## Deployment

- Service: `persian-notes.service` (systemd), active.
- Port: 4000 (from .env).
- Also present: Dockerfile, docker-compose.yml, deploy/, DEPLOY-*.md.
- MongoDB local.

## Workers/processes

- Single Node process.
- WebSocket collab hub attached to HTTP server.
- No separate worker or queue.

## Timeouts

- OpenAI: `OPENAI_TIMEOUT_MS` (default 60000).
- Provider requests: 5–120s (SSRF guard).
- STT: provider timeout.
- Voice proofread: config timeout.

## Resource limits

- Not explicitly configured in code.
- In-memory draft/cache maps have no size cap except STT/proofread caches.

## Environment

- `.env` present at project root (keys redacted in this audit).
- `NODE_ENV` and `AI_PROVIDER` set (values not disclosed).

## Production state

- Live service is active and health endpoint returns 200 (observed earlier).
- Production MongoDB state was not inspected.

Verified: package.json files, env.ts, systemctl status, node version.
Unknown: MongoDB version, resource limits, worker architecture beyond single process.
Assessment: single-process deployment; in-memory state is a scaling risk.
