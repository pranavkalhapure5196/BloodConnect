# Backend

The backend is an Express API backed by MySQL. API routes are documented in [API.md](API.md).

## Requirements

- Node.js LTS and npm
- MySQL 8

## Setup

1. Run [`database/schema.sql`](database/schema.sql) in MySQL Workbench or the MySQL CLI to create the local database and tables.
2. From this directory, install dependencies and create your local environment file:

   ```powershell
   npm install
   Copy-Item .env.example .env
   ```

3. Set `NODE_ENV`, `PORT`, `FRONTEND_ORIGIN`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `JWT_SECRET` in `.env`. Use a random JWT secret with at least 32 characters. `COOKIE_NAME` is optional. Do not commit `.env`.
4. Start the API:

   ```powershell
   npm run dev
   ```

The API defaults to `http://localhost:5000`; check `http://localhost:5000/api/health`.

## Create an administrator

From this directory, run the admin utility with your own details:

```powershell
npm run db:admin -- "Admin Name" admin@example.com "<strong-password>"
```

Use a unique password of at least 12 characters. Public registration only creates regular user accounts.

## Tests

Run the backend tests with:

```powershell
npm test
```

The MySQL integration test requires a separate database whose name ends in `_test`. Create it manually and configure `TEST_DB_NAME`, `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, and `TEST_DB_PASSWORD` before running the suite. `npm run db:test-schema` creates missing tables in that test database; it does not create, drop, or reset databases.
