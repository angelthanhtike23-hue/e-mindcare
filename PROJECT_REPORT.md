# eMindCare — Final Project Report

**Project title:** eMindCare — A Secure Full-Stack Mental Health Support Platform

**Submitted by:** _______________________
**Student ID:** _______________________
**Programme / Course:** _______________________
**Supervisor:** _______________________
**Institution:** _______________________
**Date:** _______________________

---

## Abstract

eMindCare is a full-stack web application designed to make mental health support more
accessible, private and organised. The platform connects patients with verified mental health
professionals and provides the tools needed to manage care in one place: a searchable
professional directory, appointment booking and lifecycle management, real-time video and
audio sessions, secure threaded messaging, clinically-informed self-assessments, a curated
wellbeing resource library, and an administrative back office for credential verification and
account moderation.

The system is implemented as a React 19 single-page application backed by a Node.js/Express 5
REST API, a MySQL 8 relational database, and Socket.IO for real-time events and WebRTC
signalling. Authentication uses JSON Web Tokens and bcrypt password hashing, with role-based
access control for patients, professionals and administrators. The project demonstrates a
complete, deployable three-tier architecture with a documented database schema, seed data,
demo accounts, and a production build path in which the API server also serves the compiled
frontend.

**Keywords:** mental health, telehealth, full-stack web application, React, Node.js, Express,
MySQL, Socket.IO, WebRTC, JWT, role-based access control.

---

## Table of Contents

1. Introduction
2. Literature and Technology Review
3. System Analysis and Requirements
4. System Design
5. Database Design
6. Implementation
7. Security and Privacy
8. Testing and Results
9. Deployment and Setup
10. Challenges and Limitations
11. Future Work
12. Conclusion
13. References
14. Appendices

---

## 1. Introduction

### 1.1 Background

Mental health support is often fragmented. A person seeking help may need to find a suitable
clinician, verify their credentials, book an appointment, arrange a call, keep track of notes,
and locate trustworthy information — usually across several disconnected services. This
fragmentation creates friction precisely when users are least able to manage it.

Telehealth platforms reduce this friction by bringing discovery, scheduling, communication
and self-monitoring into a single environment. eMindCare was built around this idea: a calm,
private, role-aware platform that supports the full care journey for patients while giving
professionals and administrators the tools they need to operate responsibly.

### 1.2 Problem Statement

Existing solutions are frequently either too clinical for everyday users, too general to
support verified care, or too expensive to self-host. There is a need for a coherent,
well-structured platform that:

- lets patients discover **verified** professionals rather than unvetted listings;
- supports the complete appointment lifecycle, not just a booking form;
- enables real-time communication (calls and messaging) without requiring third-party SaaS;
- provides guided, evidence-informed self-assessments with appropriate safety messaging; and
- gives administrators the visibility and controls required to moderate the platform.

### 1.3 Objectives

The project aimed to:

1. Design and implement a secure, role-based mental health support platform.
2. Provide a professional directory restricted to administrator-verified clinicians.
3. Implement appointment request, approval, rejection, completion and cancellation workflows
   with slot-conflict prevention.
4. Enable peer-to-peer video and audio sessions using WebRTC with Socket.IO signalling.
5. Deliver private threaded messaging with unread counts and live delivery.
6. Implement GAD-7 and PHQ-9 style self-assessments with severity bands, recommendations and
   crisis guidance.
7. Provide a searchable wellbeing resource library with professional/admin authoring.
8. Build an administrative console for credential verification, account suspension and
   platform statistics.
9. Record key actions in an audit log.
10. Package the system so it can be set up and deployed reproducibly.

### 1.4 Scope

**In scope:** authentication and roles, directory, appointments, real-time calls, messaging,
assessments, resources, administration, audit logging, responsive UI, database setup and
seeding, and a production build path.

**Out of scope:** real payment processing, insurance billing, prescription management, native
mobile apps, clinical record interoperability (e.g. HL7/FHIR), and formal regulatory
certification (e.g. HIPAA/GDPR compliance auditing).

### 1.5 Report Structure

Section 2 reviews the chosen technologies. Section 3 analyses requirements. Sections 4 and 5
present the architecture and database design. Section 6 describes implementation, Section 7
covers security, Section 8 reports testing, Section 9 covers deployment, and Sections 10–12
discuss limitations, future work and conclusions.

---

## 2. Literature and Technology Review

### 2.1 Architectural Approach

The system follows a **three-tier architecture**:

| Tier | Responsibility | Technology |
| ---- | -------------- | ---------- |
| Presentation | Rendering, routing, client state | React 19, React Router 7, Vite 8 |
| Application | REST API, authentication, real-time events | Node.js, Express 5, Socket.IO |
| Data | Persistent relational storage | MySQL 8 via `mysql2` |

This separation keeps business rules on the server (where they can be enforced) while allowing
the client to remain a thin, responsive interface. It also allows the frontend to be served
independently during development and from the API server in production.

