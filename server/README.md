# Campus OS API

Backend for the **CampusOs** app — a Postgres-backed Express + Apollo GraphQL
server that serves classes, tasks, announcements, notes, schedule and offline
sync, with a CORS origin allowlist and an optional source-IP allowlist so only
your app can talk to it.

```
server/
├── index.js              app entry (CORS, rate limits, route mounting)
├── config/               db pool (SSL auto-detect), passport JWT, supabase (optional)
├── database/             schema.sql, setup.js (apply), seed.js (demo data)
├── services/             auth / class / feed / sync domain logic (shared REST↔GraphQL)
├── controllers/          HTTP handlers
├── routes/               express routers
├── middleware/           auth (JWT), network (IP allowlist), errors (JSON), upload
├── GraphQL/              typeDefs + resolvers (thin, reuses services/)
├── modules/              sync payload validator
└── tests/integration.mjs full API test suite (npm test)
```

## Requirements

- **Node.js 20+**
- **PostgreSQL 14+** (or Docker — see below)

## Quick start

```bash
# 1. Database — Docker one-liner (or point .env at your own Postgres)
docker run -d --name umak-pg \
  -e POSTGRES_USER=campus -e POSTGRES_PASSWORD=campus \
  -e POSTGRES_DB=campusos -p 5432:5432 postgres:16

# 2. Configure
cp .env.example .env
#    then set at least:
#      DATABASE_URL=postgres://campus:campus@localhost:5432/campusos
#      JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")

# 3. Install, create tables, load demo data
npm install
npm run setup     # applies database/schema.sql
npm run seed      # loads the demo dataset (8 users, 3 classes, 9 tasks, …)

# 4. Run
npm start         # or: npm run dev (nodemon)
```

Server listens on `http://localhost:4000`:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | liveness + database status |
| `GET /api/*` | REST API (see below) |
| `POST /graphql` | GraphQL playground/API |
| `GET /` | banner |

## Demo accounts

| Role | ID number | Password | Name |
| --- | --- | --- | --- |
| Student | `11-22-333` | `student123` | Juan Dela Cruz |
| Student | `11-22-334` … `338` | `student123` | (other students) |
| Faculty | `FAC-001` | `faculty123` | Ms. Maria Corazon Adriano |
| Faculty | `FAC-002` | `faculty123` | Mr. Palmer De Leon |

Class join codes: **K7QF2M** (Fundamentals of Programming), **R3TP9B**
(Introduction to Computing), **W8DL4K** (Web Developing).
Term: *2026 - 1st Semester*.

Login accepts either the **ID number** or the **email**:

```bash
curl -X POST localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"identifier":"11-22-333","password":"student123"}'
# → { accessToken, refreshToken, user }
```

## Restricting access (CORS + IP allowlist)

Two independent layers, both configured in `.env`:

### 1. CORS — which *browsers* may call the API

Only origins listed in `CORS_ORIGINS` receive CORS headers, so a page on
`evil.com` (or any other site) is blocked by the browser. Requests **without**
an `Origin` header (native apps, curl, server-to-server) pass — use the IP
allowlist below to restrict those.

```env
# comma-separated exact origins (defaults cover the Expo web dev servers)
CORS_ORIGINS=http://localhost:8081,http://127.0.0.1:8081,http://localhost:8090,http://127.0.0.1:8090

# testing from a phone on the same Wi-Fi? add your machine's LAN origin:
CORS_ORIGINS=http://localhost:8081,http://10.42.70.222:8081

# escape hatch — reflect any origin (development only, never in production)
ALLOW_ALL_ORIGINS=1
```

Default allowlist (when `CORS_ORIGINS` is unset):

```
http://localhost:8081   http://127.0.0.1:8081      # expo web dev
http://localhost:8090   http://127.0.0.1:8090      # exported web build
exp://localhost:8081    exp://127.0.0.1:8081       # Expo Go
```

### 2. IP allowlist — which *machines* may connect at all

Defense in depth on top of CORS: blocks curl, scripts and native clients from
IPs you did not name. Loopback is always allowed (health checks, tests, local
tooling). Read per-request — changes apply without a restart.

```env
# exact addresses and/or CIDR ranges, comma-separated
IP_ALLOWLIST=10.42.70.222,192.168.1.0/24

# unset = open (development default; CORS still applies)
```

Blocked requests receive `403 {"message":"Forbidden: your IP address is not allowed."}`.

## Environment reference

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | HTTP port |
| `DATABASE_URL` | — | Postgres connection string (**required**) |
| `JWT_SECRET` | — | signs access/refresh tokens (**required**) |
| `DATABASE_SSL` | auto | auto: local host → off, remote → on; force `0`/`1` |
| `CORS_ORIGINS` | Expo defaults | browser origin allowlist (comma-separated) |
| `ALLOW_ALL_ORIGINS` | off | `1` = reflect any origin (dev only) |
| `IP_ALLOWLIST` | open | source-IP allowlist (IPv4/CIDR, comma-separated) |
| `EMAIL_USER` / `EMAIL_PASS` | unset | SMTP credentials; unset = **dev mode** |
| `AUTO_VERIFY_EMAIL` | auto | `1`/`0` overrides dev-mode auto-verification |
| `API_RATE_LIMIT` | `1000` | requests / 15 min for `/api/*` |
| `AUTH_RATE_LIMIT` | `100` | requests / 15 min for `/api/auth/*` (GET exempt) |
| `GRAPHQL_RATE_LIMIT` | `100` | requests / 15 min for `/graphql` |
| `DEMO_RESET_ENABLED` | on unless prod | enables `POST /api/seed/reset` |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | unset | avatar uploads (503 if missing) |

