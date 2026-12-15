# syntax=docker/dockerfile:1
# Multi-stage build for پرشین‌نوت (persian-notes)
#   build:   npm ci (workspaces) → tsc (server) + vite (client)
#   runtime: prod deps + compiled output only; Express serves client/dist itself

FROM node:24-bookworm-slim AS build
WORKDIR /app
# mongodb-memory-server must never try to download a mongod at install time
# (the production DB is the compose `mongo` service; fallback is disabled)
ENV MONGOMS_DISABLE_POSTINSTALL=1
COPY package.json package-lock.json ./
COPY server/package.json server/package.json
COPY client/package.json client/package.json
RUN npm ci
COPY server/ server/
COPY client/ client/
RUN npm run build -w server && npm run build -w client

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/server/package.json server/package.json
COPY --from=build /app/client/package.json client/package.json
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/client/dist client/dist
EXPOSE 4000
USER node
CMD ["node", "server/dist/index.js"]
