export function loadConfig(env = process.env) {
  if (!env.DATABASE_URL) {
    throw new Error('Set DATABASE_URL before starting Sweety.');
  }

  const timeZone = env.APP_TIME_ZONE ?? 'Asia/Kolkata';
  new Intl.DateTimeFormat('en', { timeZone });

  return {
    databaseUrl: env.DATABASE_URL,
    port: Number(env.PORT ?? 3001),
    timeZone,
    secureCookie: env.APP_SECURE_COOKIE === 'true',
  };
}
