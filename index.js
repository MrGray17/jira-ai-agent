import express from 'express';
import dotenv from 'dotenv';
import { corsMiddleware } from './src/middleware/cors.js';
import webhookRoutes from './src/routes/webhooks.js';
import { startPolling, getPollingStatus, pollOnce } from './src/services/polling.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json({
  verify: (req, res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(corsMiddleware);

// Routes
app.use(webhookRoutes);

// Manual poll trigger
app.post('/api/poll', async (req, res) => {
  try {
    await pollOnce();
    res.json({ status: 'completed', ...getPollingStatus() });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// Polling status endpoint
app.get('/api/polling-status', (req, res) => {
  res.json(getPollingStatus());
});

// Start server
app.listen(PORT, async () => {
  console.log(`===========================================`);
  console.log(`[Server] Jira AI Agent - Maroc Telecom`);
  console.log(`[Server] Running on port ${PORT}`);
  console.log(`===========================================`);

  // Validate .env
  const jiraUrl = process.env.JIRA_BASE_URL || '';
  const pat = process.env.JIRA_DATA_CENTER_PAT || '';

  if (!jiraUrl || jiraUrl.includes('YOUR_JIRA_DC_URL_HERE')) {
    console.warn('[Config] WARNING: JIRA_BASE_URL not configured in .env');
  }
  if (!pat || pat.includes('YOUR_PERSONAL_ACCESS_TOKEN_HERE')) {
    console.warn('[Config] WARNING: JIRA_DATA_CENTER_PAT not configured in .env');
  }

  // Start polling
  startPolling();
});
