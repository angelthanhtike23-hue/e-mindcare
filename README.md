# eMindCare

eMindCare is a full-stack mental health support platform. Patients can find verified
professionals, book sessions, join secure video or audio calls, message their care team,
complete GAD-7 / PHQ-9 style self-assessments, and read curated wellbeing resources.
Professionals manage their practice and appointments, while administrators verify
credentials and moderate the platform.

## Features

- **Authentication & roles** — JWT-based sign-in with patient, professional and admin roles.
- **Professional directory** — search verified clinicians by name, specialty or language.
- **Appointments** — request, approve, reject, complete or cancel sessions with slot conflict checks.
- **Live sessions** — peer-to-peer WebRTC video/audio calls with Socket.IO signalling.
- **Secure messaging** — threaded private conversations with unread counts and live updates.
- **Self-assessments** — guided anxiety and depression screenings with severity bands and recommendations.
- **Resource library** — searchable articles that professionals and admins can publish and edit.
- **Administration** — credential verification, account suspension and platform statistics.
- **Audit log** — key account and platform actions are recorded.

## Tech stack

| Layer     | Technology                                                        |
| --------- | ----------------------------------------------------------------- |
| Frontend  | React 19, React Router 7, Vite 8, Axios, Socket.IO client         |
| Backend   | Node.js, Express 5, Socket.IO, JWT, bcryptjs, Helmet, CORS        |
| Database  | MySQL 8 (`mysql2`)                                                |

## Prerequisites

- Node.js 18+ (Node 20/22 recommended)
- MySQL 8 running locally
- A MySQL account that can create databases and tables

## Setup

1. Install dependencies:

   ```bash
   npm install
   npm install --prefix client
   ```

2. Create `server/.env` from the example and fill in your database credentials:

   ```bash
   cp server/.env.example server/.env
   ```

   | Variable         | Description                                      |
   | ---------------- | ------------------------------------------------ |
   | `PORT`           | API port (default `5000`)                        |
   | `DB_HOST`        | MySQL host (default `localhost`)                 |
   | `DB_USER`        | MySQL user                                       |
   | `DB_PASSWORD`    | MySQL password                                   |
   | `DB_NAME`        | Database name (default `emindcare_db`)           |
   | `JWT_SECRET`     | Long random string used to sign tokens           |
   | `JWT_EXPIRES_IN` | Token lifetime (default `7d`)                    |
   | `CLIENT_ORIGIN`  | Frontend origin (default `http://localhost:5173`) |

3. Create the schema and seed demo data:

   ```bash
   npm run setup
   ```

## Running

### Development

Run the API and the Vite dev server in two terminals:

```bash
npm run server
```

```bash
npm run client
```

The client runs at <http://localhost:5173> and proxies API requests to
<http://localhost:5000/api>.

### Production

Build the client, then start the server. The server automatically serves the
built SPA from `client/dist` when it exists:

```bash
npm run build
npm start
```

Open <http://localhost:5000>.

## Demo accounts

| Role         | Email                          | Password    |
| ------------ | ------------------------------ | ----------- |
| Administrator| `admin@emindcare.com`          | `Admin123!` |
| Professional | `sarah.bennett@emindcare.com`  | `Doctor123!`|
| Patient      | `patient@emindcare.com`        | `Patient123!`|

Two additional professionals are seeded (`james.okoro@emindcare.com` and
`mei.lin@emindcare.com`, both `Doctor123!`).

## API overview

| Method | Endpoint                                  | Access                    |
| ------ | ----------------------------------------- | ------------------------- |
| GET    | `/api/health`                             | Public                    |
| POST   | `/api/auth/register`, `/api/auth/login`   | Public                    |
| GET/PUT| `/api/auth/me`                            | Authenticated             |
| GET    | `/api/professionals`, `/api/professionals/:id` | Authenticated        |
| GET/PUT| `/api/professionals/me/profile`           | Professional              |
| GET/POST | `/api/appointments`                     | Authenticated / patient   |
| PUT    | `/api/appointments/:id/status`            | Patient, professional, admin |
| GET    | `/api/messages/threads`, `/api/messages/with/:userId` | Authenticated |
| POST   | `/api/messages`                           | Authenticated             |
| GET    | `/api/resources`, `/api/resources/:id`    | Public                    |
| POST/PUT | `/api/resources`, `/api/resources/:id`  | Professional, admin       |
| DELETE | `/api/resources/:id`                      | Admin                     |
| POST   | `/api/assessments`                        | Patient                   |
| GET    | `/api/assessments/mine`                   | Authenticated             |
| GET    | `/api/admin/stats`, `/api/admin/professionals`, `/api/admin/users` | Admin |
| PUT    | `/api/admin/professionals/:id/verify`     | Admin                     |
| PUT    | `/api/admin/users/:id/status`             | Admin                     |

Socket.IO is used for live appointment, message and presence updates as well as
WebRTC signalling for calls.

## Project structure

```
e-mindcare/
├── client/                 # React + Vite frontend
│   ├── public/             # Static assets (favicon)
│   └── src/
│       ├── components/     # Shared UI components
│       ├── pages/          # Route-level views
│       ├── api.js          # Axios instance + token helpers
│       ├── auth-context.js # Auth context + hook
│       ├── AuthContext.jsx # Auth provider
│       ├── socket.js       # Socket.IO client
│       └── utils.js        # Formatting helpers
├── server/
│   ├── db.js               # MySQL connection pool
│   ├── server.js           # Express API + Socket.IO + static hosting
│   ├── setup.js            # Schema creation and demo seeding
│   └── .env.example        # Environment template
├── package.json            # Root scripts
└── README.md
```

## Notes

- Camera and microphone access require a secure context. Use `localhost` or HTTPS.
- Calls use public STUN servers; for restrictive networks add a TURN server in
  `client/src/pages/Call.jsx`.
- eMindCare is a support platform, not an emergency service. It does not replace
  professional diagnosis or crisis care.