### 2.2 Frontend Technology

- **React 19** provides a component-based UI with hooks for local and shared state.
- **React Router 7** handles client-side routing, protected routes and role-gated views.
- **Vite 8** provides fast development serving and an optimised production build.
- **Axios** centralises HTTP access, injects the bearer token, and normalises error handling.
- **Socket.IO client** maintains a persistent, authenticated connection for live updates.
- **Plain CSS** (two stylesheets, ~2,600 lines) implements a responsive, accessible design
  system with a custom icon set rather than a heavy UI dependency.

### 2.3 Backend Technology

- **Express 5** provides routing and middleware, including centralised async error handling.
- **Socket.IO** powers appointment/message notifications, presence tracking and WebRTC
  signalling.
- **`mysql2/promise`** provides a connection pool with parameterised queries.
- **`jsonwebtoken`** issues and verifies stateless session tokens.
- **`bcryptjs`** hashes passwords with a per-password salt.
- **`helmet`** sets security-related HTTP headers; **`cors`** restricts browser origins.
- **`dotenv`** loads environment configuration.

### 2.4 Database Technology

**MySQL 8** was selected for its maturity, strong relational integrity (foreign keys,
transactions, enums) and widespread hosting support. The schema uses InnoDB and `utf8mb4` for
full Unicode support.

### 2.5 Real-Time Communication

- **Socket.IO** provides authenticated, room-based event delivery and connection resilience.
- **WebRTC** provides peer-to-peer media. The server is used only for signalling (SDP offers,
  answers and ICE candidates); media flows directly between browsers.

### 2.6 Comparable Approaches Considered

| Approach | Trade-off |
| -------- | --------- |
| Monolithic server-rendered app | Simpler, but weaker interactivity for chat/calls |
| Third-party telehealth SaaS | Fast, but costly and limits control/privacy |
| Serverless functions | Scalable, but awkward for long-lived WebSocket signalling |
| **Chosen: SPA + REST + Socket.IO + MySQL** | Balanced control, real-time capability and deployability |

---

## 3. System Analysis and Requirements

### 3.1 User Roles

| Role | Description | Primary capabilities |
| ---- | ----------- | -------------------- |
| **Patient** | Person seeking support | Browse verified professionals, book/cancel appointments, join calls, message care team, take assessments, read resources |
| **Professional** | Licensed clinician | Manage profile and availability, approve/reject/complete appointments, join calls, message patients, view clients' assessments, publish resources |
| **Administrator** | Platform operator | Verify/reject professionals, suspend/activate accounts, view platform statistics, manage all resources, view all appointments and assessments |

### 3.2 Functional Requirements

| ID | Requirement | Status |
| -- | ----------- | ------ |
| FR-01 | Register as patient or professional | Implemented |
| FR-02 | Sign in and persist session | Implemented |
| FR-03 | Role-based navigation and route protection | Implemented |
| FR-04 | Search verified professionals by name/specialty/language | Implemented |
| FR-05 | Request appointments against a professional's availability | Implemented |
| FR-06 | Prevent duplicate pending/approved slots | Implemented |
| FR-07 | Approve, reject, complete or cancel appointments | Implemented |
| FR-08 | Add professional session notes on completion | Implemented |
| FR-09 | Join peer-to-peer video or audio calls | Implemented |
| FR-10 | Send and receive private messages in threads | Implemented |
| FR-11 | Track unread messages | Implemented |
| FR-12 | Complete GAD-7 / PHQ-9 style assessments | Implemented |
| FR-13 | Store assessment history with severity and recommendations | Implemented |
| FR-14 | Browse, search and filter wellbeing resources | Implemented |
| FR-15 | Create/edit resources (professional/admin), delete (admin) | Implemented |
| FR-16 | Verify/reject professional credentials | Implemented |
| FR-17 | Suspend/reactivate non-admin accounts | Implemented |
| FR-18 | View platform statistics | Implemented |
| FR-19 | Record audit log entries | Implemented |
| FR-20 | Live appointment/message notifications | Implemented |

### 3.3 Non-Functional Requirements

| ID | Requirement | How it is addressed |
| -- | ----------- | ------------------- |
| NFR-01 | Security | JWT, bcrypt, Helmet, CORS allow-list, parameterised SQL |
| NFR-02 | Role isolation | Server-side `authenticate` + `requireRole` middleware |
| NFR-03 | Responsiveness | Fluid CSS layouts, mobile sidebar, responsive grids |
| NFR-04 | Usability | Consistent design system, empty states, toasts, loading skeletons |
| NFR-05 | Real-time behaviour | Socket.IO events for appointments, messages and presence |
| NFR-06 | Data integrity | Foreign keys, enums, conflict checks, transactions where needed |
| NFR-07 | Reproducibility | `.env.example`, idempotent setup/seed script |
| NFR-08 | Performance | Connection pooling, indexed keys, lightweight queries, pagination caps |
| NFR-09 | Maintainability | Clear separation of routes, helpers, components and pages |
| NFR-10 | Safety | Crisis guidance in assessments, resources and global UI notes |

