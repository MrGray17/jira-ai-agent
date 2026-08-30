import express from 'express';
import dotenv from 'dotenv';
import { corsMiddleware } from './src/middleware/cors.js';
import webhookRoutes from './src/routes/webhooks.js';
import apiRoutes from './src/routes/api.js';
import { startPolling, getPollingStatus, pollOnce } from './src/services/polling.js';
import { testConnection, initializeDatabase } from './src/db.js';
import logger from './src/logger.js';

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
app.use(apiRoutes);

// Manual poll trigger
app.post('/api/poll', async (req, res) => {
  try {
    const result = await pollOnce();
    res.json({ result, polling: getPollingStatus() });
  } catch (err) {
    logger.error({ err }, 'Manual poll failed');
    res.status(500).json({
      status: 'error',
      operation: err.operation || 'poll',
      jiraStatus: err.status || null,
      error: err.message,
    });
  }
});

// Polling status endpoint
app.get('/api/polling-status', (req, res) => {
  res.json(getPollingStatus());
});

// Start server
app.listen(PORT, async () => {
  logger.info('===========================================');
  logger.info('Jira AI Agent - Maroc Telecom');
  logger.info(`Running on port ${PORT}`);
  logger.info('===========================================');

  // Validate .env
  const jiraUrl = process.env.JIRA_BASE_URL || '';
  const pat = process.env.JIRA_DATA_CENTER_PAT || '';
  const username = process.env.JIRA_USERNAME || '';
  const password = process.env.JIRA_PASSWORD || '';

  if (!jiraUrl || jiraUrl.includes('YOUR_JIRA_DC_URL_HERE')) {
    logger.warn('JIRA_BASE_URL not configured in .env');
  }
  if ((!pat || pat.includes('YOUR_PERSONAL_ACCESS_TOKEN_HERE'))
    && (!username || username.includes('YOUR_JIRA_USERNAME_HERE') || !password || password.includes('YOUR_JIRA_PASSWORD_HERE'))) {
    logger.warn('Jira authentication not configured in .env. Set JIRA_DATA_CENTER_PAT or JIRA_USERNAME/JIRA_PASSWORD.');
  }

  // Initialize database
  testConnection();
  initializeDatabase();

  // Start polling
  startPolling();
});
