# The automation worker as a frozen image: Playwright and Chromium pinned to
# one version, so a run today and a run next month use the same browser.
# Build from the repository root: docker build -f apps/automation/Dockerfile .
FROM mcr.microsoft.com/playwright:v1.65.2-noble
WORKDIR /repo
COPY package.json package-lock.json ./
# Every workspace manifest, so the lockfile matches; only this one is installed.
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/automation/package.json apps/automation/
RUN npm ci --workspace apps/automation
COPY apps/automation apps/automation
WORKDIR /repo/apps/automation
ENTRYPOINT ["npx", "tsx", "src/cli.ts"]
