import pg from 'pg';
import logger from './logger.js';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://localhost:5432/jira_agent',
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

export async function initializeDatabase() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        ticket_key VARCHAR(50) NOT NULL,
        customer_email VARCHAR(200),
        message TEXT,
        channel VARCHAR(20) DEFAULT 'email',
        type VARCHAR(20),
        status VARCHAR(20),
        sent_at TIMESTAMP DEFAULT NOW()
      )
    `);
    logger.info('[Database] Notifications table initialized successfully.');
  } catch (err) {
    logger.error({ err }, '[Database] Table initialization failed.');
  }
}

export function testConnection() {
  pool.connect((err, client, release) => {
    if (err) {
      logger.error({ err }, '[Database] Connection failed. Running without persistence.');
    } else {
      logger.info('[Database] Connected to PostgreSQL successfully.');
      release();
    }
  });
}

export { pool };
