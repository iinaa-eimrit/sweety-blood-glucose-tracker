const dateOptions = { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' };
const compactDate = new Intl.DateTimeFormat('en-GB', dateOptions);
const fullDate = new Intl.DateTimeFormat('en-GB', { ...dateOptions, weekday: 'long', month: 'long' });

const asDate = (value) => new Date(`${value}T00:00:00Z`);

export function displayDate(date, full = false) {
  return (full ? fullDate : compactDate).format(asDate(date));
}

export function displayRange({ from, to }) {
  return compactDate.formatRange(asDate(from), asDate(to));
}

export function stepDate(date, days) {
  const next = asDate(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}