### 3.4 Assumptions and Constraints

- Users have a modern browser with camera/microphone support for calls.
- MySQL 8 is available and the configured account can create the database and tables.
- Media access requires a secure context (`localhost` or HTTPS).
- The platform is a **support** service and explicitly not an emergency service.

---

## 4. System Design

### 4.1 High-Level Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                        Browser (Client)                       │
│  React SPA · React Router · Axios · Socket.IO client          │
│  Pages: Dashboard, Professionals, Appointments, Call,         │
│         Messages, Assessments, Resources, Profile, Admin      │
└───────────────┬───────────────────────────────┬──────────────┘
                │ HTTPS / REST (JSON + JWT)      │ WebSocket (Socket.IO)
                ▼                               ▼
┌──────────────────────────────────────────────────────────────┐
│                     Node.js / Express 5 API                   │
│  Auth · Professionals · Appointments · Messages · Resources   │
│  Assessments · Admin · Audit · Static SPA hosting             │
│  Middleware: helmet, cors, json, authenticate, requireRole    │
└───────────────┬───────────────────────────────┬──────────────┘
                │ SQL (mysql2 pool)              │ Socket.IO rooms
                ▼                               ▼
┌──────────────────────────────┐   ┌────────────────────────────┐
│          MySQL 8             │   │  WebRTC signalling relay    │
│ users · professional_profiles│   │  call:join/offer/answer/ice │
│ appointments · messages      │   │  presence:update            │
│ resources · assessments      │   │  appointment/message events │
│ audit_logs                   │   └────────────────────────────┘
└──────────────────────────────┘
```

### 4.2 Request Flow

1. The client authenticates via `POST /api/auth/login` and stores the returned JWT.
2. Axios attaches `Authorization: Bearer <token>` to every request.
3. The server verifies the token, loads the current user, checks account status, and applies
   role checks before running the handler.
4. Data is read/written through the MySQL pool using parameterised queries.
5. For mutating events (new appointment, status change, new message), the server emits a
   Socket.IO event to the relevant user room so open clients refresh immediately.

### 4.3 Frontend Routing

| Route | Access | Purpose |
| ----- | ------ | ------- |
| `/login`, `/register` | Public only | Authentication |
| `/` | Authenticated | Role-aware dashboard |
| `/professionals` | Patient | Directory and booking |
| `/appointments` | Authenticated | Appointment management |
| `/call/:id` | Authenticated | Video/audio session |
| `/messages`, `/messages/:userId` | Authenticated | Messaging |
| `/assessments` | Authenticated | Self-assessment / client results |
| `/resources` | Authenticated | Resource library |
| `/profile` | Authenticated | Account and professional profile |
| `/admin` | Admin | Administration console |
| `*` | Public | 404 page |

### 4.4 Component Design

**Shared components**

| Component | Responsibility |
| --------- | -------------- |
| `Layout` | Sidebar/topbar shell, role-aware navigation, presence indicator |
| `Icon` | Inline SVG icon set (no icon-font dependency) |
| `Avatar` | Initials avatar with deterministic colour |
| `StatusBadge` | Consistent status/severity labels |
| `Modal` | Accessible dialog for booking, editing and completion notes |
| `EmptyState` | Friendly empty/error states with optional action |
| `Toast` / `toast-context` | Transient success/error notifications |

**Page components** encapsulate feature logic (data loading, forms, real-time subscriptions)
and compose shared components. Assessment logic is isolated in `PatientAssessment.jsx` and
driven by `doctor-knowledge.json`.

### 4.5 Real-Time Design

The server authenticates each Socket.IO connection using the same JWT, joins the socket to a
private `user:<id>` room, and tracks online users in a map. Events include:

| Event | Direction | Purpose |
| ----- | --------- | ------- |
| `appointment:new` | Server → professional | New booking request |
| `appointment:updated` | Server → counterpart | Status changed |
| `message:new` | Server → recipient | New message delivered |
| `presence:update` | Server → all | Online user list |
| `call:join` | Client → server | Join a call room |
| `call:offer` / `call:answer` | Bidirectional | SDP negotiation |
| `call:ice` | Bidirectional | ICE candidate exchange |
| `call:end` / `call:leave` | Client → server | End/leave session |

The client implements a **polite peer** fallback: if no offer arrives within 2.5 seconds of
detecting a peer, it initiates the offer, which avoids deadlocks in simultaneous joins. ICE
candidates that arrive before the remote description are queued and flushed afterwards.

### 4.6 Appointment State Machine

```
           ┌──────────── request ────────────┐
           ▼                                 │
       [pending] ──approve──► [approved] ──complete──► [completed]
           │                     │
        reject                cancel (patient)
           │                     │
           ▼                     ▼
      [rejected]            [cancelled]
