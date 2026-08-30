import { Router } from 'express';
import { pool } from '../db.js';
import logger from '../logger.js';

const router = Router();

router.get('/api/notifications', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM notifications ORDER BY id DESC LIMIT 50'
    );
    res.json(result.rows);
  } catch (err) {
    logger.error({ err }, 'Failed to fetch notifications');
    res.status(500).json({ error: 'Database unavailable' });
  }
});

router.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.json({ status: 'ok', database: 'disconnected' });
  }
});

export default router;
