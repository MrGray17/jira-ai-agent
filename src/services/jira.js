const FETCH_TIMEOUT = 30000;
const MAX_RETRIES = 3;
const RETRY_DELAY = 5000;

function getAuthHeaders() {
  return {
    Authorization: `Bearer ${process.env.JIRA_DATA_CENTER_PAT}`,
    'Content-Type': 'application/json',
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
      console.log(`[Jira API] Attempt ${attempt}/${retries} failed: ${err.message}. Retrying in ${RETRY_DELAY / 1000}s...`);
      await new Promise((r) => setTimeout(r, RETRY_DELAY));
    }
  }
}

export async function searchByStatus(statusName) {
  const baseUrl = process.env.JIRA_BASE_URL;
  const pat = process.env.JIRA_DATA_CENTER_PAT;

  if (!baseUrl || baseUrl.includes('YOUR_JIRA_DC_URL_HERE')) {
    console.error('[Jira API] JIRA_BASE_URL not configured in .env');
    return [];
  }

  if (!pat || pat.includes('YOUR_PERSONAL_ACCESS_TOKEN_HERE')) {
    console.error('[Jira API] JIRA_DATA_CENTER_PAT not configured in .env');
    return [];
  }

  const jql = `status = "${statusName}"`;
  const url = `${baseUrl}/rest/api/2/search?jql=${encodeURIComponent(jql)}&fields=summary,status`;

  console.log(`[Jira API] Searching: ${jql}`);

  try {
    const response = await fetchWithRetry(url, { headers: getAuthHeaders() });

    if (!response.ok) {
      const body = await response.text();
      console.error(`[Jira API] Search failed: ${response.status} - ${body.substring(0, 300)}`);

      if (response.status === 401) console.error('[Jira API] AUTH FAILED - Check PAT token');
      if (response.status === 403) console.error('[Jira API] FORBIDDEN - Account lacks search permissions');
      if (response.status === 404) console.error('[Jira API] NOT FOUND - Check URL, is VPN connected?');

      return [];
    }

    const data = await response.json();
    console.log(`[Jira API] Found ${data.issues?.length || 0} ticket(s) with status "${statusName}"`);
    return data.issues || [];
  } catch (err) {
    console.error(`[Jira API] Search error: ${err.message}`);
    return [];
  }
}

export async function transitionIssue(issueKey, targetStatus) {
  const baseUrl = process.env.JIRA_BASE_URL;

  if (!baseUrl || baseUrl.includes('YOUR_JIRA_DC_URL_HERE')) {
    console.error('[Jira API] JIRA_BASE_URL not configured');
    return false;
  }

  const transitionsUrl = `${baseUrl}/rest/api/2/issue/${issueKey}/transitions`;

  try {
    console.log(`[Jira API] Fetching transitions for ${issueKey}...`);

    const schemaResponse = await fetchWithRetry(transitionsUrl, { headers: getAuthHeaders() });

    if (!schemaResponse.ok) {
      throw new Error(`Failed fetching transitions: ${schemaResponse.status}`);
    }

    const schemaData = await schemaResponse.json();
    const transitions = schemaData.transitions || [];

    if (transitions.length === 0) {
      console.log(`[Jira API] No transitions available for ${issueKey}`);
      return false;
    }

    console.log(`[Jira API] Available: ${transitions.map((t) => `"${t.name}"`).join(', ')}`);

    let targetTransition = transitions.find((t) => t.name === targetStatus);
    if (!targetTransition) {
      targetTransition = transitions.find((t) => t.name.toLowerCase() === targetStatus.toLowerCase());
    }

    if (!targetTransition) {
      console.error(`[Jira API] Transition "${targetStatus}" NOT FOUND for ${issueKey}`);
      console.error(`[Jira API] Available: ${transitions.map((t) => t.name).join(', ')}`);
      return false;
    }

    console.log(`[Jira API] Executing transition "${targetTransition.name}" (id:${targetTransition.id})...`);

    const transitionResponse = await fetchWithTimeout(transitionsUrl, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ transition: { id: targetTransition.id } }),
    });

    if (transitionResponse.ok || transitionResponse.status === 204) {
      console.log(`[Jira API] SUCCESS: ${issueKey} moved to "${targetStatus}"`);
      return true;
    } else {
      const body = await transitionResponse.text();
      console.error(`[Jira API] Transition rejected: ${transitionResponse.status} - ${body}`);
      return false;
    }
  } catch (err) {
    console.error(`[Jira API Error] ${issueKey}: ${err.message}`);
    return false;
  }
}