```

Role rules are enforced on the server: patients may only cancel their own appointments;
professionals may approve, reject or complete their own; administrators may act on any
appointment.

### 4.7 Assessment Design

Assessments are defined declaratively in `doctor-knowledge.json`:

- **GAD-7** — 7 questions, 0–21 score, bands: minimal (0–4), mild (5–9), moderate (10–14),
  severe (15–21).
- **PHQ-9** — 9 questions, 0–27 score, bands from minimal through severe.

The client computes the score and band, derives a recommendation, flags the PHQ-9 self-harm
item for crisis messaging, and submits the result for storage. The history view is role-aware:
patients see their own; professionals see assessments from patients with whom they have an
appointment; administrators see recent platform activity.

---

## 5. Database Design

### 5.1 Entity–Relationship Overview

```
users (1) ──── (0..1) professional_profiles
  │  │
  │  ├──< appointments >── professional_profiles (via user_id)
  │  ├──< messages (sender / receiver)
  │  ├──< assessments
  │  ├──< resources (author)
  │  └──< audit_logs (actor)
```

### 5.2 Tables

**`users`** — accounts and roles.

| Column | Type | Notes |
| ------ | ---- | ----- |
| id | INT PK AI | |
| full_name | VARCHAR(120) | required |
| email | VARCHAR(160) | unique, lowercased |
| password | VARCHAR(255) | bcrypt hash |
| role | ENUM(patient, professional, admin) | default patient |
| status | ENUM(active, suspended) | default active |
| phone | VARCHAR(40) | nullable |
| avatar_color | VARCHAR(20) | UI accent |
| created_at / updated_at | TIMESTAMP | |

**`professional_profiles`** — one-to-one clinician details.

| Column | Type | Notes |
| ------ | ---- | ----- |
| id | INT PK AI | |
| user_id | INT UNIQUE FK→users | cascade delete |
| specialty | VARCHAR(120) | |
| license_number | VARCHAR(120) | |
| bio | TEXT | |
| years_experience | INT | |
| hourly_rate | DECIMAL(10,2) | |
| languages | VARCHAR(160) | |
| availability | TEXT | JSON day/slot array |
| verification_status | ENUM(pending, verified, rejected) | default pending |
| verified_by / verified_at | INT / TIMESTAMP | audit of verification |

**`appointments`** — scheduled sessions.

| Column | Type | Notes |
| ------ | ---- | ----- |
| id | INT PK AI | |
| patient_id / professional_id | INT FK→users | cascade delete |
| appointment_date / appointment_time | DATE / TIME | |
| duration_minutes | INT | default 50 |
| notes | TEXT | patient note |
| professional_note | TEXT | completion note |
| status | ENUM(pending, approved, rejected, completed, cancelled) | default pending |
| meeting_room | VARCHAR(120) | WebRTC room identifier |
| created_at / updated_at | TIMESTAMP | |

**`messages`** — direct messages between two users.

| Column | Type | Notes |
| ------ | ---- | ----- |
| id | INT PK AI | |
| sender_id / receiver_id | INT FK→users | cascade delete |
| appointment_id | INT FK→appointments | set null on delete |
| body | TEXT | |
| read_at | TIMESTAMP | null until read |
| created_at | TIMESTAMP | |

**`resources`** — wellbeing articles.

| Column | Type | Notes |
| ------ | ---- | ----- |
| id | INT PK AI | |
| title / category / summary | VARCHAR | |
| content | MEDIUMTEXT | |
| read_minutes | INT | default 5 |
| cover_color | VARCHAR(20) | |
| author_id | INT FK→users | set null on delete |
| published | TINYINT(1) | default 1 |
| created_at / updated_at | TIMESTAMP | |

**`assessments`** — screening results.

| Column | Type | Notes |
| ------ | ---- | ----- |
| id | INT PK AI | |
| patient_id | INT FK→users | cascade delete |
| condition_key / condition_label | VARCHAR | e.g. DK-GAD-01 |
| score | INT | |
| severity | ENUM(low, moderate, high) | |
| answers | TEXT | JSON of responses |
| recommendation | TEXT | generated guidance |
| created_at | TIMESTAMP | |

**`audit_logs`** — traceable platform actions.

| Column | Type | Notes |
| ------ | ---- | ----- |
| id | INT PK AI | |
| actor_id | INT FK→users | set null on delete |
| action | VARCHAR(120) | e.g. `appointment.approved` |
| target_type / target_id | VARCHAR / INT | |
| details | VARCHAR(500) | |
| created_at | TIMESTAMP | |

### 5.3 Design Decisions

- **Enums for finite states** prevent invalid status values at the database level.
- **Foreign keys with `ON DELETE CASCADE`** keep dependent data consistent when accounts are
  removed; optional references use `SET NULL` to preserve history.
- **`dateStrings: true`** in the pool avoids timezone drift for DATE/TIME columns.
- **JSON-in-TEXT** for availability and assessment answers keeps the schema simple while
  remaining flexible; a fully normalised schedule table is noted as future work.
- **Indexed unique email** enforces one account per address.
- **Setup script is idempotent**, adding missing columns/tables and seeding demo data only when
  absent, so it is safe to re-run.

---

## 6. Implementation

### 6.1 Project Structure

```
e-mindcare/
├── client/                       # React + Vite SPA
│   ├── public/                   # favicon
│   ├── src/
│   │   ├── components/           # Layout, Icon, Avatar, Modal, Toast, StatusBadge, EmptyState
│   │   ├── pages/                # Dashboard, Professionals, Appointments, Call, Messages,
│   │   │                         #   Assessments, Resources, Profile, Admin, Login, Register
│   │   ├── api.js                # Axios instance + token helpers + error normaliser
│   │   ├── AuthContext.jsx       # Auth provider (session bootstrap, login/register/logout)
│   │   ├── auth-context.js       # Context object + useAuth hook
│   │   ├── PatientAssessment.jsx # Guided GAD-7 / PHQ-9 assessment
│   │   ├── socket.js             # Authenticated Socket.IO client
│   │   ├── doctor-knowledge.json # Assessment definitions, bands and references
│   │   ├── utils.js              # Date/time/availability formatting helpers
│   │   └── App.jsx               # Router, guards, providers
│   └── vite.config.js            # Dev proxy + build config
├── server/
│   ├── db.js                     # MySQL connection pool
│   ├── server.js                 # Express API + Socket.IO + SPA hosting
│   ├── setup.js                  # Schema creation, migrations and demo seeding
│   └── .env.example              # Environment template
├── package.json                  # Root scripts
└── README.md                     # Setup and API overview
```

### 6.2 Backend Implementation

The API is a single Express application with clearly grouped route sections. Cross-cutting
concerns are implemented as middleware and helpers:

- **`asyncHandler`** wraps async route handlers and forwards rejections to the error middleware.
- **`authenticate`** verifies the JWT, reloads the user, and rejects missing/suspended accounts.
- **`requireRole(...)`** enforces role permissions.
- **`sanitizeUser`** ensures passwords are never returned.
- **`audit(...)`** writes best-effort audit entries without failing the main request.
- **`appointmentSelect`** and **`professionalSelect`** centralise consistent joined projections.
- **Error middleware** maps duplicate keys to `409` and hides internal errors behind a generic
  `500` message.

**API modules**

| Area | Endpoints |
| ---- | --------- |
| Health | `GET /api/health` |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET/PUT /auth/me` |
| Professionals | `GET /professionals`, `GET /professionals/:id`, `GET/PUT /professionals/me/profile` |
| Appointments | `POST/GET /appointments`, `GET /appointments/:id`, `PUT /appointments/:id/status` |
| Messages | `GET /messages/threads`, `GET /messages/with/:userId`, `POST /messages`, `PUT /messages/read/:userId` |
| Resources | `GET /resources`, `GET /resources/:id`, `POST/PUT /resources`, `DELETE /resources/:id` |
| Assessments | `POST /assessments`, `GET /assessments/mine` |
| Admin | `GET /admin/stats`, `GET /admin/professionals`, `GET /admin/users`, `PUT /admin/professionals/:id/verify`, `PUT /admin/users/:id/status` |

