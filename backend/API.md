# API reference

All endpoints are prefixed with `/api`. Mutations require an allowed frontend `Origin` and a matching CSRF cookie/header unless noted otherwise.

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/health` | Public | Check that the API service is running. |
| GET | `/auth/csrf` | Public | Issue or read the CSRF token cookie used for mutations. |
| POST | `/auth/register` | Public + CSRF | Register a regular user. |
| POST | `/auth/login` | Public + CSRF | Sign in and issue an HttpOnly session cookie. |
| GET | `/auth/me` | Authenticated | Restore the current session. |
| PATCH | `/auth/role` | Authenticated + CSRF | Set `DONOR` or `RECIPIENT`; cannot assign `ADMIN`. |
| POST | `/auth/logout` | CSRF | Clear the session cookie. |
| GET | `/donors/profile` | Authenticated | Get the current user's donor profile. |
| PUT | `/donors/profile` | `DONOR` + CSRF | Create or update blood group, location, availability, and contact phone. |
| GET | `/donors/matching?bloodGroup=O%2B&city=Pune` | Authenticated | Return matching count and privacy-limited location data. |
| GET | `/hospitals?city=Pune` | Authenticated | List active, verified hospitals, optionally filtered by city. |
| POST | `/requests` | `RECIPIENT` + CSRF | Create a blood request. |
| GET | `/requests/mine` | Authenticated | List the current user's requests. |
| POST | `/appointments` | `DONOR` + CSRF | Request a future appointment at an active, verified hospital. |
| GET | `/appointments/mine` | Authenticated | List the current user's appointments. |
| PATCH | `/appointments/:id/status` | Owner `DONOR` + CSRF | Cancel the owner's pending appointment. |
| GET | `/admin/dashboard` | `ADMIN` | Return dashboard counts from MySQL. |
| GET | `/admin/users` | `ADMIN` | List non-admin accounts. |
| PATCH | `/admin/users/:id/status` | `ADMIN` + CSRF | Enable or disable a non-admin account. |
| GET | `/admin/donors` | `ADMIN` | List donor profiles and recorded donation counts. |
| GET | `/admin/requests` | `ADMIN` | List blood requests. |
| PATCH | `/admin/requests/:id/status` | `ADMIN` + CSRF | Apply an allowed request status transition. |
| GET | `/admin/appointments` | `ADMIN` | List appointment requests. |
| PATCH | `/admin/appointments/:id/status` | `ADMIN` + CSRF | Confirm, complete, or cancel an allowed appointment transition. |
| GET | `/admin/hospitals` | `ADMIN` | List hospital records and verification state. |
| POST | `/admin/hospitals` | `ADMIN` + CSRF | Add a hospital record as unverified. |
| PATCH | `/admin/hospitals/:id` | `ADMIN` + CSRF | Change a hospital's verification or active state. |

Errors use a JSON object with a `message` field. Authentication endpoints are rate-limited. Protected requests check the current account and role in MySQL.

Blood requests do not trigger donor matching or notifications. Hospital verification is a manual admin action. A request or appointment status does not confirm medical eligibility, clinical compatibility, or blood supply.
