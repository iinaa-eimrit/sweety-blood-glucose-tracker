import { Router } from 'express';
import { isCalendarDate, reportingRanges } from './dates.js';
import { listReadings, validateDate } from './readings.js';

function summarize(readings) {
  const count = readings.length;
  if (!count) return { count, highest: null, lowest: null, average: null };

  const values = readings.map((reading) => reading.value);
  const total = values.reduce((sum, value) => sum + value, 0);
  return {
    count,
    highest: Math.max(...values),
    lowest: Math.min(...values),
    average: Math.round(total * 10 / count) / 10,
  };
}

export function reportRoutes(pool, { requireUser, today }) {
  const router = Router();

  router.get('/', requireUser, async (req, res) => {
    const currentDate = today();
    const date = validateDate(req.query.date ?? currentDate, currentDate);
    const { daily, monthToDate, monthly } = reportingRanges(date);
    // Query a bounded period once so all three reports use the same snapshot.
    const earliest = isCalendarDate(monthly.from) ? monthly.from : monthToDate.from;
    const readings = await listReadings(pool, req.user.id, earliest, date);
    const dailyReadings = readings.filter((reading) => reading.date === date);

    res.json({
      date,
      today: currentDate,
      daily: { ...daily, ...summarize(dailyReadings), readings: dailyReadings },
      monthToDate: {
        ...monthToDate,
        ...summarize(readings.filter((reading) => reading.date >= monthToDate.from)),
      },
      monthly: {
        ...monthly,
        ...summarize(readings.filter((reading) => reading.date <= monthly.to)),
      },
    });
  });

  return router;
}
