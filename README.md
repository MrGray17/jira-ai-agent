# Jira AI Agent

Jira ticket transition automation for Maroc Telecom.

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

## Documentation

- `SUPERVISOR_SETUP.md` — Complete setup guide for supervisors
