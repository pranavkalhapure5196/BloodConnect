# BloodConnect

BloodConnect is a full-stack web application developed to help connect blood donors with people looking for blood. It provides separate access for donors, recipients, and administrators, with features for managing donor profiles, blood requests, and hospital appointments.

## Features

- User registration and login with role-based access for donors, recipients, and administrators.
- Donor profile creation and management.
- Search for donors based on blood group and city.
- Create and review blood requests.
- Request appointments at active, verified hospitals.
- Admin panel to manage users, blood requests, appointments, and hospitals.

## Tech Stack

**Frontend:** React, TypeScript, Vite, Tailwind CSS  
**Backend:** Node.js, Express.js  
**Database:** MySQL  
**Authentication & Security:** JWT, HttpOnly cookies, bcrypt, CSRF protection, and Zod validation.

## Project Structure

```text
BloodConnect/
├── backend/
│   ├── database/    # Database schema and demo data
│   ├── scripts/     # Admin and database utilities
│   ├── src/         # API routes, middleware, and server
│   └── test/        # Backend tests
├── src/
│   ├── app/         # Application components and logic
│   └── styles/      # Application styles
├── package.json
└── README.md
```

## Getting Started

### Prerequisites

- Node.js (LTS version)
- npm
- MySQL 8

### 1. Clone the repository

```bash
git clone https://github.com/pranavkalhapure5196/BloodConnect.git
cd BloodConnect
```

### 2. Set up the database

Run `backend/database/schema.sql` using MySQL Workbench or the MySQL CLI to create the required database tables.

### 3. Configure and start the backend

```bash
cd backend
npm install
```

Copy `.env.example` to `.env` and configure your database credentials and other environment variables.

Start the backend:

```bash
npm run dev
```

The API runs at `http://localhost:5000`.

### 4. Configure and start the frontend

Open a second terminal in the project root:

```bash
npm install
```

Copy the root `.env.example` file to `.env`. The default API URL is:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the frontend:

```bash
npm run dev
```

The application runs at `http://localhost:5173`.

## Admin Account

Administrator accounts cannot be created through public registration.

To create an administrator, run the following command from the `backend` directory:

```bash
npm run db:admin -- "Admin Name" admin@example.com "Your-Strong-Password"
```

Use your own account details and a strong, unique password.

## Important Notes

BloodConnect is an educational project and is not intended to replace professional medical services. It does not verify blood availability, donor eligibility, medical compatibility, or emergency response.

Features such as emergency notifications, live blood inventory, donation verification, rewards, and community content are not currently connected to the backend.

For more details, refer to the [Backend README](backend/README.md) and [API Reference](backend/API.md).
