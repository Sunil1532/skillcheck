import express from 'express';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDB } from './db.js';
import { authRouter } from './auth.js';
import { apiRouter } from './api.js';
import { handleMcp, mcpNotAllowed } from './mcp.js';

// Stop early with a clear message if a setting is missing
const REQUIRED = ['MONGODB_URI', 'BASE_URL', 'ADMIN_EMAIL', 'ADMIN_PASSWORD', 'SESSION_SECRET', 'MCP_KEY'];
const missing = REQUIRED.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Missing settings: ${missing.join(', ')}. Add them to server/.env (or the host's environment).`);
  process.exit(1);
}

const app = express();

// The live host sits behind a proxy that handles HTTPS
app.set('trust proxy', 1);

// Read JSON request bodies (req.body) and signed cookies (req.signedCookies)
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser(process.env.SESSION_SECRET));

// Health check, used by the host to know the app is running
app.get('/health', (req, res) => res.json({ ok: true }));

// Recruiter login + the REST API for the React pages
app.use('/api/auth', authRouter);
app.use('/api', apiRouter);
app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route' }));

// The endpoint Claude connects to
app.post('/mcp', handleMcp);
app.get('/mcp', mcpNotAllowed);
app.delete('/mcp', mcpNotAllowed);

// In production, serve the built React app (client/dist) from this same server.
// Any other path returns index.html so React Router can show the right page.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

// Connect to the database first, then start accepting requests
const PORT = process.env.PORT || 3000;
try {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`SkillCheck API running on port ${PORT}`);
    console.log(`App:     ${process.env.BASE_URL}`);
    console.log(`MCP URL: ${process.env.BASE_URL}/mcp?key=<your MCP_KEY>`);
  });
} catch (err) {
  console.error('Could not start SkillCheck:', err.message);
  process.exit(1);
}