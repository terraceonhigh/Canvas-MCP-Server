# Stage 1: build
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# Stage 2: runtime
FROM node:20-alpine AS runtime
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist

# ── Transport selection ───────────────────────────────────────────────────────
# Default: stdio (for Claude Desktop / Claude Code / n8n local).
#   docker run -i canvas-mcp
#
# HTTP (for serverless / cloud deployments):
#   docker run -e MCP_TRANSPORT=http -p 3000:3000 canvas-mcp
#
# The HTTP server also honours PORT (default 3000).
# ─────────────────────────────────────────────────────────────────────────────

ENV MCP_TRANSPORT=stdio

CMD if [ "$MCP_TRANSPORT" = "http" ]; then \
      node dist/http.js; \
    else \
      node dist/index.js; \
    fi