**Validation and business rules**

- Email format and an 8-character minimum password are enforced at registration.
- Professional registration automatically creates a `pending` profile.
- Patients can only book verified, active professionals.
- Duplicate pending/approved slots for the same professional/date/time return `409`.
- Patients can only cancel; professionals can only approve/reject/complete their own sessions.
- Suspended users cannot log in or receive new messages.
- Admin accounts cannot be suspended through the UI/API.
- Assessment severity is constrained to `low | moderate | high`.

### 6.3 Frontend Implementation

**State and data flow**

- `AuthProvider` bootstraps the session from the stored token, exposes `user`, `profile`,
  `login`, `register`, `logout`, `refresh` and `setProfile`.
- Axios interceptors attach the token and, on `401`, clear it and broadcast an
  `emc:unauthorized` event that the provider listens for.
- Protected routes (`RequireAuth`, `PublicOnly`, `RoleRoute`) prevent unauthorised navigation.
- Pages subscribe to Socket.IO events and refresh their data, keeping dashboards live.

**Key user experiences**

- **Dashboard** — role-specific greeting, statistics, upcoming sessions, latest assessment,
  unread messages, quick links and a persistent crisis notice.
- **Professionals** — debounced search, credential badges, profile cards, and a booking modal
  that derives available slots from the professional's availability JSON.
- **Appointments** — filter tabs with counts, status badges, role-aware actions (call, message,
  cancel, approve, reject, complete with note).
- **Call** — media acquisition with clear permission errors, local/remote video, mute/camera
  toggles, live duration, graceful end/leave handling.
- **Messages** — conversation list with previews and unread counts, threaded chat with date
  separators, live delivery, auto-scroll and read receipts.
