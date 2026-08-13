# Jira AI Agent — Supervisor Setup and Monday Test Guide

## Purpose

This service connects to Jira Data Center, finds tickets in the configured
source status, and transitions them to the configured target status.

Target environment:

- Jira Data Center 9.12.14
- Jira Service Management 5.12.14
- Jira URL: `https://jira.iamdg.net.ma`
- Default source status: `Signalé Intégrateur`
- Default target transition: `En Analyse`

The first test must use dry-run mode. Dry run searches Jira and reports the
matching ticket keys without changing any ticket.

---

## Information to Confirm Before the Test

Ask the Jira administrator or project supervisor for:

1. The Jira project key, for example `GRC`.
2. Jira credentials for a test account. Use a Personal Access Token (PAT) if
   this Jira instance supports it; otherwise use username/password.
3. Confirmation that the account can browse the project and transition issues.
4. One designated test ticket in the `Signalé Intégrateur` status.
5. VPN or internal-network access to `https://jira.iamdg.net.ma`.

Do not send the token or password by email or paste it into tickets,
screenshots, chat, or logs. Credentials belong only in the local `.env` file.

---

## 1. Install the Prerequisites

### Node.js

1. Download the current LTS version from <https://nodejs.org>.
2. Run the installer with the default options.
3. Open Command Prompt and verify the installation:

```text
node --version
```

Node.js 18 or newer is required.

### Git

1. Download Git from <https://git-scm.com/download/win>.
2. Run the installer with the default options.
3. Verify the installation:

```text
git --version
```

---

## 2. Connect to the Company Network

1. Connect to the required VPN or use a machine on the internal network.
2. Open `https://jira.iamdg.net.ma` in a browser.
3. Log in and confirm that the intended Jira project is visible.

Do not continue if the Jira page cannot be reached.

---

## 3. Download the Correct Branch

Open Command Prompt and run:

```text
git clone https://github.com/MrGray17/jira-ai-agent.git
cd jira-ai-agent
git checkout feature/polling-transition
npm install
```

If the repository already exists locally, update it instead:

```text
cd jira-ai-agent
git checkout feature/polling-transition
git pull
npm install
```

---

## 4. Confirm the Jira Authentication Method

Use one of these two methods.

### Option A: Personal Access Token

1. Open Jira and select the user profile.
2. Open **Personal Access Tokens**.
3. Select **Create token**.
4. Name it something clear, such as `jira-ai-agent-test`.
5. Use a short expiry date appropriate for the test.
6. Copy the token immediately; Jira will not display it again.

If the Personal Access Tokens menu does not exist, use Option B instead.

### Option B: Username and Password

Use the username and password of the approved Jira test account. This is the
fallback when the Jira instance does not support Personal Access Tokens. Ask
the Jira administrator to confirm that REST Basic authentication is enabled.
An SSO-only browser account may not have a password that the REST API accepts;
in that case, request an approved local/service account or another supported
authentication method.

The account needs permission to:

- browse the selected project;
- search its issues;
- view available workflow transitions;
- execute the intended transition.

---

## 5. Create the Configuration File

1. Copy `.env.example` in the project folder.
2. Rename the copy to `.env`.
3. Open `.env` in a text editor.
4. Configure the initial safe test as follows:

```env
PORT=3000
NODE_ENV=development

JIRA_BASE_URL=https://jira.iamdg.net.ma

# Use this if Personal Access Tokens are available:
JIRA_DATA_CENTER_PAT=

# Use this if Personal Access Tokens are not available:
JIRA_USERNAME=PASTE_THE_TEST_ACCOUNT_USERNAME_HERE
JIRA_PASSWORD=PASTE_THE_TEST_ACCOUNT_PASSWORD_HERE

POLLING_ENABLED=false
DRY_RUN=true
JIRA_POLL_INTERVAL=300000

JIRA_PROJECT_KEY=REPLACE_WITH_THE_REAL_PROJECT_KEY
JIRA_SOURCE_STATUS=Signalé Intégrateur
JIRA_TARGET_STATUS=En Analyse
```

