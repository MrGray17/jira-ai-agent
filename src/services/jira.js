import logger from '../logger.js';

const FETCH_TIMEOUT = 30000;
const MAX_RETRIES = 3;
const RETRY_DELAY = 5000;

export class JiraError extends Error {
  constructor(message, { operation, status = null } = {}) {
    super(message);
    this.name = 'JiraError';
    this.operation = operation;
    this.status = status;
  }
}

function requireConfig(name, placeholder) {
  const value = process.env[name];
  if (!value || value.includes(placeholder)) {
    throw new JiraError(`${name} is not configured`, { operation: 'configuration' });
  }
  return value;
}

function escapeJqlValue(value) {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function getAuthConfig() {
  const pat = process.env.JIRA_DATA_CENTER_PAT?.trim();
  if (pat && !pat.includes('YOUR_PERSONAL_ACCESS_TOKEN_HERE')) {
    return { scheme: 'Bearer', value: pat };
  }

  const username = process.env.JIRA_USERNAME?.trim();
  const password = process.env.JIRA_PASSWORD;
  if (username && password && !username.includes('YOUR_JIRA_USERNAME_HERE') && !password.includes('YOUR_JIRA_PASSWORD_HERE')) {
    return {
      scheme: 'Basic',
      value: Buffer.from(`${username}:${password}`).toString('base64'),
    };
  }

  throw new JiraError('Jira authentication is not configured. Set either JIRA_DATA_CENTER_PAT or JIRA_USERNAME/JIRA_PASSWORD.', {
    operation: 'configuration',
  });
}

function getAuthHeaders() {
  const auth = getAuthConfig();
  return {
    Authorization: `${auth.scheme} ${auth.value}`,
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`Request timed out after ${timeoutMs}ms - check VPN connection`);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchWithRetry(url, options = {}, retries = MAX_RETRIES) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fetchWithTimeout(url, options);
    } catch (err) {
      if (attempt === retries) throw err;
      logger.info(`Attempt ${attempt}/${retries} failed: ${err.message}. Retrying in ${RETRY_DELAY / 1000}s...`);
      await new Promise((r) => setTimeout(r, RETRY_DELAY));
    }
  }
}

export async function searchByStatus(statusName) {
  const baseUrl = requireConfig('JIRA_BASE_URL', 'YOUR_JIRA_DC_URL_HERE').replace(/\/$/, '');

  const customJql = process.env.JIRA_JQL?.trim();
  const project = process.env.JIRA_PROJECT_KEY?.trim();
  const statusJql = `status = "${escapeJqlValue(statusName)}"`;
  const jql = customJql || (project
    ? `project = "${escapeJqlValue(project)}" AND ${statusJql}`
    : statusJql);
  logger.info(`Searching: ${jql}`);

  try {
    const issues = [];
    const pageSize = 100;
    let startAt = 0;

    while (true) {
      const params = new URLSearchParams({
        jql,
        fields: 'summary,status',
        startAt: String(startAt),
        maxResults: String(pageSize),
      });
      const url = `${baseUrl}/rest/api/2/search?${params}`;
      const response = await fetchWithRetry(url, { headers: getAuthHeaders() });

      if (!response.ok) {
        const body = await response.text();
        logger.error(`Search failed: ${response.status} - ${body.substring(0, 300)}`);

        if (response.status === 401) logger.error('AUTH FAILED - Check Jira credentials');
        if (response.status === 403) logger.error('FORBIDDEN - Account lacks search permissions');
        if (response.status === 404) logger.error('NOT FOUND - Check URL, is VPN connected?');

        throw new JiraError(`Jira search failed (${response.status}): ${body.substring(0, 300)}`, {
          operation: 'search',
          status: response.status,
        });
      }

      const data = await response.json();
      if (!Array.isArray(data.issues)) {
        throw new JiraError('Jira search returned an invalid response: issues is missing', {
          operation: 'search',
          status: response.status,
        });
      }

      issues.push(...data.issues);
      const total = Number.isFinite(data.total) ? data.total : issues.length;
      if (data.issues.length === 0 || issues.length >= total) break;

      startAt += data.issues.length;
    }

    logger.info(`Found ${issues.length} ticket(s) with status "${statusName}"`);
    return issues;
  } catch (err) {
    logger.error({ err }, 'Search error');
    if (err instanceof JiraError) throw err;
    throw new JiraError(`Jira search request failed: ${err.message}`, { operation: 'search' });
  }
}

export async function transitionIssue(issueKey, targetStatus) {
  const baseUrl = requireConfig('JIRA_BASE_URL', 'YOUR_JIRA_DC_URL_HERE').replace(/\/$/, '');
  const transitionsUrl = `${baseUrl}/rest/api/2/issue/${encodeURIComponent(issueKey)}/transitions`;

  try {
    logger.info(`Fetching transitions for ${issueKey}...`);

    const schemaResponse = await fetchWithRetry(transitionsUrl, { headers: getAuthHeaders() });

    if (!schemaResponse.ok) {
      const body = await schemaResponse.text();
      return {
        issueKey,
        success: false,
        reason: 'transitions-fetch-failed',
        status: schemaResponse.status,
        message: body.substring(0, 300),
      };
    }

    const schemaData = await schemaResponse.json();
    const transitions = schemaData.transitions || [];

    if (transitions.length === 0) {
      logger.info(`No transitions available for ${issueKey}`);
      return { issueKey, success: false, reason: 'no-transitions', message: 'No transitions are available' };
    }

    logger.info(`Available: ${transitions.map((t) => `"${t.name}"`).join(', ')}`);

    let targetTransition = transitions.find((t) => t.name === targetStatus);
    if (!targetTransition) {
      targetTransition = transitions.find((t) => t.name.toLowerCase() === targetStatus.toLowerCase());
    }

    if (!targetTransition) {
      logger.error(`Transition "${targetStatus}" NOT FOUND for ${issueKey}`);
      logger.error(`Available: ${transitions.map((t) => t.name).join(', ')}`);
      return {
        issueKey,
        success: false,
        reason: 'transition-not-found',
        message: `Transition "${targetStatus}" was not found`,
        availableTransitions: transitions.map((t) => t.name),
      };
    }

    logger.info(`Executing transition "${targetTransition.name}" (id:${targetTransition.id})...`);

    const transitionResponse = await fetchWithTimeout(transitionsUrl, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ transition: { id: targetTransition.id } }),
    });

    if (transitionResponse.ok || transitionResponse.status === 204) {
      logger.info(`SUCCESS: ${issueKey} moved to "${targetStatus}"`);
      return { issueKey, success: true, transition: targetTransition.name };
    } else {
      const body = await transitionResponse.text();
      logger.error(`Transition rejected: ${transitionResponse.status} - ${body}`);
      return {
        issueKey,
        success: false,
        reason: 'transition-rejected',
        status: transitionResponse.status,
        message: body.substring(0, 300),
      };
    }
  } catch (err) {
    logger.error({ err }, `Error for ${issueKey}`);
    return { issueKey, success: false, reason: 'request-failed', message: err.message };
  }
}
