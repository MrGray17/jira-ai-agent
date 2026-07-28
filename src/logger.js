import pino from 'pino';
import fs from 'fs';

const LOG_DIR = './logs';
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

const today = new Date().toISOString().split('T')[0];
const logFile = `${LOG_DIR}/${today}.log`;

const logger = pino(
  {
    level: 'info',
    timestamp: pino.stdTimeFunctions.isoTime,
  },
  pino.transport({
    targets: [
      {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:HH:MM:ss',
          ignore: 'pid,hostname',
        },
        level: 'info',
      },
      {
        target: 'pino/file',
        options: { destination: logFile, mkdir: true },
        level: 'info',
      },
    ],
  }),
);

export default logger;