Important:

- Keep `POLLING_ENABLED=false` during the controlled tests.
- Keep `DRY_RUN=true` until the returned ticket keys have been checked.
- `JIRA_PROJECT_KEY` is recommended for safety. If used, it must contain the
  real project key, not the project name. Leave it empty only when every
  matching ticket visible to the account is intentionally in scope.
- Do not add quotation marks around normal `.env` values.
- Leave `JIRA_JQL` unset unless a Jira specialist supplies a custom query.

For a more restrictive test, an administrator can set a custom query such as:

```env
JIRA_JQL=project = "GRC" AND key = "GRC-123" AND status = "Signalé Intégrateur"
```

When `JIRA_JQL` is set, it completely replaces the generated project/status
query.

---

## 6. Start the Service Safely

From the project folder, run:

```text
node index.js
```

Expected startup messages include:

```text
Jira AI Agent - Maroc Telecom
Running on port 3000
Automatic polling is disabled (POLLING_ENABLED=false).
```

The service is now running, but it will not contact Jira automatically.

Leave this Command Prompt window open. Use a second Command Prompt window for
the following checks.

---

## 7. Check the Service Status

Run:

```text
curl http://localhost:3000/api/polling-status
```

Confirm that the response shows:

```json
{
  "isPolling": false,
  "enabled": false,
  "dryRun": true
}
```

The response contains additional configuration and last-result fields; that is
normal.

---

## 8. Run the First Dry Poll

Run one manual poll:

```text
curl -X POST http://localhost:3000/api/poll
```

### Successful search with no matching tickets

The result reports:

```json
{
  "status": "completed",
  "dryRun": true,
  "found": 0,
  "transitioned": 0,
  "failed": 0
}
```

This means Jira was reached successfully, but the query matched no tickets.
It is different from a network, authentication, or Jira error.

### Successful search with a matching ticket

The result reports the number found and includes ticket entries marked
`"dryRun": true`. Confirm every returned key with the supervisor. No ticket is
changed in this mode.

### Error response

An error response identifies the operation and message. Do not disable dry run
to work around an error. Use the troubleshooting section below.

---

## 9. Run One Controlled Real Transition

Only continue after the supervisor confirms that the dry-run query returns the
correct designated test ticket and no unrelated tickets.

1. Stop the service with **Ctrl+C**.
2. Preferably set `JIRA_JQL` to the single approved ticket key.
3. Change only this setting:

```env
DRY_RUN=false
```

4. Keep automatic polling disabled:

```env
POLLING_ENABLED=false
```

5. Restart the service:

```text
node index.js
```

6. Trigger one manual poll:

```text
curl -X POST http://localhost:3000/api/poll
```

7. Verify in the Jira browser that the test ticket reached `En Analyse`.
8. Review the response:
   - `transitioned: 1` means the transition succeeded.
   - `failed: 1` means the ticket was found but could not be transitioned.
   - `status: "partial"` means at least one matched ticket failed.

If Jira rejects the transition, restore `DRY_RUN=true` before investigating.

---

## 10. Enable Automatic Polling

Only enable automation after the controlled transition succeeds and the
supervisor approves it.

1. Stop the service with **Ctrl+C**.
2. Remove any single-ticket test `JIRA_JQL`, or replace it with the approved
   production query.
3. Confirm the approved scope: keep `JIRA_PROJECT_KEY` set for one project, or
   leave it empty only if the supervisor explicitly approves all visible
   projects.
4. Configure:

```env
POLLING_ENABLED=true
DRY_RUN=false
JIRA_POLL_INTERVAL=300000
```

5. Start the service again:

```text
node index.js
```

The first automatic poll runs after approximately 10 seconds. Later polls retain
the existing randomized timing around the five-minute base interval.

---

## Troubleshooting

### Jira cannot be reached

