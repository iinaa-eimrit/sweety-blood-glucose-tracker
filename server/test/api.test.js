import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import bcrypt from 'bcrypt';
import pg from 'pg';
import request from 'supertest';
import { migrate } from '../db/migrate.js';
import { createApp } from '../src/app.js';

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('Set TEST_DATABASE_URL to run the PostgreSQL integration tests.');

const schema = `test_${randomUUID().replaceAll('-', '')}`;
const admin = new pg.Pool({ connectionString: url });
const pool = new pg.Pool({ connectionString: url, options: `-c search_path=${schema}` });
const app = createApp(pool, { now: () => new Date('2026-10-14T19:00:00Z') });
const password = 'sweety-test-password';

before(async () => {
  await admin.query(`CREATE SCHEMA "${schema}"`);
  await migrate(pool);
});

after(async () => {
  await pool.end();
  try {
    await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await admin.end();
  }
});

async function signUp(agent, email, name = 'Sam Test') {
  return agent.post('/api/signup').send({ name, email, password }).expect(201);
}

test('registers with a bcrypt hash, signs in, and invalidates the session on logout', async () => {
  const agent = request.agent(app);
  const email = 'sam@example.test';

  await agent.post('/api/signup').send({ name: 'Sam', email, password: 'short' }).expect(400);
  await signUp(agent, ' Sam@EXAMPLE.test ');
  await agent.post('/api/signup').send({ name: 'Sam', email, password }).expect(409);

  const { rows: [account] } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  assert.match(account.password_hash, /^\$2b\$/);
  assert.ok(await bcrypt.compare(password, account.password_hash));

  await agent.post('/api/login').send({ email, password: 'wrong-password' }).expect(401);
  const login = await agent.post('/api/login').send({ email, password }).expect(200);
  assert.deepEqual(login.body, { user: { id: account.id, name: 'Sam Test', email }, today: '2026-10-15' });
  const [cookie] = login.headers['set-cookie'];
  assert.match(cookie, /HttpOnly; SameSite=Strict/);
  const token = cookie.match(/sweety_session=([a-f0-9]{64})/)[1];
  const { rows: [session] } = await pool.query('SELECT token_hash FROM sessions WHERE user_id = $1', [account.id]);
  assert.equal(session.token_hash, createHash('sha256').update(token).digest('hex'));

  await agent.get('/api/session').expect(200, login.body);
  await agent.post('/api/logout').expect(204);
  await request(app).get('/api/session').set('Cookie', `sweety_session=${token}`)
    .expect(200, { user: null, today: '2026-10-15' });
});

test('rejects cross-site account mutations and malformed JSON', async () => {
  await request(app).post('/api/logout').set('Sec-Fetch-Site', 'cross-site').expect(403);
  await request(app).post('/api/signup').set('Content-Type', 'application/json').send('{').expect(400);
});

async function signedIn(email) {
  const agent = request.agent(app);
  await signUp(agent, email);
  await agent.post('/api/login').send({ email, password }).expect(200);
  return agent;
}

