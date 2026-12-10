import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import pg from 'pg';

export async function migrate(pool) {
  const schema = await readFile(new URL('./001_initial.sql', import.meta.url), 'utf8');
  await pool.query(schema);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before migrating.');
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await migrate(pool);
    console.log('Sweety database schema is ready.');
  } finally {
    await pool.end();
  }
}
