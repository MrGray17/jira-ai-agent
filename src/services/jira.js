import logger from '../logger.js';

const FETCH_TIMEOUT = 30000;
const MAX_RETRIES = 3;
const RETRY_DELAY = 5000;

function getAuthHeaders() {
  return {
    Authorization: `Bearer ${process.env.JIRA_DATA_CENTER_PAT}`,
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
  const baseUrl = process.env.JIRA_BASE_URL;
  const pat = process.env.JIRA_DATA_CENTER_PAT;

  if (!baseUrl || baseUrl.includes('YOUR_JIRA_DC_URL_HERE')) {
    logger.error('JIRA_BASE_URL not configured in .env');
    return [];
  }

  if (!pat || pat.includes('YOUR_PERSONAL_ACCESS_TOKEN_HERE')) {
    logger.error('JIRA_DATA_CENTER_PAT not configured in .env');
    return [];
  }

  const jql = `status = "${statusName}"`;
  const url = `${baseUrl}/rest/api/2/search?jql=${encodeURIComponent(jql)}&fields=summary,status`;

  logger.info(`Searching: ${jql}`);

  try {
    const response = await fetchWithRetry(url, { headers: getAuthHeaders() });

    if (!response.ok) {
      const body = await response.text();
      logger.error(`Search failed: ${response.status} - ${body.substring(0, 300)}`);

      if (response.status === 401) logger.error('AUTH FAILED - Check PAT token');
      if (response.status === 403) logger.error('FORBIDDEN - Account lacks search permissions');
      if (response.status === 404) logger.error('NOT FOUND - Check URL, is VPN connected?');

      return [];
    }

    const data = await response.json();
    logger.info(`Found ${data.issues?.length || 0} ticket(s) with status "${statusName}"`);
    return data.issues || [];
  } catch (err) {
    logger.error({ err }, 'Search error');
    return [];
  }
}

export async function transitionIssue(issueKey, targetStatus) {
  const baseUrl = process.env.JIRA_BASE_URL;

  if (!baseUrl || baseUrl.includes('YOUR_JIRA_DC_URL_HERE')) {
    logger.error('JIRA_BASE_URL not configured');
    return false;
  }

  const transitionsUrl = `${baseUrl}/rest/api/2/issue/${issueKey}/transitions`;

  try {
    logger.info(`Fetching transitions for ${issueKey}...`);

    const schemaResponse = await fetchWithRetry(transitionsUrl, { headers: getAuthHeaders() });

    if (!schemaResponse.ok) {
      throw new Error(`Failed fetching transitions: ${schemaResponse.status}`);
    }

    const schemaData = await schemaResponse.json();
    const transitions = schemaData.transitions || [];

    if (transitions.length === 0) {
      logger.info(`No transitions available for ${issueKey}`);
      return false;
    }

    logger.info(`Available: ${transitions.map((t) => `"${t.name}"`).join(', ')}`);

    let targetTransition = transitions.find((t) => t.name === targetStatus);
    if (!targetTransition) {
      targetTransition = transitions.find((t) => t.name.toLowerCase() === targetStatus.toLowerCase());
    }

    if (!targetTransition) {
      logger.error(`Transition "${targetStatus}" NOT FOUND for ${issueKey}`);
      logger.error(`Available: ${transitions.map((t) => t.name).join(', ')}`);
      return false;
    }

    logger.info(`Executing transition "${targetTransition.name}" (id:${targetTransition.id})...`);

    const transitionResponse = await fetchWithTimeout(transitionsUrl, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ transition: { id: targetTransition.id } }),
    });

    if (transitionResponse.ok || transitionResponse.status === 204) {
      logger.info(`SUCCESS: ${issueKey} moved to "${targetStatus}"`);
      return true;
    } else {
      const body = await transitionResponse.text();
      logger.error(`Transition rejected: ${transitionResponse.status} - ${body}`);
      return false;
    }
  } catch (err) {
    logger.error({ err }, `Error for ${issueKey}`);
    return false;
  }
}
