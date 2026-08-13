# Jira AI Agent

Jira ticket transition automation for Maroc Telecom.

Target environment: Jira Data Center 9.12.14 / Jira Service Management 5.12.14
at `https://jira.iamdg.net.ma`. The integration uses Jira's REST API v2.

## What It Does

Polls Jira Data Center every 5 minutes for tickets with status "Signalé Intégrateur" and automatically transitions them to "En Analyse".

## Quick Start

```bash
git clone https://github.com/MrGray17/jira-ai-agent.git
cd jira-ai-agent
git checkout feature/polling-transition
npm install
```

Then configure `.env` with your Jira credentials (see `SUPERVISOR_SETUP.md`).
The service supports either a Jira Personal Access Token or Jira
username/password authentication if PATs are not available on the target Jira.

For Monday's first connection, start safely with `DRY_RUN=true`, confirm the
returned ticket keys, and only then set `DRY_RUN=false`. Set
`JIRA_PROJECT_KEY` so the search cannot affect unrelated projects.

```bash
node index.js
```

## How It Works

```
Every 5 minutes:
  1. Search Jira for tickets with status "Signalé Intégrateur"
  2. For each ticket found:
     - Log the ticket key and summary
     - Execute transition to "En Analyse"
  3. Repeat
```

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/poll` | POST | Manually trigger a search |
| `/api/polling-status` | GET | Check polling status |
| `/webhooks/jira` | POST | Webhook receiver (for future use) |

## Configuration

See `.env.example` or `SUPERVISOR_SETUP.md` for all options.

- `POLLING_ENABLED` controls automatic background polling. Manual
  `POST /api/poll` remains available when it is false.
- `DRY_RUN` searches and reports matches without changing Jira.
- `JIRA_DATA_CENTER_PAT` is used for Bearer-token auth when PATs are enabled.
- `JIRA_USERNAME` and `JIRA_PASSWORD` are used for Basic auth when PATs are not
  available. This requires Jira REST Basic authentication to be enabled and an
  account with a usable Jira password; an SSO-only browser login may not work.
- `JIRA_PROJECT_KEY` adds a recommended project restriction to the status
  search. It is optional; leaving it empty searches every project visible to
  the Jira account.
- `JIRA_JQL` optionally replaces the generated query completely and takes
  precedence over the project and source-status settings.

The manual poll response reports how many tickets were found, transitioned, or
failed, plus a per-ticket result. A successful search with no matches returns
`found: 0`; Jira configuration, authentication, HTTP, and network failures
return an error instead of looking like an empty search.

Search results are paginated, so a broad query is not silently limited to
Jira's first result page. Broad real transitions should still be enabled only
after the supervisor approves the query returned by a dry run.

## Documentation

- `SUPERVISOR_SETUP.md` — Complete setup guide for supervisors
