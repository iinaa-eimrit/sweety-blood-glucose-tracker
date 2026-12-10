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