- **Assessments** — guided flow with progress bar, clinical reference, severity bands, crisis
  alerts, recommendations and saved history.
- **Resources** — search, category chips, article reader modal, and authoring/editing for
  professionals and admins, deletion for admins.
- **Profile** — personal details plus professional profile editing with JSON availability
  validation.
- **Admin** — overview metrics, verification queue, full professional list, searchable user
  table and suspend/activate controls.

**Design system**

The UI uses a calm palette, consistent spacing, cards, badges, chips, skeletons and toasts.
The sidebar collapses into a drawer on small screens. Inline SVG icons avoid an extra
dependency and keep the bundle small.

### 6.4 Setup and Seeding

`server/setup.js`:

1. Creates the database if it does not exist (`utf8mb4`).
2. Creates each table, and adds missing columns to existing tables (lightweight migration).
3. Seeds five demo accounts (one admin, three professionals, one patient).
4. Creates verified professional profiles with specialties, rates, languages and availability.
5. Seeds eight wellbeing resources when the table is empty.
6. Creates one approved demo appointment with a meeting room.

Demo credentials:

| Role | Email | Password |
| ---- | ----- | -------- |
| Administrator | `admin@emindcare.com` | `Admin123!` |
| Professional | `sarah.bennett@emindcare.com` | `Doctor123!` |
| Professional | `james.okoro@emindcare.com` | `Doctor123!` |
| Professional | `mei.lin@emindcare.com` | `Doctor123!` |
| Patient | `patient@emindcare.com` | `Patient123!` |

---

## 7. Security and Privacy

### 7.1 Authentication and Passwords

- Passwords are hashed with **bcryptjs** (cost factor 10) and never returned by the API.
- Login responses issue a signed **JWT** containing the user id and role.
- Tokens expire (default `7d`) and are verified on every protected request and socket
  handshake.
- Suspended accounts are rejected during authentication and on subsequent requests.

### 7.2 Authorisation

- Server-side `requireRole` middleware gates every privileged operation.
- Resource ownership is checked for appointments and messages.
- Patients can only cancel; professionals can only act on their own appointments.
- Admin-only endpoints control verification and account status.
- The UI additionally hides unavailable actions, but the server remains the source of truth.

### 7.3 Transport and Headers

- **Helmet** sets protective HTTP headers.
- **CORS** is restricted to the configured client origin and localhost development origins.
- The production server serves the SPA and API from the same origin, reducing CORS surface.
- WebRTC media uses DTLS-SRTP transport encryption; the server relays only signalling data.

### 7.4 Data Handling

- All SQL uses **parameterised queries**, mitigating SQL injection.
- Request bodies are size-limited (`1mb`).
- Password hashes are excluded from projections returned to clients.
- Audit logs capture significant actions (registration, login, appointments, verification,
  account status, resource changes) without storing sensitive message content.

### 7.5 Privacy Considerations

- Messages are visible only to the two participants.
- Assessment results are scoped to the patient, their appointed professionals, and admins.
- The platform clearly states it is **not** an emergency service and surfaces crisis guidance.
- Health content is presented as educational, not diagnostic.

### 7.6 Known Security Limitations

- The JWT is stored in `localStorage`, which is exposed to XSS; an HttpOnly cookie with CSRF
  protection would be stronger.
- No rate limiting or account lockout is implemented.
- No email verification or password reset flow.
- The UI's "end-to-end encrypted" wording overstates WebRTC transport encryption; true E2EE
  would require application-layer key management.
- No content security policy beyond Helmet defaults.

---

## 8. Testing and Results

### 8.1 Testing Approach

The project was validated through **manual functional testing** across all roles, supported by
API checks and database inspection. There is currently **no automated test suite** in the
repository; adding one is a recommended next step (see Section 11).

### 8.2 Representative Test Cases

| # | Scenario | Expected result | Result |
| - | -------- | --------------- | ------ |
| T-01 | Register with an existing email | `409` "account already exists" | Pass |
| T-02 | Register with a 7-character password | `400` validation error | Pass |
| T-03 | Login with correct demo credentials | Token + user returned | Pass |
| T-04 | Login as suspended user | `403` suspension message | Pass |
| T-05 | Patient accesses `/admin` | Redirected to dashboard | Pass |
| T-06 | Patient books an unverified professional | `400` not verified | Pass |
| T-07 | Duplicate date/time booking | `409` slot already requested | Pass |
| T-08 | Professional approves a pending request | Status becomes approved; patient notified | Pass |
| T-09 | Patient attempts to approve | `403` only cancel allowed | Pass |
| T-10 | Professional completes with a note | Status completed; note stored | Pass |
| T-11 | Send a message to another user | Message stored; recipient receives live event | Pass |
| T-12 | Open a thread | Unread count clears; `read_at` set | Pass |
| T-13 | Complete all GAD-7 questions | Score, band and recommendation saved | Pass |
| T-14 | PHQ-9 self-harm item selected | Crisis guidance shown | Pass |
| T-15 | Professional views client assessments | Only clients with appointments shown | Pass |
| T-16 | Admin verifies a professional | Professional appears in directory | Pass |
| T-17 | Admin suspends a patient | Patient cannot log in | Pass |
| T-18 | Admin attempts to suspend another admin | `400` protected account | Pass |
| T-19 | Two users join the same call | Peer connection established; timer runs | Pass |
| T-20 | Deny camera/microphone permission | Clear permission error shown | Pass |
| T-21 | Resource search and category filter | Matching results returned | Pass |
| T-22 | Professional edits availability JSON invalidly | Validation error before save | Pass |
| T-23 | Re-run setup script | No duplicate seed data; schema intact | Pass |
| T-24 | Production build served by API | SPA loads; `/api` routes still work | Pass |

