/**
 * HTTP entry point for serverless / cloud deployments.
 *
 * Uses Hono + WebStandardStreamableHTTPServerTransport so the same file works
 * on every runtime:
 *   • Node.js (via @hono/node-server)  →  npm run start:http
 *   • Cloudflare Workers               →  export default { fetch: app.fetch }
 *   • Vercel Edge / Deno Deploy / Bun  →  same export
 *
 * Each POST /mcp request spins up a fresh McpServer (stateless mode).
 * The Canvas token is read from the CANVAS_TOKEN environment variable.
 *
 * For multi-user deployments you can forward per-user tokens via the
 * X-Canvas-Token request header — see the comment in canvas-client.ts.
 */

import 'dotenv/config';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createMcpServer } from './create-server.js';

export const app = new Hono();

// Allow MCP clients from any origin (adjust to your own domain in production).
app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowHeaders: [
      'Content-Type',
      'mcp-session-id',
      'Last-Event-ID',
      'mcp-protocol-version',
    ],
    exposeHeaders: ['mcp-session-id', 'mcp-protocol-version'],
  })
);

app.get('/health', (c) => c.json({ status: 'ok' }));

// Stateless MCP endpoint: new server + transport per request.
app.all('/mcp', async (c) => {
  const transport = new WebStandardStreamableHTTPServerTransport();
  const server = createMcpServer();
  await server.connect(transport);
  return transport.handleRequest(c.req.raw);
});

// ── Node.js runner (skipped when the file is imported as a module, e.g. on
//    Cloudflare Workers where you just re-export `app.fetch`). ──────────────
if (process.env.MCP_RUNTIME !== 'edge') {
  const { serve } = await import('@hono/node-server');
  const port = Number(process.env.PORT ?? 3000);
  serve({ fetch: app.fetch, port }, () => {
    process.stderr.write(`Canvas MCP HTTP server listening on port ${port}\n`);
    process.stderr.write(`  Health : http://localhost:${port}/health\n`);
    process.stderr.write(`  MCP    : http://localhost:${port}/mcp\n`);
  });
}
