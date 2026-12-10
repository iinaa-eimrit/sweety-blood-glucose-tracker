import pg from 'pg';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const pool = new pg.Pool({ connectionString: config.databaseUrl });
pool.on('error', (error) => console.error('PostgreSQL connection error:', error.message));

try {
  await pool.query('SELECT 1');
  const server = createApp(pool, { ...config, serveClient: true }).listen(config.port, () => {
    console.log(`Sweety API listening on http://localhost:${config.port}`);
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => void pool.end()));
  }
} catch (error) {
  console.error('Unable to start Sweety:', error.message);
  await pool.end();
  process.exitCode = 1;
}