test('validates readings and enforces both slot uniqueness and daily capacity', async () => {
  const agent = await signedIn('validation@example.test');
  const reading = { date: '2026-10-15', slot: 3, value: 125 };

  await agent.post('/api/readings').send({ ...reading, value: '' }).expect(400, {
    error: 'Please enter a glucose value.', field: 'value',
  });
  for (const value of [39, 601, 100.5, '125']) {
    await agent.post('/api/readings').send({ ...reading, value }).expect(400);
  }
  await agent.post('/api/readings').send({ ...reading, slot: 5 }).expect(400);
  await agent.post('/api/readings').send({ ...reading, date: '2026-02-30' }).expect(400);
  await agent.post('/api/readings').send({ ...reading, date: '2026-10-16' }).expect(400, {
    error: 'Date cannot be in the future.', field: 'date',
  });

  const results = await Promise.all([
    agent.post('/api/readings').send(reading),
    agent.post('/api/readings').send(reading),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  assert.deepEqual(results.find((result) => result.status === 409).body, {
    error: 'You already have an After lunch reading for this date.', field: 'slot',
  });

  for (const [slot, value] of [[1, 40], [2, 600], [4, 100]]) {
    await agent.post('/api/readings').send({ ...reading, slot, value }).expect(201);
  }
  await agent.post('/api/readings').send(reading).expect(409, {
    error: 'You can add only 4 readings per day.',
  });
  const list = await agent.get('/api/readings').expect(200);
  assert.deepEqual(list.body.readings.map(({ slot }) => slot), [1, 2, 3, 4]);
});

test('scopes reading updates, deletes and reports to the account', async () => {
  const owner = await signedIn('owner@example.test');
  const stranger = await signedIn('stranger@example.test');
  const original = { date: '2026-10-15', slot: 3, value: 125 };
  const changed = { date: '2026-10-14', slot: 1, value: 90 };
  const created = await owner.post('/api/readings').send(original).expect(201);
  const { id } = created.body.reading;
  const url = `/api/readings/${id}`;

  await request(app).get('/api/readings').expect(401);
  await request(app).get('/api/reports').expect(401);
  await stranger.get('/api/readings').expect(200, { readings: [] });
  const { body: strangerReport } = await stranger.get('/api/reports').expect(200);
  assert.equal(strangerReport.daily.count, 0);
  await stranger.patch(url).send(changed).expect(404);
  await stranger.delete(url).expect(404);

  await owner.patch(url).send(changed).expect(200, { reading: { id, ...changed } });
  await owner.get('/api/readings').expect(200, { readings: [] });
  await owner.get('/api/readings?date=2026-10-14').expect(200, { readings: [{ id, ...changed }] });

  const other = await owner.post('/api/readings').send(original).expect(201);
  await owner.patch(`/api/readings/${other.body.reading.id}`).send(changed).expect(409);
  await owner.delete(url).expect(204);
  await owner.delete(url).expect(404);
  await owner.get('/api/readings?date=2026-10-14').expect(200, { readings: [] });
});

test('reports inclusive date ranges, rounds averages and returns empty summaries', async () => {
  const agent = await signedIn('reports@example.test');
  const sample = [
    ['2026-08-31', 1, 190], ['2026-09-01', 2, 92], ['2026-09-30', 4, 110],
    ['2026-10-01', 1, 100], ['2026-10-13', 2, 97], ['2026-10-14', 1, 118],
    ['2026-10-14', 4, 120], ['2026-10-15', 2, 500], ['2025-12-31', 1, 121],
  ];
  for (const [date, slot, value] of sample) {
    await agent.post('/api/readings').send({ date, slot, value }).expect(201);
  }

  const { body: report } = await agent.get('/api/reports?date=2026-10-14').expect(200);
  assert.deepEqual(report.daily.readings.map(({ slot, value }) => [slot, value]), [[1, 118], [4, 120]]);
  const { readings, ...daily } = report.daily;
  assert.deepEqual(daily, {
    from: '2026-10-14', to: '2026-10-14', count: 2, highest: 120, lowest: 118, average: 119,
  });
  assert.deepEqual(report.monthToDate, {
    from: '2026-10-01', to: '2026-10-14', count: 4, highest: 120, lowest: 97, average: 108.8,
  });
  assert.deepEqual(report.monthly, {
    from: '2026-09-01', to: '2026-09-30', count: 2, highest: 110, lowest: 92, average: 101,
  });

  const { body: january } = await agent.get('/api/reports?date=2026-01-01').expect(200);
  assert.deepEqual(january.monthly, {
    from: '2025-12-01', to: '2025-12-31', count: 1, highest: 121, lowest: 121, average: 121,
  });
  assert.deepEqual(january.daily, {
    from: '2026-01-01', to: '2026-01-01', count: 0, highest: null, lowest: null, average: null, readings: [],
  });
  const { body: march } = await agent.get('/api/reports?date=2024-03-01').expect(200);
  assert.equal(march.monthly.to, '2024-02-29');
  await agent.get('/api/reports?date=2026-10-16').expect(400);
});
