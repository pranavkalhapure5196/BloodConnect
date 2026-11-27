# BloodConnect

BloodConnect is a student portfolio project for connecting blood donors and recipients. It combines a React frontend with an Express API and MySQL database.

> This is an educational application, not a medical service. It does not confirm blood supply, donor eligibility, clinical compatibility, or emergency response.

## Features

- Register and sign in with role-based access for donors, recipients, and administrators.
- Create and update donor profiles; search for donors by blood group and city.
- Submit and review blood requests.
- Request appointments at active, verified hospitals.
- Review users, requests, appointments, and hospitals in the admin panel.

Emergency notifications, live blood inventory, donation verification, rewards, and community content are not connected to the backend.

## Technology

- React, TypeScript, Vite, Tailwind CSS
- Node.js and Express
- MySQL
- JWT sessions in HttpOnly cookies, bcrypt, CSRF checks, and Zod validation

## Project structure

```text
backend/
  API.md          API endpoint reference
  database/       MySQL schema and demo seed
  scripts/        Admin and test-database utilities
  src/            API server, routes, and middleware
  test/           Backend unit and integration tests
src/
  app/            Screens, components, auth, and API client
  styles/         Application styles
```

## Prerequisites

- Node.js LTS and npm
- MySQL 8

## Setup

1. Create the local database by running [`backend/database/schema.sql`](backend/database/schema.sql) in MySQL Workbench or the MySQL CLI. It uses `CREATE TABLE IF NOT EXISTS` and does not reset existing records.
2. Configure and start the backend:

   ```powershell
   cd backend
   npm install
   Copy-Item .env.example .env
   ```

   Set `NODE_ENV`, `PORT`, `FRONTEND_ORIGIN`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `JWT_SECRET` in `backend/.env`. Use a random JWT secret of at least 32 characters. `COOKIE_NAME` is optional. Do not commit `.env`.

   ```powershell
   npm run dev
   ```

   The API runs at `http://localhost:5000`; its health endpoint is `http://localhost:5000/api/health`.

3. In a second terminal at the project root, configure and start the frontend:

   ```powershell
   npm install
   Copy-Item .env.example .env
   npm run dev
   ```

   The frontend runs at `http://localhost:5173`. The root `.env.example` sets `VITE_API_URL` to `http://localhost:5000/api`.

## Create an administrator

From the `backend` directory, use the admin utility with your own account details:

```powershell
npm run db:admin -- "Admin Name" admin@example.com "<strong-password>"
```

Use a unique password of at least 12 characters. Public registration cannot create administrator accounts.

## Screenshots

Add screenshots of the running application here. Use dummy data only; do not include real patient or donor information.

- `docs/screenshots/home.png` — replace with a current home-screen screenshot.
- `docs/screenshots/admin.png` — replace with a current admin-screen screenshot.

## Limitations and future improvements

The app does not provide verified medical advice or real-time supply information. Hospital verification is manual. Emergency messaging, blood inventory, donation records, and password reset are not implemented.

Possible next steps include adding automated browser tests, password reset and email verification, verified donation records, an audited hospital onboarding process, and a consent-based notification service. Any real-world use would also require privacy, security, and healthcare-compliance review.

See [backend setup](backend/README.md) and the [API reference](backend/API.md) for backend details.
