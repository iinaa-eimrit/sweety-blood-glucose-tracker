import { Router } from 'express';
import { SLOTS } from '../../shared/slots.js';
import { isCalendarDate } from './dates.js';
import { HttpError } from './http-error.js';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const columns = "id, to_char(reading_date, 'YYYY-MM-DD') AS date, slot, value";

export function validateDate(date, today) {
  if (!isCalendarDate(date)) throw new HttpError(400, 'Please enter a valid date.', 'date');
  if (date > today) throw new HttpError(400, 'Date cannot be in the future.', 'date');
  return date;
}

export async function listReadings(pool, userId, from, to) {
  const { rows } = await pool.query(
    `SELECT ${columns} FROM readings
     WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3
     ORDER BY reading_date, slot`,
    [userId, from, to],
  );
  return rows;
}

function validateReading(body, today) {
  const { date, slot, value } = body ?? {};
  validateDate(date, today);
  const timeSlot = SLOTS.find((option) => option.id === slot);
  if (!timeSlot) throw new HttpError(400, 'Please choose a time slot.', 'slot');
  if (value == null || value === '') throw new HttpError(400, 'Please enter a glucose value.', 'value');
  if (!Number.isInteger(value) || value < 40 || value > 600) {
    throw new HttpError(400, 'Enter a whole number between 40 and 600 mg/dl.', 'value');
  }

  return { date, timeSlot, value };
}

function readingId(id) {
  if (!UUID.test(id)) throw new HttpError(404, 'Reading not found.');
  return id;
}

export function readingRoutes(pool, { requireUser, today }) {
  const router = Router();
  router.use(requireUser);

  router.get('/', async (req, res) => {
    const currentDate = today();
    const date = validateDate(req.query.date ?? currentDate, currentDate);
    res.json({ readings: await listReadings(pool, req.user.id, date, date) });
  });

  async function saveReading(req, res, id = null) {
    const { date, timeSlot, value } = validateReading(req.body, today());
    const params = [req.user.id, date, timeSlot.id, value];
    try {
      const result = id === null
        ? await pool.query(
          `INSERT INTO readings (user_id, reading_date, slot, value)
           VALUES ($1, $2, $3, $4) RETURNING ${columns}`, params)
        : await pool.query(
          `UPDATE readings SET reading_date = $2, slot = $3, value = $4
           WHERE user_id = $1 AND id = $5 RETURNING ${columns}`, [...params, id]);
      if (!result.rowCount) throw new HttpError(404, 'Reading not found.');
      res.status(id === null ? 201 : 200).json({ reading: result.rows[0] });
    } catch (error) {
      if (error.constraint !== 'readings_user_date_slot_key') throw error;
      const { rows: [{ count }] } = await pool.query(
        `SELECT count(*)::int AS count FROM readings
         WHERE user_id = $1 AND reading_date = $2 AND ($3::uuid IS NULL OR id <> $3)`,
        [req.user.id, date, id],
      );
      if (count >= SLOTS.length) throw new HttpError(409, 'You can add only 4 readings per day.');
      const article = timeSlot.id === 1 ? 'a' : 'an';
      throw new HttpError(409, `You already have ${article} ${timeSlot.label} reading for this date.`, 'slot');
    }
  }

  router.post('/', (req, res) => saveReading(req, res));
  router.patch('/:id', (req, res) => saveReading(req, res, readingId(req.params.id)));

  router.delete('/:id', async (req, res) => {
    const { rowCount } = await pool.query('DELETE FROM readings WHERE id = $1 AND user_id = $2',
      [readingId(req.params.id), req.user.id]);
    if (!rowCount) throw new HttpError(404, 'Reading not found.');
    res.sendStatus(204);
  });

  return router;
}