- Confirm the VPN or internal network connection.
- Open `https://jira.iamdg.net.ma` in the same machine's browser.
- Confirm that `JIRA_BASE_URL` contains only the base URL and no Jira page path.

### Authentication failure (HTTP 401)

- If using `JIRA_DATA_CENTER_PAT`, confirm that the PAT was copied completely
  and has not expired or been revoked.
- If using `JIRA_USERNAME` and `JIRA_PASSWORD`, confirm that the same
  credentials belong to a Jira account with a local password.
- If browser login redirects through SSO, ask the Jira administrator whether
  REST Basic authentication is enabled and whether a service account is needed.
- Confirm that only one intended authentication method is configured.

### Forbidden (HTTP 403)

The account lacks a required project or workflow permission. Ask the Jira
administrator to confirm browse, search, and transition permissions.

### Successful search returns `found: 0`

This is not a connection error. Check:

- the real project key;
- the spelling and accents in `Signalé Intégrateur`;
- whether the test ticket currently has that status;
- whether a custom `JIRA_JQL` is overriding the normal query;
- whether the Jira account can see the ticket.

### `transition-not-found`

`En Analyse` must be an available workflow transition from the ticket's current
status. The visible destination status and transition name are not always the
same. Use one of the available transition names reported by the service, then
update `JIRA_TARGET_STATUS` after confirmation from the Jira administrator.

### `no-transitions`

The current Jira user cannot perform any transition on that ticket, or the
workflow has no valid outgoing transition from its current state.

### Jira requires extra fields

Some workflows require a comment, resolution, assignee, or other field during a
transition. This simple version does not submit extra transition fields. Ask the
Jira administrator which fields are required before changing the code.

### Certificate error

The preferred fix is to install or configure the organization's trusted CA
certificate for Node.js. `NODE_TLS_REJECT_UNAUTHORIZED=0` disables certificate
verification and should only be used temporarily if the organization's security
owner explicitly approves it.

### Port 3000 is already in use

Change `PORT=3000` in `.env` to an unused port, such as `PORT=3001`, and use the
same port in the status and poll URLs.

---

## Stopping the Service

When running with `node index.js`, press **Ctrl+C** in its Command Prompt window.

Do not configure PM2 or automatic startup until the manual dry run and controlled
real transition have both succeeded.

---

## Configuration Reference

| Setting | Initial test value | Purpose |
|---|---:|---|
| `PORT` | `3000` | Local HTTP port |
| `JIRA_BASE_URL` | `https://jira.iamdg.net.ma` | Jira Data Center base URL |
| `JIRA_DATA_CENTER_PAT` | optional | Jira test-account token, if PATs are available |
| `JIRA_USERNAME` | optional | Jira test-account username, if PATs are unavailable |
| `JIRA_PASSWORD` | optional | Jira test-account password, if PATs are unavailable |
| `POLLING_ENABLED` | `false` | Enables automatic background polling |
| `DRY_RUN` | `true` | Prevents Jira transitions while testing |
| `JIRA_POLL_INTERVAL` | `300000` | Five-minute base polling interval |
| `JIRA_PROJECT_KEY` | recommended | Restricts the generated query to one project; empty means all visible projects |
| `JIRA_JQL` | unset | Optional complete override of the generated JQL |
| `JIRA_SOURCE_STATUS` | `Signalé Intégrateur` | Status searched by generated JQL |
| `JIRA_TARGET_STATUS` | `En Analyse` | Workflow transition to execute |

## Monday Approval Checklist

- [ ] Jira opens from the test machine.
- [ ] The project key and designated test ticket are confirmed.
- [ ] The Jira account has the required permissions.
- [ ] Automatic polling is disabled for the initial tests.
- [ ] Dry run returns only the expected ticket.
- [ ] One manually triggered real transition succeeds.
- [ ] The result is verified directly in Jira.
- [ ] The supervisor approves the production JQL and automatic polling.

The service reads every Jira search-result page. A broad query can therefore
process more than Jira's first page of results; always verify its dry-run scope
before setting `DRY_RUN=false`.
