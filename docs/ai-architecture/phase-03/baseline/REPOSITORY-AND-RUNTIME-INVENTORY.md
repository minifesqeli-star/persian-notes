# Repository and Runtime Inventory

## 1. Project Structure (`CONFIRMED`)
Monorepo managed by npm workspaces (`package.json:L6-9`):
- `client/` — React + Vite + TipTap + Yjs SPA (`client/package.json`)
- `server/` — Express + Mongoose + TypeScript + WebSocket (`ws`/Yjs) API & SPA server (`server/package.json`)
- `scripts/` — `preflight.mjs`, `deploy-smoke.mjs` (`package.json:L12,L19`)
- `docs/` — `docs/ai-audit/`, `docs/ai-architecture/`, `docs/ai-architecture/validation/`, `docs/seo-geo/`

## 2. Runtime & Tooling Versions (`CONFIRMED`)
- **Node.js:** `v20.20.2` (engine requirement `>=18` in `package.json:L24`)
- **npm:** `10.8.2`
- **TypeScript:** `^5.5.4` (both `server` and `client`)
- **MongoDB (`mongod`):** `db version v7.0.15` (system binary `/usr/bin/mongod`; `mongosh` CLI not installed)
- **Key Server Dependencies (`server/package.json`):** `express ^4.19.2`, `mongoose ^8.5.2`, `zod ^3.23.8`, `jsonwebtoken ^9.0.2`, `bcryptjs ^2.4.3`, `cors ^2.8.5`, `dotenv ^16.4.5`, `ws ^8.18.0`, `yjs ^13.6.18`, `y-protocols ^1.0.6`, `tsx ^4.16.2`, `supertest ^7.2.2`, `mongodb-memory-server ^10.0.0`.
- **Key Client Dependencies (`client/package.json`):** `react ^18.3.1`, `react-router-dom ^6.26.0`, `@tiptap/core ^2.6.6` (plus `@tiptap/extension-*` 2.6.6, `@tiptap/extension-font-family ^3.31.3`), `yjs ^13.6.18`, `y-prosemirror ^1.3.7`, `katex ^0.16.11`, `framer-motion ^11.18.2`, `vite ^5.4.0`.

## 3. Build & Deployment (`CONFIRMED`)
- **Systemd Unit (`/etc/systemd/system/persian-notes.service`):**
  - `WorkingDirectory=/opt/persian-notes`
  - `Environment=NODE_ENV=production`, `Environment=PORT=4000`
  - `ExecStart=/usr/bin/node server/dist/index.js`
  - `Requires=mongod.service`
- **Express App Factory (`server/src/app.ts:L54-70`):** `createApp({ serveClient })` serves `client/dist/` when `serveClient !== false`, mounts `express.json({ limit: '20mb' })`, and restricts CORS to `CORS_ORIGINS` allowlist (`origin: false` same-origin when unset).

## 4. Exact Commands (`CONFIRMED`)
- **Install dependencies (do not run in audit):** `npm ci` / `npm install`
- **Build frontend:** `npm run build` or `npm run build -w client` (`tsc --noEmit && vite build`)
- **Build backend:** `npm run build -w server` (`tsc`)
- **Typecheck both:** `npm run typecheck` (`npm run typecheck -w server && npm run typecheck -w client`)
- **Client checks:** `npm run test:insert -w client`, `npm run test:review -w client`
- **Server test scripts (`server/package.json:L12-17`):** `test:groups`, `test:ainotes`, `test:admin`, `test:billing`, `test:treediagram`, `test:proposals` (run via `tsx --test --test-timeout=120000`).
- **Linting:** No ESLint/Prettier script exists in root, `server/package.json`, or `client/package.json` (`CONFIRMED`).

## 5. Background Processing (`CONFIRMED`)
- No external job queue (BullMQ/Agenda/Redis) exists. Background work consists of in-process timers (`setTimeout`/`setInterval` in `collab/` room flush and `jobs.ts` lazy `sweep()` on draft read/write).
