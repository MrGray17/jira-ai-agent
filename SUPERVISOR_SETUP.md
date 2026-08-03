# Jira AI Agent - Supervisor Setup Guide

## What This Does
This tool connects to Maroc Telecom's Jira, searches for tickets with status "Signalé Intégrateur", and automatically moves them to "En Analyse" every 5 minutes.

---

## Prerequisites

### 1. Install Node.js (Required)

Node.js is the runtime that runs this project.

1. Go to **https://nodejs.org**
2. Download the **LTS** version (绿色 button, recommended for most users)
3. Run the downloaded installer
4. Click **Next** through all screens, accept the license agreement
5. Make sure **"Add to PATH"** is checked (it is by default)
6. Click **Install**, then **Finish**

**Verify installation:**
1. Open **Command Prompt** (search "cmd" in Windows Start menu)
2. Type: `node --version`
3. You should see something like `v22.x.x` — if you see this, Node.js is installed correctly

> **IMPORTANT:** You need Node.js version 18 or higher. If you see a version lower than 18, download a newer version from nodejs.org.

---

### 2. Install Git (Required)

Git is needed to download the project code.

1. Go to **https://git-scm.com/download/win**
2. Download and run the installer
3. Click **Next** through all screens with default options
4. Click **Install**, then **Finish**

**Verify installation:**
1. Open **Command Prompt**
2. Type: `git --version`
3. You should see something like `git version 2.x.x`

---

## Setup Steps

### Step 1: Connect to VPN
Make sure you are connected to **Maroc Telecom's VPN** before proceeding.

### Step 2: Download the Project

Open **Command Prompt** and run these commands one by one:

```
git clone https://github.com/MrGray17/jira-ai-agent.git
cd jira-ai-agent
git checkout feature/polling-transition
npm install
```

This will download the project and install all required packages. Wait for it to finish (may take 1-2 minutes).

### Step 3: Get Your Jira Personal Access Token

1. Open your browser, go to **Maroc Telecom's Jira** (make sure VPN is connected)
2. Click your **profile picture** (top right corner) -> **Profile**
3. On the left sidebar, click **"Personal Access Tokens"**
4. Click **"Create token"**
5. Give it a name like `ai-agent`
6. Click **"Create"**
7. **COPY the token immediately** — you will NOT see it again
8. Save it somewhere safe (like a text file temporarily)

> **Note:** A PAT is just a way for the program to log into Jira on your behalf. It's safe and can be revoked anytime from the same page.

### Step 4: Get Your Jira URL

1. Open your browser, go to Maroc Telecom's Jira
2. Look at the address bar — copy the URL up to the domain
3. It should look like one of these:
   - `http://jira.yourcompany.com`
   - `https://jira.local`
   - `http://192.168.x.x/jira`

**Do NOT include** anything after the domain (like `/login.jsp` or `/secure/Dashboard.jspa`).

### Step 5: Configure the Project

1. Open the project folder (where you ran `npm install`)
2. Find the file called **`.env.example`**
3. Right-click -> **Copy**, then **Paste** — you now have a copy called `.env.example - Copy`
4. Rename it to **`.env`** (remove the `.example` part)
5. Right-click `.env` -> **Open with** -> **Notepad**
6. Replace the placeholder values:

```
JIRA_BASE_URL=http://YOUR_JIRA_DC_URL_HERE
JIRA_DATA_CENTER_PAT=YOUR_PERSONAL_ACCESS_TOKEN_HERE
```

Replace with your actual values:
```
JIRA_BASE_URL=http://jira.yourcompany.com
JIRA_DATA_CENTER_PAT=ATATT3xFfGF0...your...actual...token...here
```

7. **Save** the file (Ctrl+S)

### Step 6: Run the Tool

In Command Prompt, navigate to the project folder and run:

```
cd jira-ai-agent
node index.js
```

You should see:
```
14:30:00 INFO: ===========================================
14:30:00 INFO: Jira AI Agent - Maroc Telecom
14:30:00 INFO: Running on port 3000
14:30:00 INFO: ===========================================
14:30:00 WARN: JIRA_BASE_URL not configured in .env
```

If you see the warning, go back to Step 5 and check your `.env` file.

If configured correctly, you should see:
```
14:30:00 INFO: ===========================================
14:30:00 INFO: Jira AI Agent - Maroc Telecom
14:30:00 INFO: Running on port 3000
14:30:00 INFO: ===========================================
14:30:10 INFO: Polling started. Interval: 300s.
14:30:10 INFO: Searching: status = "Signalé Intégrateur"
14:30:10 INFO: Found 0 ticket(s) with status "Signalé Intégrateur"
14:30:10 INFO: No tickets found.
```

