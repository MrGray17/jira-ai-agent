import { Router } from 'express';
import { verifyJiraSignature } from '../middleware/auth.js';
import { transitionIssue } from '../services/jira.js';

const router = Router();

router.post('/webhooks/jira', verifyJiraSignature, async (req, res) => {
  try {
    res.status(200).json({ status: 'received' });

    const payload = req.body;

    if (!payload.issue) {
      console.log('[Webhook] Payload without issue data - skipping.');
      return;
    }

    const ticketKey = payload.issue.key;
    const summary = payload.issue.fields.summary;
    const currentStatus = payload.issue.fields.status.name;
    const sourceStatus = process.env.JIRA_SOURCE_STATUS || 'signalé intégrateur';
    const targetStatus = process.env.JIRA_TARGET_STATUS || 'En Analyse';

    console.log(`\n[Webhook] ${ticketKey} | Status: ${currentStatus} | ${summary}`);

    if (currentStatus.toLowerCase() !== sourceStatus.toLowerCase()) {
      console.log(`[Webhook] Skipping ${ticketKey} - status is not "${sourceStatus}"`);
      return;
    }

    await transitionIssue(ticketKey, targetStatus);
  } catch (error) {
    console.error('[Webhook] Error:', error.message);
  }
});

export default router;
