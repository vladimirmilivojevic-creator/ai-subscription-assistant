# Node build of the API for docker compose: the same Hono app as the Worker,
# served by @hono/node-server, talking to the compose Postgres.
# Build from the repository root: docker build -f apps/api/Dockerfile .
FROM node:22-alpine
WORKDIR /repo
COPY package.json package-lock.json ./
# Every workspace manifest, so the lockfile matches; only this one is installed.
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/automation/package.json apps/automation/
RUN npm ci --workspace apps/api
COPY apps/api apps/api
WORKDIR /repo/apps/api
ENV PORT=8787
EXPOSE 8787
USER node
CMD ["npx", "tsx", "scripts/node-server.ts"]
