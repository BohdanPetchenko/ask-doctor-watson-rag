# Development image shared by the API, the web app and the command-line scripts.
# Debian rather than Alpine: onnxruntime-node (local embeddings) ships glibc binaries only.
FROM node:24-trixie-slim

# Nest CLI needs `ps` to stop the old process on hot reload.
RUN apt-get update \
  && apt-get install -y --no-install-recommends procps \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
RUN chown node:node /app
USER node

COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node apps/api/package.json apps/api/
COPY --chown=node:node apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund

COPY --chown=node:node . .
