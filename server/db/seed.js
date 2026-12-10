import bcrypt from 'bcrypt';
import pg from 'pg';
import { calendarDate, reportingRanges } from '../src/dates.js';
import { loadConfig } from '../src/config.js';
import { migrate } from './migrate.js';

const { databaseUrl, timeZone } = loadConfig();
const pool = new pg.Pool({ connectionString: databaseUrl });
const name = 'Alex Morgan';
const email = 'demo@sweety.example';
const password = 'SweetyDemo2026!';
const today = calendarDate(new Date(), timeZone);
const { monthToDate, monthly } = reportingRanges(today);

function shiftDate(date, days) {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

try {
  await migrate(pool);
  const hash = await bcrypt.hash(password, 12);
  const { rows: [account] } = await pool.query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
     RETURNING id`, [name, email, hash],
  );

  const samples = [
    [today, [[1, 104], [2, 138], [3, 125]]],
    [shiftDate(today, -1), [[1, 108], [2, 134], [3, 122], [4, 118]]],
    [shiftDate(today, -2), [[1, 103], [3, 131], [4, 126]]],
    [monthToDate.from, [[1, 106], [2, 142], [4, 119]]],
    [shiftDate(monthly.from, 3), [[1, 101], [3, 124]]],
    [shiftDate(monthly.to, -8), [[2, 133], [4, 129]]],
    [monthly.to, [[1, 109], [2, 144], [3, 136], [4, 122]]],
  ];

  const dates = [];
  const slots = [];
  const values = [];
  for (const [date, readings] of samples) {
    for (const [slot, value] of readings) {
      dates.push(date);
      slots.push(slot);
      values.push(value);
    }
  }
  await pool.query(
    `INSERT INTO readings (user_id, reading_date, slot, value)
     SELECT $1, date, slot, value FROM unnest($2::date[], $3::smallint[], $4::smallint[]) AS sample(date, slot, value)
     ON CONFLICT (user_id, reading_date, slot) DO NOTHING`,
    [account.id, dates, slots, values],
  );
  console.log(`Demo account ready: ${email} / ${password}`);
} finally {
  await pool.end();
}
