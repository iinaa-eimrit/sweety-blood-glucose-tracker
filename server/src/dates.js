export function calendarDate(now, timeZone) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (type) => parts.find((item) => item.type === type).value;
  return [part('year').padStart(4, '0'), part('month'), part('day')].join('-');
}

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function reportingRanges(date) {
  const monthStart = `${date.slice(0, 7)}-01`;
  const previousEnd = new Date(`${monthStart}T00:00:00Z`);
  previousEnd.setUTCDate(0);
  const previousEndDate = previousEnd.toISOString().slice(0, 10);

  return {
    daily: { from: date, to: date },
    monthToDate: { from: monthStart, to: date },
    monthly: { from: `${previousEndDate.slice(0, 7)}-01`, to: previousEndDate },
  };
}
