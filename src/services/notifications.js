import nodemailer from 'nodemailer';
import { pool } from '../db.js';
import logger from '../logger.js';

function getTransporter() {
  if (!process.env.SMTP_HOST || process.env.SMTP_HOST === 'your_smtp_host') {
    return null;
  }
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT) || 587,
    secure: parseInt(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

function buildMessage(ticketKey, type, engineer) {
  if (type === 'received') {
    return {
      subject: `[Jira AI Agent] Your anomaly ${ticketKey} has been received`,
      text: `Hello,\n\nYour anomaly (${ticketKey}) has been received by our service desk and is now being treated.\n\nWe will keep you informed of any updates.\n\nBest regards,\nService Desk`,
    };
  }
  return {
    subject: `[Jira AI Agent] Your anomaly ${ticketKey} is now being treated`,
    text: `Hello,\n\nGood news: your anomaly (${ticketKey}) is now being treated${engineer ? ` by ${engineer}` : ''}.\n\nBest regards,\nService Desk`,
  };
}

export async function sendEmail(to, ticketKey, type, engineer) {
  const transporter = getTransporter();
  if (!transporter) {
    logger.info('[Notification] SMTP not configured. Skipping email send.');
    return { status: 'SKIPPED' };
  }

  const { subject, text } = buildMessage(ticketKey, type, engineer);
  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
    });
    logger.info(`[Notification] Email sent to ${to} for ${ticketKey} (${type})`);
    return { status: 'SENT' };
  } catch (err) {
    logger.error({ err }, `[Notification] Email failed for ${ticketKey}`);
    return { status: 'FAILED' };
  }
}

export async function notifyCustomer(ticketKey, email, type, engineer) {
  if (!email) {
    logger.info(`[Notification] No customer email for ${ticketKey}. Skipping.`);
    return;
  }

  const result = await sendEmail(email, ticketKey, type, engineer);

  try {
    const message =
      type === 'received'
        ? `Anomaly ${ticketKey} received and is being treated.`
        : `Anomaly ${ticketKey} is now being treated${engineer ? ` by ${engineer}` : ''}.`;
    await pool.query(
      'INSERT INTO notifications (ticket_key, customer_email, message, channel, type, status) VALUES ($1, $2, $3, $4, $5, $6)',
      [ticketKey, email, message, 'email', type, result.status],
    );
    logger.info(`[Notification] Recorded ${result.status} notification for ${ticketKey}`);
  } catch (dbErr) {
    logger.error({ err: dbErr }, '[Notification] Failed to record notification.');
  }
}
