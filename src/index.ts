import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import { listCourses } from './tools/courses.js';
import { listAssignments, getAssignment } from './tools/assignments.js';
import { listAnnouncements } from './tools/announcements.js';
import { listUpcoming } from './tools/calendar.js';
import { getSubmission, whoami } from './tools/submissions.js';

const server = new McpServer({
  name: 'canvas-mcp',
  version: '1.0.0',
});

server.tool(
  'list_courses',
  'List all active Canvas LMS courses for the authenticated user. Returns course IDs (required by all other tools), names, course codes, and term names.',
  {},
  async () => {
    const courses = await listCourses();
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(courses, null, 2),
        },
      ],
    };
  }
);

server.tool(
  'list_assignments',
  'List upcoming assignments for a specific Canvas course. Filters to assignments due within a configurable window (default 14 days, max 90). Returns assignment ID, name, due date, points possible, and submission types. Requires a course_id from list_courses.',
  {
    course_id: z.number().int().positive().describe('The Canvas course ID'),
    days_ahead: z
      .number()
      .int()
      .min(1)
      .max(90)
      .default(14)
      .describe('Number of days ahead to look for due assignments (default 14, max 90)'),
  },
  async ({ course_id, days_ahead }) => {
    const assignments = await listAssignments(course_id, days_ahead ?? 14);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(assignments, null, 2),
        },
      ],
    };
  }
);

server.tool(
  'get_assignment',
  'Get full details for a specific Canvas assignment, including a plain-text description (HTML stripped), points possible, submission types, due date, and rubric title if present. Requires course_id and assignment_id.',
  {
    course_id: z.number().int().positive().describe('The Canvas course ID'),
    assignment_id: z.number().int().positive().describe('The Canvas assignment ID'),
  },
  async ({ course_id, assignment_id }) => {
    const assignment = await getAssignment(course_id, assignment_id);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(assignment, null, 2),
        },
      ],
    };
  }
);

server.tool(
  'list_announcements',
  'List recent course announcements from one or more Canvas courses. Returns title, post date, and plain-text body (HTML stripped). Defaults to the last 14 days. Accepts multiple course IDs at once.',
  {
    course_ids: z
      .array(z.number().int().positive())
      .min(1)
      .describe('Array of Canvas course IDs to fetch announcements from'),
    days_back: z
      .number()
      .int()
      .min(1)
      .max(90)
      .default(14)
      .describe('Number of days back to look for announcements (default 14)'),
  },
  async ({ course_ids, days_back }) => {
    const announcements = await listAnnouncements(course_ids, days_back ?? 14);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(announcements, null, 2),
        },
      ],
    };
  }
);

server.tool(
  'list_upcoming',
  'List all upcoming assignment due dates across all courses in a unified calendar view. Returns assignment titles, due dates, course IDs, and points possible for the next 14 days by default.',
  {
    days_ahead: z
      .number()
      .int()
      .min(1)
      .max(90)
      .default(14)
      .describe('Number of days ahead to look for upcoming assignments (default 14)'),
  },
  async ({ days_ahead }) => {
    const events = await listUpcoming(days_ahead ?? 14);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(events, null, 2),
        },
      ],
    };
  }
);

server.tool(
  'get_submission',
  'Get the current user\'s submission status for a specific Canvas assignment. Returns score, grade, submission time, whether it is late or missing, and graded timestamp. Requires course_id and assignment_id.',
  {
    course_id: z.number().int().positive().describe('The Canvas course ID'),
    assignment_id: z.number().int().positive().describe('The Canvas assignment ID'),
  },
  async ({ course_id, assignment_id }) => {
    const submission = await getSubmission(course_id, assignment_id);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(submission, null, 2),
        },
      ],
    };
  }
);

server.tool(
  'whoami',
  'Verify the Canvas API token is valid and return the authenticated user\'s profile: name, email, and login ID. Use this once at setup to confirm credentials are working.',
  {},
  async () => {
    const user = await whoami();
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(user, null, 2),
        },
      ],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write('Canvas MCP server started\n');
}

main().catch((err: unknown) => {
  process.stderr.write(`Fatal error: ${String(err)}\n`);
  process.exit(1);
});
