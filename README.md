# Sweety

Sweety is a personal blood glucose tracker built with React, Express and PostgreSQL. Create an account, log up to four readings per day, and review daily and monthly statistics. Every reading belongs to the signed-in account.

![Sweety overview with a daily glucose summary and three demo readings](docs/screenshots/overview.png)

[Sign-in](docs/screenshots/sign-in.png) · [Reading form](docs/screenshots/reading-form.png) · [Daily report](docs/screenshots/daily-report.png) · [Monthly report](docs/screenshots/monthly-report.png) · [Mobile overview](docs/screenshots/mobile-overview.png)

## Quick start with Docker

Requires Docker with the Compose plugin.

```sh
docker compose up --build --wait
docker compose exec app npm run db:seed
```

Open [localhost:3001](http://localhost:3001). Compose starts PostgreSQL, applies the schema, and serves the built React app through Express. It stores the database in a named volume. Use `docker compose down` to stop the services and keep your data.

### Demo login

| Field | Value |
| --- | --- |
| Email | `demo@sweety.example` |
| Password | `SweetyDemo2026!` |

The seed script creates a local demo account with sample readings for today, earlier dates, and the previous month. Rerunning it sets the demo password back to the value above and fills missing sample slots while preserving existing readings.

## Run the server and client locally

Requires Node.js 22.12+ in the 22.x line or Node.js 24+, npm, and PostgreSQL 17. From the repository root:

```sh
npm ci
cp .env.example .env
```

For the database, run `docker compose up -d db`. This starts PostgreSQL on port 54329 and creates both databases on first initialization.

With an existing PostgreSQL instance, run the following as a PostgreSQL administrator using `psql`. Use a password of your choice and update both URLs in `.env` with the password and the correct host and port.

```sql
CREATE ROLE sweety LOGIN;
\password sweety
CREATE DATABASE sweety OWNER sweety;
CREATE DATABASE sweety_test OWNER sweety;
```

Apply the schema and optionally load the demo account.

```sh
npm run db:migrate
npm run db:seed
```

Then start the API and client in separate terminals.

| Process | Command | Address |
| --- | --- | --- |
| Express API | `npm run dev:server` | `http://localhost:3001/api` |
| Vite client | `npm run dev:client` | `http://localhost:5173` |

Open the Vite address for development. Vite proxies API requests to Express so the browser uses a single origin. To build and serve both from Express, run `npm run build` followed by `npm start` and open [localhost:3001](http://localhost:3001).

### Environment variables

The repo includes a [sample configuration](.env.example) with local placeholders.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string for the application and seed script |
| `TEST_DATABASE_URL` | PostgreSQL connection string for a dedicated test database |
| `PORT` | Express port and Docker app port on the host, defaults to 3001 |
| `APP_TIME_ZONE` | IANA time zone used to determine today, defaults to `Asia/Kolkata` |
| `APP_SECURE_COOKIE` | Set to `true` when serving over HTTPS. The local Docker app uses HTTP. |

## Tests

With the database running and `TEST_DATABASE_URL` configured:

```sh
npm test
npm run build
```

The PostgreSQL integration suite checks bcrypt hashing, session logout, account isolation, reading CRUD and validation, concurrent duplicate submissions, and report boundaries including leap years. Each run creates and drops its own schema in the configured test database. The GitHub Actions workflow runs the same tests and production build.

## Report ranges

All ranges include both endpoints. The example uses 15 October 2026 as the selected date.

| Report | Shows readings from |
| --- | --- |
| Daily | 15 October 2026 |
| Month-to-date | 1–15 October 2026 |
| Monthly | 1–30 September 2026 |

Each report shows the count, highest, lowest and average glucose. The average displays one decimal place. The daily report also lists the readings in slot order.

## Notes

- The date picker controls all three report ranges. The app uses a shared, configurable time zone to decide which dates are in the future. Readings store a calendar date and meal slot.
- PostgreSQL allows only the four defined slots and enforces a unique slot per account and date. This also enforces the daily limit during concurrent requests. The UI shows a slot-specific conflict when a day has room and the daily-limit message when it is full.
- Opaque, seven-day sessions use an HTTP-only cookie. PostgreSQL stores the token digest and bcrypt password hashes.
- With more time, I would add a month trend chart, email-based account recovery, and scheduled cleanup of expired sessions.

## Development milestones

The Git history starts with the project plan, followed by the schema and account flow, readings and reports, and the React dashboard. The final commits cover Docker, CI, setup documentation, and screenshots.
