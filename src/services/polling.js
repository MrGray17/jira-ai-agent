import { searchByStatus, transitionIssue } from './jira.js';
import logger from '../logger.js';

const DEFAULT_INTERVAL = 5 * 60 * 1000;

let isPolling = false;
let lastPollTime = null;
let pollIntervalId = null;
let lastPollResult = null;

function envFlag(name, defaultValue = false) {
  const value = process.env[name];
  return value == null ? defaultValue : value.toLowerCase() === 'true';
}

export async function pollOnce() {
  if (isPolling) {
    logger.info('Skipping - previous poll still in progress');
    return { status: 'skipped', reason: 'poll-in-progress' };
  }

  const sourceStatus = process.env.JIRA_SOURCE_STATUS || 'Signalé Intégrateur';
  const targetStatus = process.env.JIRA_TARGET_STATUS || 'En Analyse';

  isPolling = true;
  lastPollTime = new Date().toISOString();
  logger.info(`Starting poll at ${lastPollTime}`);
  logger.info(`Searching: "${sourceStatus}" -> "${targetStatus}"`);

  try {
    const tickets = await searchByStatus(sourceStatus);

    const result = {
      status: 'completed',
      dryRun: envFlag('DRY_RUN'),
      found: tickets.length,
      transitioned: 0,
      failed: 0,
      tickets: [],
    };

    if (tickets.length === 0) {
      logger.info('No tickets found.');
      lastPollResult = result;
      return result;
    }

    logger.info(`Found ${tickets.length} ticket(s).`);

    for (const ticket of tickets) {
      const ticketKey = ticket.key;
      const summary = ticket.fields.summary;
      logger.info(`${ticketKey}: ${summary}`);

      if (result.dryRun) {
        logger.info(`[DRY RUN] Would transition ${ticketKey} to "${targetStatus}"`);
        result.tickets.push({ issueKey: ticketKey, success: true, dryRun: true });
        continue;
      }

      const transition = await transitionIssue(ticketKey, targetStatus);
      result.tickets.push(transition);
      if (transition.success) result.transitioned += 1;
      else result.failed += 1;
    }

    if (result.failed > 0) result.status = 'partial';
    logger.info('Done.');
    lastPollResult = result;
    return result;
  } catch (err) {
    logger.error({ err }, 'Error during poll');
    lastPollResult = {
      status: 'error',
      operation: err.operation || 'poll',
      httpStatus: err.status || null,
      error: err.message,
    };
    throw err;
  } finally {
    isPolling = false;
  }
}

export function startPolling(intervalMs) {
  const baseInterval = intervalMs || parseInt(process.env.JIRA_POLL_INTERVAL) || DEFAULT_INTERVAL;

  if (!envFlag('POLLING_ENABLED', true)) {
    logger.info('Automatic polling is disabled (POLLING_ENABLED=false).');
    return false;
  }

  if (pollIntervalId) {
    clearInterval(pollIntervalId);
  }

  function scheduleNext() {
    // Add randomness: +/- 30% of base interval
    // So 5 min becomes 3.5 - 6.5 min range
    const jitter = baseInterval * 0.3;
    const randomized = baseInterval + (Math.random() * jitter * 2 - jitter);
    const interval = Math.round(randomized);

    pollIntervalId = setTimeout(async () => {
      await pollOnce();
      scheduleNext();
    }, interval);

    logger.info(`Next poll in ${Math.round(interval / 1000)}s.`);
  }

  logger.info(`Polling started. Base interval: ${baseInterval / 1000}s (randomized).`);

  // First poll after 10 seconds
  setTimeout(pollOnce, 10000).unref();

  // Schedule recurring polls
  scheduleNext();
  return true;
}

export function stopPolling() {
  if (pollIntervalId) {
    clearTimeout(pollIntervalId);
    pollIntervalId = null;
    logger.info('Polling stopped.');
  }
}

export function getPollingStatus() {
  return {
    isPolling,
    enabled: envFlag('POLLING_ENABLED', true),
    dryRun: envFlag('DRY_RUN'),
    lastPollTime,
    lastPollResult,
    intervalMs: parseInt(process.env.JIRA_POLL_INTERVAL) || DEFAULT_INTERVAL,
    sourceStatus: process.env.JIRA_SOURCE_STATUS || 'Signalé Intégrateur',
    targetStatus: process.env.JIRA_TARGET_STATUS || 'En Analyse',
    projectKey: process.env.JIRA_PROJECT_KEY || null,
    customJqlConfigured: Boolean(process.env.JIRA_JQL?.trim()),
  };
}
