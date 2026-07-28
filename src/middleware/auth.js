import crypto from 'crypto';
import logger from '../logger.js';

export function verifyJiraSignature(req, res, next) {
  if (process.env.NODE_ENV === 'development') {
    logger.info('NODE_ENV is development. Skipping signature verification.');
    return next();
  }

  const signature = req.headers['x-hub-signature'];
  if (!signature) {
    logger.error('Dropping request: Missing x-hub-signature header.');
    return res.status(401).send('Unauthorized');
  }

  const computedHash =
    'sha256=' +
    crypto
      .createHmac('sha256', process.env.JIRA_WEBHOOK_SECRET || 'SECRET_KEY_NOT_SET')
      .update(req.rawBody)
      .digest('hex');

  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(computedHash))) {
    logger.error('Dropping request: Signature hash mismatch.');
    return res.status(403).send('Forbidden');
  }

  next();
}
