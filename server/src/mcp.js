import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { Test } from './models/Test.js';
import { Attempt } from './models/Attempt.js';
import { testSummary, attemptSummary, shareUrl } from './api.js';

// ------------------------------------------------------------------
// Small helpers for tool replies
// ------------------------------------------------------------------

// Every tool replies with JSON text that Claude reads
function reply(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

// isError tells Claude the call failed, so it can fix its input and retry
function replyError(message) {
  return { isError: true, content: [{ type: 'text', text: message }] };
}

// Turns a database validation error into one readable sentence for Claude
function describeError(err) {
  if (err.name === 'ValidationError') {
    return 'Validation failed: ' + Object.values(err.errors).map((e) => e.message).join('; ');
  }
  console.error(err);
  return 'Something went wrong while saving. Please try again.';
}

function editUrl(test) {
  return `${process.env.BASE_URL}/tests/${test._id}/edit`;
}

async function findTest(testId) {
  if (!mongoose.isValidObjectId(testId)) return null;
  return Test.findById(testId);
}

// ------------------------------------------------------------------
// Input shapes. The descriptions are what Claude reads to fill them in.
// ------------------------------------------------------------------

const questionInput = z.object({
  text: z.string().min(1).describe('The question shown to the candidate'),
  options: z
    .array(z.string().min(1))
    .min(2)
    .max(6)
    .describe('2 to 6 answer choices. Exactly one must be correct.'),
  correctIndex: z
    .number()
    .int()
    .min(0)
    .describe('Position of the correct option in options, starting at 0'),
  points: z
    .number()
    .int()
    .min(1)
    .max(10)
    .optional()
    .describe('Points for a correct answer. Default 1. Use 2-3 for harder questions.'),
});

const testFields = {
  title: z.string().min(1).describe('Test name, e.g. "Junior Accountant Screening"'),
  role: z.string().min(1).describe('Job role the test is for'),
  description: z.string().optional().describe('Short intro shown to candidates before they start'),
  durationMinutes: z.number().int().min(1).max(180).optional().describe('Time limit. Default 20.'),
  passPercent: z.number().int().min(0).max(100).optional().describe('Pass mark in percent. Default 60.'),
};

// ------------------------------------------------------------------
// The MCP server and its tools (the actions Claude can call)
// ------------------------------------------------------------------

function buildServer() {
  const server = new McpServer({ name: 'skillcheck', version: '1.0.0' });

  // 1. create_test — Claude writes the test, SkillCheck saves it as a draft
  server.registerTool(
    'create_test',
    {
      title: 'Create hiring test',
      description:
        'Create a multiple-choice screening test for a job role in SkillCheck. ' +
        'It is saved as a DRAFT: the recruiter reviews and edits it in SkillCheck, then publishes it ' +
        'to get a link for candidates. Write clear, unambiguous questions with exactly one correct option. ' +
        'Vary which position holds the correct answer.',
      inputSchema: {
        ...testFields,
        questions: z.array(questionInput).min(1).max(50).describe('The questions, in order'),
      },
    },
    async (input) => {
      try {
        const test = await Test.create(input);
        return reply({
          message: 'Draft test saved in SkillCheck. The recruiter can review, edit and publish it here:',
          editUrl: editUrl(test),
          test: testSummary(test),
        });
      } catch (err) {
        return replyError(describeError(err));
      }
    }
  );

  // 2. list_tests — what tests exist and how many candidates took each
  server.registerTool(
    'list_tests',
    {
      title: 'List hiring tests',
      description: 'List all tests in SkillCheck with their status, question count and number of candidates.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      const tests = await Test.find().sort({ updatedAt: -1 });
      const counts = await Attempt.aggregate([{ $group: { _id: '$test', count: { $sum: 1 } } }]);
      const countByTest = new Map(counts.map((c) => [c._id.toString(), c.count]));
      return reply(tests.map((t) => testSummary(t, countByTest.get(t._id.toString()) || 0)));
    }
  );

  // 3. get_test — full test with answers, so Claude can review or improve it
  server.registerTool(
    'get_test',
    {
      title: 'Get a test',
      description: 'Get one test with all its questions, options and correct answers. Use list_tests to find the testId.',
      inputSchema: { testId: z.string().describe('The id from list_tests') },
      annotations: { readOnlyHint: true },
    },
    async ({ testId }) => {
      const test = await findTest(testId);
      if (!test) return replyError('No test found with that id. Call list_tests to see valid ids.');
      return reply({
        id: test._id.toString(),
        title: test.title,
        role: test.role,
        description: test.description,
        durationMinutes: test.durationMinutes,
        passPercent: test.passPercent,
        status: test.status,
        shareUrl: shareUrl(test),
        editUrl: editUrl(test),
        questions: test.questions.map((q) => ({
          text: q.text,
          options: q.options,
          correctIndex: q.correctIndex,
          points: q.points,
        })),
      });
    }
  );

  // 4. update_test — Claude revises a test (e.g. "make question 3 harder")
  //    Publishing stays with the recruiter in the app: Claude cannot publish.
  server.registerTool(
    'update_test',
    {
      title: 'Update a test',
      description:
        'Change an existing test. Send only the fields to change. If you send questions, ' +
        'the full list REPLACES the old one, so call get_test first and send every question. ' +
        'This cannot publish a test; the recruiter publishes it in SkillCheck.',
      inputSchema: {
        testId: z.string().describe('The id from list_tests'),
        title: testFields.title.optional(),
        role: testFields.role.optional(),
        description: testFields.description,
        durationMinutes: testFields.durationMinutes,
        passPercent: testFields.passPercent,
        questions: z.array(questionInput).min(1).max(50).optional().describe('Full replacement question list'),
      },
    },
    async ({ testId, ...changes }) => {
      const test = await findTest(testId);
      if (!test) return replyError('No test found with that id. Call list_tests to see valid ids.');
      try {
        for (const [field, value] of Object.entries(changes)) {
          if (value !== undefined) test[field] = value;
        }
        await test.save();
        return reply({ message: 'Test updated.', editUrl: editUrl(test), test: testSummary(test) });
      } catch (err) {
        return replyError(describeError(err));
      }
    }
  );

  // 5. get_results — ranked candidates, so the recruiter can ask Claude "who should I interview?"
  server.registerTool(
    'get_results',
    {
      title: 'Get candidate results',
      description:
        'Get candidates who took a test, ranked by score (highest first, then fastest). ' +
        'Includes pass/fail, time taken, whether they went over time, and the recruiter decision.',
      inputSchema: {
        testId: z.string().describe('The id from list_tests'),
        limit: z.number().int().min(1).max(200).optional().describe('How many top candidates. Default 50.'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ testId, limit = 50 }) => {
      const test = await findTest(testId);
      if (!test) return replyError('No test found with that id. Call list_tests to see valid ids.');
      const attempts = await Attempt.find({ test: test._id })
        .sort({ percent: -1, timeTakenSeconds: 1 })
        .limit(limit);
      const total = await Attempt.countDocuments({ test: test._id });
      return reply({
        test: testSummary(test, total),
        candidates: attempts.map(attemptSummary),
      });
    }
  );

  return server;
}

// ------------------------------------------------------------------
// HTTP handler for /mcp
// ------------------------------------------------------------------

function keyIsValid(req) {
  // Key comes from the URL (?key=...), or an "Authorization: Bearer ..." header
  const header = req.get('authorization') || '';
  const provided = req.query.key || (header.startsWith('Bearer ') ? header.slice(7) : '');
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(process.env.MCP_KEY));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// POST /mcp — Claude sends every request here.
// Stateless: a fresh server + transport per request, so nothing is kept in memory
// between calls and the app can restart or scale without breaking Claude's connection.
export async function handleMcp(req, res) {
  if (!keyIsValid(req)) {
    return res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Invalid or missing SkillCheck MCP key' },
      id: null,
    });
  }

  const server = buildServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => {
    transport.close();
    server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('MCP error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal server error' },
        id: null,
      });
    }
  }
}

// GET and DELETE /mcp are only used by stateful servers; we reply "not allowed"
export function mcpNotAllowed(req, res) {
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Method not allowed' },
    id: null,
  });
}