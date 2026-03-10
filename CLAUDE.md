# Canvas MCP Server

An MCP server that exposes UBC Canvas LMS data as tools consumable by Claude Desktop,
Claude Code, n8n AI Agent nodes, or any MCP-compatible client.

```
  AI Agent / Claude Desktop / n8n
           │ MCP tool calls
           ▼
     canvas-mcp (this server)
           │ REST
           ▼
 https://ubc.instructure.com/api/v1/
```

This server is **read-only infrastructure**. It surfaces Canvas data; it has no opinions
about what to do with it.

---

## Phase 0 — Explore First

Before writing a line of code:

1. Run `ls`, `cat package.json` (if present) to understand existing state.
2. Check for `.env.example`, `README`, any prior scaffold.
3. Confirm latest `@modelcontextprotocol/sdk` version and import patterns from npm.
4. Review the Canvas API resource list at:
   `https://canvas.instructure.com/doc/api/all_resources.html`
   Focus on: Courses, Assignments, Submissions, Announcements, Calendar Events, Users/Self.
5. Summarise findings before scaffolding. Do not proceed to Phase 1 until done.

---

## Phase 1 — Project Scaffold

```
canvas-mcp/
├── src/
│   ├── index.ts            # MCP server entry point
│   ├── canvas-client.ts    # Typed Canvas REST client
│   └── tools/
│       ├── courses.ts
│       ├── assignments.ts
│       ├── announcements.ts
│       ├── submissions.ts
│       └── calendar.ts
├── .env.example
├── package.json            # "type": "module"
├── tsconfig.json           # strict: true
└── README.md
```

```bash
npm init -y
npm install @modelcontextprotocol/sdk dotenv
npm install -D typescript @types/node ts-node
```

---

## Phase 2 — Canvas Client

`canvas-client.ts` exports a single authenticated fetch wrapper:

```ts
const canvasGet = async (path: string, params?: Record<string, string>) => { ... }
```

Requirements:
- Reads `CANVAS_TOKEN` and `CANVAS_BASE_URL` from `.env`
- **Pagination is mandatory** — Canvas caps at 10–100 items/page. Follow `Link: <next>` headers automatically. Do not return partial results.
- Throws descriptive errors on non-2xx. Include status code and path in the error message.
- Returns typed JSON.
- Token **never logged**. Redact `Authorization` header from any debug output.

---

## Phase 3 — Tools to Implement

Each tool needs a clear `description` — this is what the AI agent reads to decide when to
call it. Write descriptions as though briefing a smart colleague who has never seen Canvas.

### Core tools

| Tool | Endpoint | Notes |
|---|---|---|
| `list_courses` | `GET /courses` | Active enrollment only (`enrollment_state=active`). Return: id, name, course_code, term name. Course IDs are required by all other tools. |
| `list_assignments` | `GET /courses/:course_id/assignments` | Filter to `due_at ≥ today` by default. Accept optional `days_ahead` param (default 14, max 90). Return: id, name, due_at, points_possible, submission_types, course_id. |
| `get_assignment` | `GET /courses/:course_id/assignments/:assignment_id` | Full detail. Strip HTML from `description` before returning — plain text only. Return rubric link if present. |
| `list_announcements` | `GET /announcements?context_codes[]=course_N` | Accept array of course IDs. Last 14 days by default. Return: title, posted_at, plain-text body (strip HTML), course_id. |
| `list_upcoming` | `GET /calendar_events` | `type=assignment`, next 14 days. Unified view across all courses. |
| `get_submission` | `GET /courses/:course_id/assignments/:assignment_id/submissions/self` | Returns: score, grade, submitted_at, late (bool), missing (bool), graded_at. |
| `whoami` | `GET /users/self` | name, email, login_id. Use once at setup to verify the token is valid. |

### HTML stripping

For any field that may contain HTML (assignment descriptions, announcement bodies):
strip tags, decode HTML entities, collapse whitespace. Return clean plain text.
A 2000-character assignment description should be readable as a text block.

---

## Phase 4 — MCP Server Wiring

`index.ts`:
1. Instantiate `McpServer` from `@modelcontextprotocol/sdk/server/mcp.js`
2. Register all tools via `server.tool(name, schema, handler)`
3. Connect via `StdioServerTransport`
4. **Log startup to stderr, not stdout.** Stdout is the MCP wire. Anything on stdout that
   isn't valid MCP protocol will corrupt the connection silently.

---

## Phase 5 — Integration Configs

### .env.example
```
CANVAS_TOKEN=your_personal_access_token_here
CANVAS_BASE_URL=https://ubc.instructure.com/api/v1
```

### Claude Desktop
```json
{
  "mcpServers": {
    "canvas": {
      "command": "node",
      "args": ["dist/index.js"],
      "cwd": "/absolute/path/to/canvas-mcp",
      "env": { "CANVAS_TOKEN": "your_token" }
    }
  }
}
```

### n8n AI Agent node
Add this server as an MCP tool source in any AI Agent node that needs Canvas data.
The agent can then call `list_assignments`, filter results, and pipe them to downstream
services (task managers, calendars, notification systems) in the same workflow.

---

## Constraints — Non-Negotiable

**No writes, ever.** GET only. Do not implement any tool that POSTs, PATCHes, or DELETEs.
This server never touches submissions, drafts, or any write surface. If you find yourself
implementing a write, stop.

**No submission drafting.** Academic integrity makes the risk asymmetric. The Canvas
submission API is permanently out of scope.

**Token hygiene.** A personal token reads grades, submissions, and course communications.
It must:
- Never appear in logs, workflow outputs, or error messages
- Be rotated annually
- Live only in `.env` (which is in `.gitignore`)

**Pagination is not optional.** A course with 40 assignments will silently return 10 without
it. Every list endpoint must follow `Link: next` headers until exhausted.

**TypeScript strict mode.** `"strict": true` in tsconfig. No `any`.

**ES modules.** `"type": "module"` in package.json. Use `.js` extensions in all imports.

---

## Definition of Done

- [ ] `npm run build` completes without type errors
- [ ] `node dist/index.js` handshakes correctly when probed via MCP inspector
- [ ] `list_courses` returns live data against a real token
- [ ] `list_assignments` filters to future due dates and handles multi-page responses
- [ ] `list_announcements` works across multiple course IDs simultaneously
- [ ] `get_assignment` returns stripped plain-text description (no HTML tags)
- [ ] `get_submission` returns grade + late/missing flags
- [ ] Token never appears in any log output
- [ ] README includes: setup steps, token generation, Claude Desktop config, n8n usage note
- [ ] `.env` in `.gitignore`; `.env.example` present

---

## Token Generation

> Canvas → Account (top-left avatar) → Settings → Approved Integrations → **+ New Access Token**
> Give it a descriptive purpose. No forced expiry unless you want to enforce rotation.

---

## Known Risks

**Token scope:** A personal token reads grades, submissions, and course communications.
Revoke immediately if the host is compromised. Never echo it in logs or workflow outputs.

**Rate limits:** Undocumented but real. Polling workflows (nightly syncs, grade monitors)
should add a small delay between paginated requests if 403s appear.

**Announcement parsing:** Pattern-matching for things like class cancellations is the
consuming agent's job. This server returns clean text; interpretation is out of scope.

---

## If You Get Stuck

- MCP SDK: `https://modelcontextprotocol.io/docs`
- Canvas API live explorer: `https://ubc.instructure.com/doc/api/live` (requires UBC login)
- Pagination: `response.headers.get('link')` → parse for `rel="next"` URL
- n8n MCP tool node: `https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.toolmcp/`
