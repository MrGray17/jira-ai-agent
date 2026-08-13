import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { searchByStatus, transitionIssue, JiraError } from '../src/services/jira.js';
import { getPollingStatus, pollOnce, startPolling, stopPolling } from '../src/services/polling.js';

const originalEnv = { ...process.env };
const originalFetch = global.fetch;

function configureBasicAuth() {
  process.env.JIRA_BASE_URL = 'https://jira.example.test';
  process.env.JIRA_DATA_CENTER_PAT = '';
  process.env.JIRA_USERNAME = 'test-user';
  process.env.JIRA_PASSWORD = 'test-password';
  delete process.env.JIRA_JQL;
  delete process.env.JIRA_PROJECT_KEY;
}

afterEach(() => {
  stopPolling();
  process.env = { ...originalEnv };
  global.fetch = originalFetch;
});

test('search uses Basic auth and a project-scoped JQL query', async () => {
  configureBasicAuth();
  process.env.JIRA_PROJECT_KEY = 'GRC';
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return Response.json({ issues: [], total: 0, startAt: 0, maxResults: 100 });
  };

  const issues = await searchByStatus('Signalé Intégrateur');

  assert.deepEqual(issues, []);
  assert.equal(request.options.headers.Authorization, `Basic ${Buffer.from('test-user:test-password').toString('base64')}`);
  assert.equal(new URL(request.url).searchParams.get('jql'), 'project = "GRC" AND status = "Signalé Intégrateur"');
});

test('custom JQL overrides project and status query generation', async () => {
  configureBasicAuth();
  process.env.JIRA_PROJECT_KEY = 'IGNORED';
  process.env.JIRA_JQL = 'key = "GRC-123"';
  let requestedJql;
  global.fetch = async (url) => {
    requestedJql = new URL(url).searchParams.get('jql');
    return Response.json({ issues: [], total: 0 });
  };

  await searchByStatus('Ignored Status');
  assert.equal(requestedJql, 'key = "GRC-123"');
});

test('search reads every Jira result page', async () => {
  configureBasicAuth();
  const requestedStarts = [];
  global.fetch = async (url) => {
    const startAt = Number(new URL(url).searchParams.get('startAt'));
    requestedStarts.push(startAt);
    const issues = startAt === 0
      ? [{ key: 'GRC-1', fields: { summary: 'First' } }]
      : [{ key: 'GRC-2', fields: { summary: 'Second' } }];
    return Response.json({ issues, total: 2, startAt, maxResults: 1 });
  };

  const issues = await searchByStatus('Signalé Intégrateur');
  assert.deepEqual(requestedStarts, [0, 1]);
  assert.deepEqual(issues.map((issue) => issue.key), ['GRC-1', 'GRC-2']);
});

test('an authentication failure is not reported as zero search results', async () => {
  configureBasicAuth();
  global.fetch = async () => new Response('Unauthorized', { status: 401 });

  await assert.rejects(
    searchByStatus('Signalé Intégrateur'),
    (error) => error instanceof JiraError && error.operation === 'search' && error.status === 401,
  );
});

test('transition reports the selected workflow transition', async () => {
  configureBasicAuth();
  const requests = [];
  global.fetch = async (url, options = {}) => {
    requests.push({ url, options });
    if (options.method === 'POST') return new Response(null, { status: 204 });
    return Response.json({ transitions: [{ id: '31', name: 'En Analyse' }] });
  };

  const result = await transitionIssue('GRC-123', 'en analyse');
  assert.deepEqual(result, { issueKey: 'GRC-123', success: true, transition: 'En Analyse' });
  assert.equal(JSON.parse(requests[1].options.body).transition.id, '31');
});

test('dry run reports a ticket without posting a transition', async () => {
  configureBasicAuth();
  process.env.DRY_RUN = 'true';
  process.env.JIRA_SOURCE_STATUS = 'Signalé Intégrateur';
  let requestCount = 0;
  global.fetch = async () => {
    requestCount += 1;
    return Response.json({
      issues: [{ key: 'GRC-123', fields: { summary: 'Controlled test' } }],
      total: 1,
    });
  };

  const result = await pollOnce();
  assert.equal(requestCount, 1);
  assert.equal(result.found, 1);
  assert.equal(result.transitioned, 0);
  assert.equal(result.failed, 0);
  assert.deepEqual(result.tickets, [{ issueKey: 'GRC-123', success: true, dryRun: true }]);
});

test('polling can be disabled while manual poll status remains available', () => {
  process.env.POLLING_ENABLED = 'false';
  assert.equal(startPolling(1000), false);
  assert.equal(getPollingStatus().enabled, false);
});

test('automatic polling continues after a Jira HTTP failure', async () => {
  configureBasicAuth();
  process.env.POLLING_ENABLED = 'true';
  let requestCount = 0;
  global.fetch = async () => {
    requestCount += 1;
    return new Response('Temporarily unavailable', { status: 503 });
  };

  startPolling(20);
  await new Promise((resolve) => setTimeout(resolve, 120));
  stopPolling();

  assert.ok(requestCount >= 2, `expected at least 2 poll attempts, received ${requestCount}`);
});
