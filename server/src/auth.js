import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { HttpError } from './http-error.js';

const COOKIE = 'sweety_session';
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const BCRYPT_COST = 12;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DUMMY_HASH = bcrypt.hash('sweety-placeholder', BCRYPT_COST);

const tokenHash = (token) => createHash('sha256').update(token).digest('hex');
const cleanEmail = (email) => typeof email === 'string' ? email.trim().toLowerCase() : '';

function validPassword(password) {
  return typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password) <= 72;
}

function requestToken(req) {
  const match = req.headers.cookie?.match(/(?:^|;\s*)sweety_session=([a-f0-9]{64})(?:;|$)/);
  return match?.[1];
}

export function accountRoutes(pool, { today, now, secureCookie }) {
  const router = Router();
  const cookie = { httpOnly: true, sameSite: 'strict', path: '/api', secure: secureCookie };
  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again in 15 minutes.' },
  });

  router.post('/signup', authLimit, async (req, res) => {
    const { name, email, password } = req.body ?? {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const normalizedEmail = cleanEmail(email);

    if (!cleanName || cleanName.length > 100) {
      throw new HttpError(400, 'Enter a name between 1 and 100 characters.', 'name');
    }
    if (!EMAIL.test(normalizedEmail) || normalizedEmail.length > 254) {
      throw new HttpError(400, 'Enter a valid email address.', 'email');
    }
    if (!validPassword(password)) {
      throw new HttpError(400, 'Use at least 8 characters and at most 72 UTF-8 bytes.', 'password');
    }

    const hash = await bcrypt.hash(password, BCRYPT_COST);
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [cleanName, normalizedEmail, hash],
    );
    if (!result.rowCount) {
      throw new HttpError(409, 'An account already exists for this email.', 'email');
    }
    res.status(201).json({ message: 'Account created. You can now sign in.' });
  });

  router.post('/login', authLimit, async (req, res) => {
    const { email, password } = req.body ?? {};
    const normalizedEmail = cleanEmail(email);
    if (!EMAIL.test(normalizedEmail) || normalizedEmail.length > 254 || !validPassword(password)) {
      throw new HttpError(401, 'Email or password is incorrect.');
    }

    const { rows: [account] } = await pool.query(
      'SELECT id, name, email, password_hash FROM users WHERE email = $1',
      [normalizedEmail],
    );
    const matches = await bcrypt.compare(password, account?.password_hash ?? await DUMMY_HASH);
    if (!account || !matches) throw new HttpError(401, 'Email or password is incorrect.');

    const token = randomBytes(32).toString('hex');
    const previousToken = requestToken(req);
    const timestamp = now();
    await pool.query(
      `WITH expired AS (
         DELETE FROM sessions WHERE (user_id = $2 AND expires_at <= $5) OR token_hash = $4
       )
       INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`,
      [tokenHash(token), account.id, new Date(timestamp.getTime() + SESSION_MS),
        previousToken ? tokenHash(previousToken) : null, timestamp],
    );
    res.cookie(COOKIE, token, { ...cookie, maxAge: SESSION_MS });
    res.json({ user: { id: account.id, name: account.name, email: account.email }, today: today() });
  });

  async function findUser(req) {
    const token = requestToken(req);
    if (!token) return null;
    const { rows: [user] } = await pool.query(
      `SELECT users.id, users.name, users.email
       FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE token_hash = $1 AND expires_at > $2`,
      [tokenHash(token), now()],
    );
    return user ?? null;
  }

  router.get('/session', async (req, res) => {
    res.json({ user: await findUser(req), today: today() });
  });

  router.post('/logout', async (req, res) => {
    const token = requestToken(req);
    if (token) await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash(token)]);
    res.clearCookie(COOKIE, cookie).sendStatus(204);
  });

  async function requireUser(req, _res, next) {
    req.user = await findUser(req);
    if (!req.user) throw new HttpError(401, 'Please sign in to continue.');
    next();
  }

  return { router, requireUser };
}