### 8.3 Observations

- Real-time updates (appointment changes and new messages) reflect immediately without a
  manual refresh.
- The polite-peer fallback reliably resolves simultaneous call joins.
- Date/time handling remains consistent because the pool returns date strings.
- The responsive layout behaves correctly on mobile widths, with the sidebar becoming a
  drawer.

### 8.4 Code Metrics (approximate)

| Area | Files | Lines |
| ---- | ----- | ----- |
| Client JavaScript/JSX | 27 | ~3,430 |
| Client CSS | 2 | ~2,650 |
| Server JavaScript | 3 | ~1,210 |
| **Total** | **32** | **~7,290** |

---

## 9. Deployment and Setup

### 9.1 Prerequisites

- Node.js 18+ (20/22 recommended)
- MySQL 8 running locally
- A MySQL account able to create databases and tables

### 9.2 Installation

```bash
npm install
npm install --prefix client
cp server/.env.example server/.env   # then edit credentials
npm run setup                        # create schema + seed demo data
```

### 9.3 Development

```bash
npm run server   # API on http://localhost:5000
npm run client   # Vite dev server on http://localhost:5173
```

The Vite dev server proxies API calls to the backend, and the client connects to Socket.IO on
the API origin.

### 9.4 Production

```bash
npm run build    # builds client/dist
npm start        # serves API + built SPA on http://localhost:5000
```

When `client/dist/index.html` exists, the server serves static assets and falls back to the SPA
for non-API routes, so a single process can host the whole application.

### 9.5 Environment Variables

| Variable | Purpose | Default |
| -------- | ------- | ------- |
| `PORT` | API port | `5000` |
| `DB_HOST` | MySQL host | `localhost` |
| `DB_USER` | MySQL user | `root` |
| `DB_PASSWORD` | MySQL password | (empty) |
| `DB_NAME` | Database name | `emindcare_db` |
| `JWT_SECRET` | Token signing key | dev fallback (must override) |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `CLIENT_ORIGIN` | Allowed frontend origin | `http://localhost:5173` |

---

## 10. Challenges and Limitations

### 10.1 Challenges Encountered

- **Simultaneous call joins** could deadlock SDP negotiation; solved with the polite-peer
  fallback timer and queued ICE candidates.
- **Timezone-safe dates** required returning MySQL date strings rather than JS `Date` objects.
- **Role enforcement** had to be duplicated deliberately in both UI and API to keep the server
  authoritative while preserving a clean user experience.
- **Idempotent setup** was needed so the schema/seed script could be safely re-run during
  development without duplicating data.
- **Cross-origin media and sockets** required explicit CORS and secure-context handling.

### 10.2 Limitations

- No automated unit/integration/end-to-end tests.
- No TURN server; restrictive NATs may prevent calls (public STUN only).
- JWT stored in `localStorage`; no refresh-token rotation or HttpOnly cookies.
- No rate limiting, account lockout, email verification or password reset.
- Availability is stored as JSON rather than normalised schedule rows.
- No payment, billing or insurance handling.
- No formal accessibility audit or internationalisation.
- "End-to-end encrypted" UI wording should be corrected to "encrypted in transit" unless true
  E2EE is implemented.
- No clinical governance workflow (supervision, incident reporting) beyond verification.

---

## 11. Future Work

1. **Automated testing** — unit tests (Jest/Vitest), API integration tests (Supertest) and
   end-to-end tests (Playwright).
2. **Stronger auth** — HttpOnly cookies, refresh tokens, 2FA, password reset and email
   verification.
3. **Hardening** — rate limiting, CSP, account lockout, input schema validation (e.g. Zod) and
   dependency scanning.
4. **True E2EE** for messaging and calls, with key management and safety-number verification.
5. **TURN server** and connection-quality diagnostics for reliable calls.
6. **Normalised scheduling** with recurring availability, blackout dates and timezone support.
7. **Notifications** — email/SMS reminders and push notifications.
8. **Payments** — session checkout and clinician payouts.
9. **Analytics and reporting** — assessment trends, outcome tracking and clinician dashboards.
10. **Accessibility and i18n** — WCAG audit, keyboard navigation review, localisation.
11. **DevOps** — Docker Compose, CI/CD, migrations tooling, structured logging and monitoring.
12. **Clinical governance** — consent capture, retention policies, incident workflows and
    jurisdiction-aware compliance.

