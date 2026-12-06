# EVolve — EV Charging Station Management System

A full-stack, cloud-deployed EV charging station management platform featuring station discovery, geolocation-based nearby search, slot reservations, charging session billing, role-based access control (RBAC), and TOTP multi-factor authentication (MFA).

- **Live Demo:** [https://evolve-frontend-g9rs.onrender.com/](https://evolve-frontend-g9rs.onrender.com/)
- **Backend Health Endpoint:** [https://evolve-qvy1.onrender.com/health](https://evolve-qvy1.onrender.com/health)
- **GitHub Repository:** [https://github.com/arushigrover07/EVolve](https://github.com/arushigrover07/EVolve)

---

## Overview & Purpose

EV drivers often face uncertainty around charger availability, connector types, and slot scheduling, while station operators need a reliable way to manage station capacity, active charging sessions, and access control. **EVolve** addresses this by providing:

- **For Drivers:** Interactive station discovery, location-based distance sorting, real-time-style charger availability status, conflict-free slot reservations, and per-kWh session billing.
- **For Operators & Admins:** Protected station/charger management endpoints, role-gated operations, and TOTP-based Multi-Factor Authentication.

---

## Key Implemented Features

- **Station Discovery & Search:** Browse EV charging stations with aggregated charger counts (`total_chargers`, `available_chargers`, `charging_chargers`), connector types, and power ratings (`kW`).
- **Nearby Station Filtering:** Haversine distance calculation (`GET /api/stations/nearby`) to sort stations by proximity to user coordinates.
- **Conflict-Free Slot Bookings:** Authenticated reservation creation (`POST /api/bookings`), viewing (`GET /api/bookings`), updates (`PUT /api/bookings/:id`), and cancellation (`DELETE /api/bookings/:id`) with overlap detection.
- **Charging Sessions & Billing:** Start (`POST /api/sessions/start`) and complete (`POST /api/sessions/:id/complete`) charging sessions with automated ₹12/kWh billing calculation and charger status updates.
- **Authentication & Security:**
  - Salted `bcrypt` password hashing (12 salt rounds).
  - Signed JWT session tokens (`HMAC-SHA256`) with expiration and claim validation.
  - Optional TOTP Multi-Factor Authentication (`/api/mfa/enroll`, `/api/mfa/confirm`, `/api/mfa/verify`) compatible with standard authenticator apps.
  - Role-Based Access Control (`customer`, `user`, `operator`, `admin`) with strict user-ownership enforcement on bookings and sessions.
- **Simulated Telemetry Worker:** An opt-in background worker (`backend/workers/telemetryWorker.js`) that simulates periodic charger status updates in PostgreSQL for demonstration purposes.
- **Resilient Frontend Networking:** Bounded retry/backoff on idempotent `GET` requests to handle cloud free-tier cold starts gracefully.

---

## Technology Stack

- **Frontend:** React 19, Vite, CSS3
- **Backend:** Node.js, Express 5, `pg` (node-postgres), `bcrypt`
- **Database:** PostgreSQL (hosted on Neon in cloud deployment)
- **Containerization & Proxy:** Docker (multi-stage Alpine build), Nginx (reverse proxy & load balancing)
- **Testing & Quality:** Node.js built-in test runner (`node --test`), ESLint

---

## System Architecture & Request Flow

```text
Browser (React SPA)
   │
   ▼  HTTPS / REST API
Nginx Reverse Proxy (Static Assets + /api/* Load Balancer)
   │
   ▼  Round-Robin Upstream (Docker Compose: backend1, backend2, backend3)
Express API Server (Node.js)
   ├── Public Routes:   /health, /api/instance, /api/stations, /api/chargers, /api/login
   └── Protected Routes: /api/bookings, /api/sessions, /api/mfa/*, station/charger mutations
   │
   ▼  TLS-Verified Connection Pool (pg)
PostgreSQL Database
```

### Docker, Nginx & Load-Balancing Architecture

- **Multi-Stage Hardened Backend Image (`backend/Dockerfile`):** Uses `node:20-alpine`, prunes dev dependencies, applies OS package updates, removes build-time package managers (`npm`/`yarn`), and runs as non-root `USER node`.
- **Docker Compose Scaling (`docker-compose.yml`):** Defines 3 backend replicas (`backend1`, `backend2`, `backend3`) behind an Nginx reverse proxy (`frontend/nginx.compose.conf`) using round-robin upstream distribution.
- **Cloud Deployment (Render):** The production frontend is deployed as a Render Static Site, and the backend is deployed as a Render Docker Web Service connected to Neon PostgreSQL.

---

## Security & Access Control

- **Password Storage:** Passwords are hashed using `bcrypt` with 12 salt rounds (`$2b$12$`). Plaintext password fallbacks are disabled.
- **JWT & MFA:** Protected routes require `Authorization: Bearer <token>` with `mfaVerified: true`. Accounts with MFA enabled receive a short-lived challenge token on login until a 6-digit TOTP code is verified.
- **RBAC & Ownership:**
  - `GET /api/bookings` and `GET /api/sessions` are authenticated and scoped to the logged-in user for `customer`/`user` roles.
  - `POST /api/bookings` derives `user_id` strictly from the verified JWT token, ignoring any client-supplied `user_id`.
  - Station and charger mutations (`PUT`, `DELETE`) require `operator` or `admin` roles.
- **Database TLS:** Non-loopback PostgreSQL connections enforce TLS certificate verification (`rejectUnauthorized: true`) and bounded pool/query timeouts.

---

## Local Setup & Installation

### Prerequisites
- Node.js 20+
- PostgreSQL database (local or cloud)
- Docker & Docker Compose (optional, for containerized multi-replica setup)

### Environment Variables
Create `backend/.env` with the following variable names (do not commit `.env` files):

- `DATABASE_URL` — PostgreSQL connection string
- `TOKEN_SECRET` — Secret key for signing JWTs (required in production)
- `PORT` — Backend server port (default: `5000`)
- `PG_POOL_MAX` — Max PostgreSQL pool connections (default: `5`)
- `PG_CONNECT_TIMEOUT_MS` — Connection timeout in ms (default: `5000`)
- `PG_QUERY_TIMEOUT_MS` — Query timeout in ms (default: `10000`)
- `PG_STATEMENT_TIMEOUT_MS` — Statement timeout in ms (default: `10000`)
- `PG_SSL` — Set to `false` only for local loopback databases without TLS
- `TELEMETRY_ENABLED` — Set to `true` only when running the opt-in telemetry worker

For the frontend (`frontend/.env`, optional):
- `VITE_API_URL` — Backend API base URL (defaults to `http://localhost:5000` locally, `/` in Docker Compose, or the Render backend URL on `onrender.com`)

### Running Locally

**1. Backend:**
```bash
cd backend
npm install
npm start
```

**2. Frontend:**
```bash
cd frontend
npm install
npm run dev
```

**3. Docker Compose (Multi-Replica Local Stack):**
```bash
docker compose up --build
```

---

## Testing

**Backend Unit & Integration Tests:**
```bash
cd backend
npm test
```

**Frontend Lint & Production Build:**
```bash
cd frontend
npm run lint
npm run build
```
