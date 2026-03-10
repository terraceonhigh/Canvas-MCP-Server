/**
 * Standalone Canvas agent — no server required.
 *
 * Calls the Canvas REST API directly via tool-use, running entirely in this
 * process. Works with any OpenAI-compatible or Anthropic-compatible provider:
 *
 *   ANTHROPIC_API_KEY=...  node dist/agent.js   # Claude (default)
 *   OPENAI_API_KEY=...     node dist/agent.js   # GPT-4o
 *
 * Set LLM_MODEL to override the default model for your chosen provider.
 */

import 'dotenv/config';
import * as readline from 'readline';
import { generateText, tool, type CoreMessage, type LanguageModel } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { z } from 'zod';

import { listCourses } from './tools/courses.js';
import { listAssignments, getAssignment } from './tools/assignments.js';
import { listAnnouncements } from './tools/announcements.js';
import { listUpcoming } from './tools/calendar.js';
import { getSubmission, whoami } from './tools/submissions.js';

// ---------------------------------------------------------------------------
// Provider selection — determined entirely by which env key is present
// ---------------------------------------------------------------------------

function resolveModel(): LanguageModel {
  if (process.env.OPENAI_API_KEY) {
    const model = process.env.LLM_MODEL ?? 'gpt-4o';
    process.stderr.write(`Using OpenAI provider (model: ${model})\n`);
    return createOpenAI()('gpt-4o') as LanguageModel;
  }
  if (process.env.ANTHROPIC_API_KEY) {
    const model = process.env.LLM_MODEL ?? 'claude-sonnet-4-6';
    process.stderr.write(`Using Anthropic provider (model: ${model})\n`);
    return createAnthropic()(model) as LanguageModel;
  }
  throw new Error(
    'No AI provider key found.\n' +
    'Set one of: OPENAI_API_KEY, ANTHROPIC_API_KEY\n' +
    'Optionally set LLM_MODEL to override the default model.'
  );
}

// ---------------------------------------------------------------------------
// Tool definitions — identical semantics to the MCP server (src/index.ts)
// ---------------------------------------------------------------------------

const canvasTools = {
  list_courses: tool({
    description:
      'List all active Canvas LMS courses for the authenticated user. ' +
      'Returns course IDs (required by all other tools), names, course codes, and term names.',
    parameters: z.object({}),
    execute: async () => listCourses(),
  }),

  list_assignments: tool({
    description:
      'List upcoming assignments for a specific Canvas course. Filters to assignments ' +
      'due within a configurable window (default 14 days, max 90). Returns assignment ID, ' +
      'name, due date, points possible, and submission types. Requires a course_id from list_courses.',
    parameters: z.object({
      course_id: z.number().int().positive().describe('The Canvas course ID'),
      days_ahead: z
        .number()
        .int()
        .min(1)
        .max(90)
        .default(14)
        .describe('Number of days ahead to look for due assignments (default 14, max 90)'),
    }),
    execute: async ({ course_id, days_ahead }) =>
      listAssignments(course_id, days_ahead ?? 14),
  }),

  get_assignment: tool({
    description:
      'Get full details for a specific Canvas assignment, including a plain-text ' +
      'description (HTML stripped), points possible, submission types, due date, and ' +
      'rubric title if present. Requires course_id and assignment_id.',
    parameters: z.object({
      course_id: z.number().int().positive().describe('The Canvas course ID'),
      assignment_id: z.number().int().positive().describe('The Canvas assignment ID'),
    }),
    execute: async ({ course_id, assignment_id }) =>
      getAssignment(course_id, assignment_id),
  }),

  list_announcements: tool({
    description:
      'List recent course announcements from one or more Canvas courses. Returns ' +
      'title, post date, and plain-text body (HTML stripped). Defaults to the last ' +
      '14 days. Accepts multiple course IDs at once.',
    parameters: z.object({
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
    }),
    execute: async ({ course_ids, days_back }) =>
      listAnnouncements(course_ids, days_back ?? 14),
  }),

  list_upcoming: tool({
    description:
      'List all upcoming assignment due dates across all courses in a unified calendar ' +
      'view. Returns assignment titles, due dates, course IDs, and points possible for ' +
      'the next 14 days by default.',
    parameters: z.object({
      days_ahead: z
        .number()
        .int()
        .min(1)
        .max(90)
        .default(14)
        .describe('Number of days ahead to look for upcoming assignments (default 14)'),
    }),
    execute: async ({ days_ahead }) => listUpcoming(days_ahead ?? 14),
  }),

  get_submission: tool({
    description:
      "Get the current user's submission status for a specific Canvas assignment. " +
      'Returns score, grade, submission time, whether it is late or missing, and ' +
      'graded timestamp. Requires course_id and assignment_id.',
    parameters: z.object({
      course_id: z.number().int().positive().describe('The Canvas course ID'),
      assignment_id: z.number().int().positive().describe('The Canvas assignment ID'),
    }),
    execute: async ({ course_id, assignment_id }) =>
      getSubmission(course_id, assignment_id),
  }),

  whoami: tool({
    description:
      "Verify the Canvas API token is valid and return the authenticated user's " +
      'profile: name, email, and login ID. Use this once at setup to confirm credentials.',
    parameters: z.object({}),
    execute: async () => whoami(),
  }),
};

// ---------------------------------------------------------------------------
// Agentic loop — multi-step tool calls until the model stops
// ---------------------------------------------------------------------------

async function chat(
  model: LanguageModel,
  messages: CoreMessage[]
): Promise<string> {
  const { text } = await generateText({
    model,
    tools: canvasTools,
    messages,
    maxSteps: 10,
    system:
      'You are a helpful assistant with access to the Canvas LMS API. ' +
      'Use the provided tools to look up course, assignment, announcement, ' +
      'submission, and calendar data for the authenticated user. ' +
      'Always call tools to get live data rather than guessing.',
  });
  return text;
}

// ---------------------------------------------------------------------------
// REPL entry point
// ---------------------------------------------------------------------------

async function main() {
  const model = resolveModel();
  const messages: CoreMessage[] = [];

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: '> ',
  });

  process.stderr.write('Canvas agent ready. Type your question (Ctrl+C to quit).\n\n');
  rl.prompt();

  rl.on('line', async (input: string) => {
    const trimmed = input.trim();
    if (!trimmed) {
      rl.prompt();
      return;
    }

    messages.push({ role: 'user', content: trimmed });

    try {
      const reply = await chat(model, messages);
      console.log(`\n${reply}\n`);
      messages.push({ role: 'assistant', content: reply });
    } catch (err: unknown) {
      console.error(`Error: ${String(err)}\n`);
    }

    rl.prompt();
  });

  rl.on('close', () => {
    process.stderr.write('Goodbye.\n');
    process.exit(0);
  });
}

main().catch((err: unknown) => {
  process.stderr.write(`Fatal: ${String(err)}\n`);
  process.exit(1);
});
