import { searchByStatus, transitionIssue } from './jira.js';

const DEFAULT_INTERVAL = 5 * 60 * 1000;

let isPolling = false;
let lastPollTime = null;
let pollIntervalId = null;

export async function pollOnce() {
  if (isPolling) {
    console.log('[Polling] Skipping - previous poll still in progress');
    return;
  }

  const sourceStatus = process.env.JIRA_SOURCE_STATUS || 'signalé intégrateur';
  const targetStatus = process.env.JIRA_TARGET_STATUS || 'En Analyse';

  isPolling = true;
  lastPollTime = new Date().toISOString();
  console.log(`\n[Polling] Starting poll at ${lastPollTime}`);
  console.log(`[Polling] Searching: "${sourceStatus}" -> "${targetStatus}"`);

  try {
    const tickets = await searchByStatus(sourceStatus);

    if (tickets.length === 0) {
      console.log('[Polling] No tickets found.');
      return;
    }

    console.log(`[Polling] Found ${tickets.length} ticket(s).`);

    for (const ticket of tickets) {
      const ticketKey = ticket.key;
      const summary = ticket.fields.summary;
      console.log(`[Polling] ${ticketKey}: ${summary}`);

      await transitionIssue(ticketKey, targetStatus);
    }

    console.log(`[Polling] Done.`);
  } catch (err) {
    console.error('[Polling] Error:', err.message);
  } finally {
    isPolling = false;
  }
}

export function startPolling(intervalMs) {
  const interval = intervalMs || parseInt(process.env.JIRA_POLL_INTERVAL) || DEFAULT_INTERVAL;

  if (pollIntervalId) {
    clearInterval(pollIntervalId);
  }

  pollIntervalId = setInterval(pollOnce, interval);
  console.log(`[Polling] Started. Interval: ${interval / 1000}s.`);

  // First poll after 10 seconds
  setTimeout(pollOnce, 10000);
}

export function stopPolling() {
  if (pollIntervalId) {
    clearInterval(pollIntervalId);
    pollIntervalId = null;
    console.log('[Polling] Stopped.');
  }
}

export function getPollingStatus() {
  return {
    isPolling,
    lastPollTime,
    intervalMs: parseInt(process.env.JIRA_POLL_INTERVAL) || DEFAULT_INTERVAL,
    sourceStatus: process.env.JIRA_SOURCE_STATUS || 'signalé intégrateur',
    targetStatus: process.env.JIRA_TARGET_STATUS || 'En Analyse',
  };
}