**Dev mode (no SMTP configured):** registrations are auto-verified and
password-reset codes are returned in the response as `devOtp` instead of being
emailed — which is what the frontend tests rely on.

## REST API

All `/api/*` responses are JSON. Errors are always `{"message": "..."}`
(with an optional `field`). Authenticated routes expect
`Authorization: Bearer <accessToken>`.

| Method | Route | Notes |
| --- | --- | --- |
| POST | `/api/auth/register` | `{fullName, email, password, idNumber, role?}` → 201 |
| POST | `/api/auth/login` | `{identifier, password}` (ID number or email) |
| POST | `/api/auth/refresh` | `{refreshToken}` → new token pair |
| POST | `/api/auth/logout` | 204 (client discards tokens) |
| GET | `/api/auth/me` | current profile |
| POST | `/api/auth/change-password` | `{current, next}` |
| POST | `/api/auth/request-password-reset` | `{email}` (+ `devOtp` in dev) |
| POST | `/api/auth/verify-reset-otp` | `{email, otp}` |
| POST | `/api/auth/reset-password` | `{email, otp, newPassword}` |
| POST | `/api/auth/verify-email` | `{email, otp}` |
| GET | `/api/classes` | my classes (students: enrolled, faculty: taught) |
| POST | `/api/classes` | faculty only → `{courseName, room, term, days[]}` + join code |
| POST | `/api/classes/join` | students only → `{code}` |
| GET | `/api/classes/:id` | class detail (members only) |
| GET | `/api/classes/:id/members` | roster |
| PATCH | `/api/classes/:id` | class faculty only |
| GET | `/api/tasks` | personal + visible class tasks |
| POST | `/api/tasks` | `{classId, title, dueDate}` — `classId: null` = personal; class tasks = class faculty only |
| POST | `/api/tasks/:id/toggle` | toggle **my** completion → `{completed, completions[]}` |
| DELETE | `/api/tasks/:id` | owner (personal) or class faculty (class task) |
| GET | `/api/announcements` | announcements in my classes |
| POST | `/api/announcements` | `{classId, text}` — class faculty only |
| DELETE | `/api/announcements/:id` | author or class faculty |
| GET | `/api/notes` | my notes |
| POST | `/api/notes` | `{text}` |
| PATCH | `/api/notes/:id` | `{text}` (owner only) |
| DELETE | `/api/notes/:id` | owner only |
| GET | `/api/schedule` | `{classes, tasks}` aggregate for the calendar |
| POST | `/api/sync` | `{deviceId, operations[]}` offline op replay |
| GET | `/api/sync/status` | operation counts + registered devices |
| POST | `/api/sync/devices` | register a device |
| PATCH | `/api/users/profile` | `{fullName?, idNumber?, email?, avatar?}` |
| POST | `/api/seed/reset` | wipes + reloads demo data (auth required) |
| GET | `/api/health` | `{status, db, version, uptime}` |

GraphQL: `POST /graphql` with the same JWT bearer header
(`login`, `register`, `me`, `myTasks`, `sections`, `subjects`, …).

## Connecting the CampusOs frontend

The Expo app reads its API base from `EXPO_PUBLIC_API_URL` (defaults to
`http://localhost:4000/api` — see `src/services/api.js`). To run against this
server from another device, set the origin in both places:

```bash
# frontend (.env or shell)
EXPO_PUBLIC_API_URL=http://<your-lan-ip>:4000/api
```

```env
# server (.env) — allow the browser origin that will serve the app
CORS_ORIGINS=http://<your-lan-ip>:8081,http://<your-lan-ip>:8090
# optionally lock the API to your LAN as well
IP_ALLOWLIST=<your-lan-ip>
```

## Tests

```bash
npm test        # tests/integration.mjs — boots the app in-process
```

The suite applies the schema + demo seed, starts the API on an ephemeral port
and exercises **80 checks**: health, the CORS matrix, the IP allowlist
(exact + CIDR), registration/login/refresh/password-reset flows, profile
conflicts, class create/join/permission rules, task visibility/toggle/delete,
announcement and note permissions with cross-account isolation, the schedule
aggregate, offline sync replay, GraphQL, JSON error handling, rate-limit
headers, and finishes by calling `POST /api/seed/reset` so the database is
left in pristine demo state.

## Demo data reset

```bash
npm run seed            # CLI: reload demo data
# or from the running app (Settings → Reset demo data):
curl -X POST localhost:4000/api/seed/reset -H "Authorization: Bearer $TOKEN"
```

The reset response includes the full public seed snapshot
(`users`, `classes`, `tasks`, `announcements`, `notes`, `enrollments`) so the
client can rebuild its cache in one round-trip.