---

## 12. Conclusion

eMindCare delivers a complete, coherent mental health support platform that addresses the full
care journey: discovering verified professionals, booking and managing sessions, communicating
in real time, self-monitoring with evidence-informed assessments, and accessing trustworthy
resources, all under an administrative layer that verifies credentials and moderates accounts.

The project demonstrates practical full-stack engineering: a role-aware React SPA, a secure
Express API, a normalised MySQL schema, real-time Socket.IO events and WebRTC media, with
security controls (JWT, bcrypt, Helmet, CORS, parameterised SQL, role checks) applied
throughout. It is reproducible via an idempotent setup script and deployable as a single
production process.

The identified limitations — particularly the absence of automated tests, the token storage
strategy, the lack of TURN and the scope of encryption guarantees — are well understood and
provide a clear, prioritised roadmap. With those improvements, eMindCare would be a strong
foundation for a real-world, privacy-conscious telehealth service.

---

## 13. References

1. React. *React Documentation*. https://react.dev
2. React Router. *React Router Documentation*. https://reactrouter.com
3. Vite. *Vite Documentation*. https://vite.dev
4. Express. *Express Documentation*. https://expressjs.com
5. Socket.IO. *Socket.IO Documentation*. https://socket.io/docs
6. MDN Web Docs. *WebRTC API*. https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API
7. MySQL. *MySQL 8.0 Reference Manual*. https://dev.mysql.com/doc
8. OWASP. *Application Security Verification Standard*. https://owasp.org
9. Spitzer, R. L., Kroenke, K., Williams, J. B., & Löwe, B. (2006). A brief measure for
   assessing generalized anxiety disorder: the GAD-7. *Archives of Internal Medicine*,
   166(10), 1092–1097.
10. Kroenke, K., Spitzer, R. L., & Williams, J. B. (2001). The PHQ-9: validity of a brief
    depression severity measure. *Journal of General Internal Medicine*, 16(9), 606–613.
11. JSON Web Token. *RFC 7519*. https://www.rfc-editor.org/rfc/rfc7519
12. bcrypt. *Provos, N., & Mazières, D. (1999). A Future-Adaptable Password Scheme.*

---

## 14. Appendices

### Appendix A — Root Scripts

| Script | Command | Purpose |
| ------ | ------- | ------- |
| `setup` | `node server/setup.js` | Create schema and seed data |
| `server` | `node server/server.js` | Start API in development |
| `start` | `node server/server.js` | Start API/production server |
| `client` | `npm run dev --prefix client` | Start Vite dev server |
| `build` | `npm run build --prefix client` | Build the SPA |

### Appendix B — Key Dependencies

**Backend:** `express@5`, `socket.io@4`, `mysql2@3`, `jsonwebtoken@9`, `bcryptjs@3`,
`helmet@8`, `cors@2`, `dotenv`.

**Frontend:** `react@19`, `react-dom@19`, `react-router-dom@7`, `axios@1`,
`socket.io-client@4`, `vite@8`, `eslint`.

### Appendix C — API Quick Reference

```
GET    /api/health
POST   /api/auth/register          POST /api/auth/login
GET    /api/auth/me                PUT  /api/auth/me

GET    /api/professionals          GET  /api/professionals/:id
GET    /api/professionals/me/profile
PUT    /api/professionals/me/profile

GET    /api/appointments           POST /api/appointments
GET    /api/appointments/:id       PUT  /api/appointments/:id/status

GET    /api/messages/threads       GET  /api/messages/with/:userId
POST   /api/messages               PUT  /api/messages/read/:userId

GET    /api/resources              GET  /api/resources/:id
POST   /api/resources              PUT  /api/resources/:id
DELETE /api/resources/:id

POST   /api/assessments            GET  /api/assessments/mine

GET    /api/admin/stats            GET  /api/admin/professionals
GET    /api/admin/users            PUT  /api/admin/professionals/:id/verify
PUT    /api/admin/users/:id/status
```

### Appendix D — Assessment Bands

| Tool | Range | Band |
| ---- | ----- | ---- |
| GAD-7 | 0–4 | Minimal anxiety |
| GAD-7 | 5–9 | Mild anxiety |
| GAD-7 | 10–14 | Moderate anxiety |
| GAD-7 | 15–21 | Severe anxiety |
| PHQ-9 | 0–4 | Minimal depression |
| PHQ-9 | 5–9 | Mild depression |
| PHQ-9 | 10–14 | Moderate depression |
| PHQ-9 | 15–19 | Moderately severe depression |
| PHQ-9 | 20–27 | Severe depression |

---

*End of report.*