The tool will now search every 5 minutes automatically.

Logs are also saved to `logs/YYYY-MM-DD.log` for later review.

---

## Troubleshooting

### "node is not recognized"
Node.js is not installed or not in PATH. Reinstall Node.js and make sure "Add to PATH" is checked.

### "git is not recognized"
Git is not installed. Install from https://git-scm.com/download/win

### "AUTH FAILED" in logs
Your PAT token is wrong or expired. Go back to Step 3 and create a new token.

### "NOT FOUND" in logs
Your Jira URL is wrong. Check the address in your browser. Also make sure VPN is connected.

### "FORBIDDEN" in logs
Your account doesn't have permission to search or transition issues. Ask your Jira administrator.

### "No transitions available" or "Transition NOT FOUND"
The transition name "En Analyse" doesn't exist in the workflow. The logs will show what transitions are available. Update `JIRA_TARGET_STATUS` in `.env` to match one of them.

### VPN not connected
Make sure you're connected to Maroc Telecom VPN FIRST, then start the tool.

### "UNABLE_TO_VERIFY_LEAF_SIGNATURE" or "SELF_SIGNED_CERT_IN_CHAIN" error
Your Jira uses HTTPS with an internal certificate. Uncomment this line in `.env`:
```
NODE_TLS_REJECT_UNAUTHORIZED=0
```

### Port 3000 already in use
Another program is using port 3000. Either close that program, or change `PORT=3000` in `.env` to another number like `PORT=3001`.

---

## How to Stop the Tool

**If running with `node index.js`:**
Press **Ctrl + C** in the Command Prompt window to stop the server.

**If running with PM2 (auto-restart):**
```
pm2 stop jira-ai-agent
```

---

## Auto-Restart (Optional - Recommended)

If the server crashes, it will stop. To auto-restart on crash:

1. Install PM2 globally:
```
npm install -g pm2
```

2. Start with PM2:
```
pm2 start ecosystem.config.cjs
```

3. PM2 will auto-restart the server if it crashes.

**Useful PM2 commands:**
```
pm2 status          -- check if running
pm2 logs            -- view live logs
pm2 stop all        -- stop everything
pm2 delete all      -- remove from PM2
```

To make PM2 start on Windows boot:
```
pm2 save
pm2 startup
```
Then follow the instructions it gives you.

---

## Quick Test (Optional)

After setup, you can manually trigger a search by opening this URL in your browser:
```
http://localhost:3000/api/polling-status
```

Or use Command Prompt:
```
curl http://localhost:3000/api/polling-status
```

To manually trigger a poll:
```
curl -X POST http://localhost:3000/api/poll
```

> **Note:** `curl` might not be available on older Windows. If it doesn't work, just wait for the automatic 5-minute poll.

---

## Files in the Project

| File | Purpose |
|---|---|
| `index.js` | Main server - starts everything |
| `.env` | Configuration - your credentials go here |
| `ecosystem.config.cjs` | PM2 config for auto-restart |
| `src/logger.js` | Logging to console + file |
| `src/services/jira.js` | Connects to Jira API |
| `src/services/polling.js` | Searches for tickets every 5 minutes |
| `src/routes/webhooks.js` | Webhook endpoint (for future use) |
| `src/middleware/auth.js` | Webhook signature verification |
| `src/middleware/cors.js` | Cross-origin request handling |
| `logs/` | Log files (created automatically) |
| `SUPERVISOR_SETUP.md` | This file |

---

## Configuration Options (.env)

| Setting | Default | Description |
|---|---|---|
| `PORT` | 3000 | Server port |
| `JIRA_BASE_URL` | (required) | Your Jira DC URL |
| `JIRA_DATA_CENTER_PAT` | (required) | Your Personal Access Token |
| `JIRA_POLL_INTERVAL` | 300000 | How often to search (ms). 300000 = 5 min |
| `JIRA_SOURCE_STATUS` | Signalé Intégrateur | Status to search for |
| `JIRA_TARGET_STATUS` | En Analyse | Status to move tickets to |
| `NODE_TLS_REJECT_UNAUTHORIZED` | (commented out) | Uncomment for HTTPS with self-signed cert |
| `JIRA_WEBHOOK_SECRET` | (not needed) | Only for webhook security |
