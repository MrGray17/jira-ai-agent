import { Router } from 'express';
import { verifyJiraSignature } from '../middleware/auth.js';
import { transitionIssue } from '../services/jira.js';
import { notifyCustomer } from '../services/notifications.js';
import logger from '../logger.js';

const router = Router();

router.post('/webhooks/jira', verifyJiraSignature, async (req, res) => {
  try {
    res.status(200).json({ status: 'received' });

    const payload = req.body;

    if (!payload.issue) {
      logger.info('Payload without issue data - skipping.');
      return;
    }

    const ticketKey = payload.issue.key;
    const summary = payload.issue.fields.summary;
    const currentStatus = payload.issue.fields.status.name;
    const customerEmail = payload.issue.fields.reporter?.emailAddress;
    const sourceStatus = process.env.JIRA_SOURCE_STATUS || 'Signalé Intégrateur';
    const targetStatus = process.env.JIRA_TARGET_STATUS || 'En Analyse';

    logger.info(`${ticketKey} | Status: ${currentStatus} | ${summary}`);

    if (currentStatus.toLowerCase() !== sourceStatus.toLowerCase()) {
      logger.info(`Skipping ${ticketKey} - status is not "${sourceStatus}"`);
      return;
    }

    const result = await transitionIssue(ticketKey, targetStatus);

    if (result.success) {
      await notifyCustomer(ticketKey, customerEmail, 'received');
    }
  } catch (error) {
    logger.error({ err: error }, 'Webhook error');
  }
});

router.post('/webhooks/jira-updates', verifyJiraSignature, async (req, res) => {
  try {
    res.status(200).json({ status: 'received' });

    const payload = req.body;

    if (!payload.issue) {
      logger.info('Update payload without issue data - skipping.');
      return;
    }

    const ticketKey = payload.issue.key;
    const customerEmail = payload.issue.fields.reporter?.emailAddress;
    const changelog = payload.changelog;

    const statusChange = changelog?.items?.find(
      (item) => item.field === 'status' || item.fieldId === 'status',
    );

    if (!statusChange) {
      logger.info(`No status change for ${ticketKey}. Skipping notification.`);
      return;
    }

    const newStatus = statusChange.toString;
    const treatmentStatuses = (process.env.TREATMENT_STATUSES || 'En Analyse,En cours de traitement')
      .split(',')
      .map((s) => s.trim().toLowerCase());

    if (!treatmentStatuses.includes(newStatus.toLowerCase())) {
      logger.info(`${ticketKey} moved to "${newStatus}". Not a treatment status. Skipping.`);
      return;
    }

    const engineer = payload.issue.fields.assignee?.displayName || null;
    logger.info(`${ticketKey} entered treatment (${newStatus}). Notifying customer...`);

    await notifyCustomer(ticketKey, customerEmail, 'treatment', engineer);
  } catch (error) {
    logger.error({ err: error }, 'Update webhook error');
  }
});

export default router;
